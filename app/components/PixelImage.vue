<script setup lang="ts">
import { ref, computed, useAttrs, onMounted, onBeforeUnmount, nextTick } from "vue"
import { asImageSrc, isFilled } from "@prismicio/client"
import type { ImageFieldImage } from "@prismicio/client"

// Progressive image reveal, in the spirit of locomotive.ca.
//
// Two things happen, and they are deliberately separate:
//
//  1. Before the real image arrives, a ~3KB thumbnail (32px wide, straight from
//     imgix) is stretched over the frame with `image-rendering: pixelated`. Hard
//     colour blocks, not a blur — the difference is the whole point. A blurred
//     LQIP reads as an image that hasn't loaded; a pixelated one reads as a
//     choice.
//
//  2. Once the real image HAS loaded, a temporary canvas plays a resolution ramp
//     over it — 8, 16, 32, 48, 96, 128 blocks across, 100ms apart — then removes
//     itself. This costs nothing in bandwidth: every frame is drawn from the
//     already-decoded image, downscaled to a 128px buffer. It is a reveal, not a
//     placeholder.
//
// The ramp resamples the image rather than reading its pixels, so the <img>
// needs no `crossorigin` attribute — which matters beyond tidiness: requesting
// an image in CORS mode can fail outright when the same URL is already cached
// from a plain request, and a failed image shows its alt text instead.

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    field: ImageFieldImage | null | undefined
    imgixParams?: Record<string, unknown>
    // Layout classes for the frame itself. Anything positioning the *box* goes
    // here (grid placement, h-full, aspect ratios); anything describing the
    // *image* (object-cover, rounded) stays on the component as `class`.
    wrapperClass?: string
    // Widen if a frame is large enough that 32px of source reads as mush.
    thumbWidth?: number
    // The frame has to establish a containing block for the pixelated overlay,
    // so it needs a position. It is set inline rather than in CSS because a
    // scoped rule here is unlayered while Tailwind utilities live in
    // @layer utilities — and unlayered always wins, so a `sticky` or `absolute`
    // passed through wrapperClass would be silently overridden.
    position?: "relative" | "absolute" | "sticky"
    // Aspect ratio for the frame. It has to be a prop rather than a style bound
    // from the call site: inheritAttrs is false here, so a `style` passed in is
    // swallowed into $attrs and reversed onto the inner <img>, leaving the frame
    // with no width at all.
    ratio?: number
    // Above-the-fold images should not be lazy — it delays the LCP.
    eager?: boolean
  }>(),
  { imgixParams: undefined, wrapperClass: undefined, position: "relative", ratio: undefined, thumbWidth: 32, eager: false }
)

const attrs = useAttrs()
const imgClass = computed(() => attrs.class as unknown)
const passthrough = computed(() => {
  const { class: _class, ...rest } = attrs
  return rest
})

const hasImage = computed(() => isFilled.imageThumbnail(props.field as never))

// The thumbnail must inherit the real image's imgix params — a `fit: crop` or an
// `ar` changes the aspect ratio, and a placeholder framed differently from the
// image it stands in for jumps when it is replaced.
const thumbSrc = computed(() =>
  hasImage.value
    ? asImageSrc(props.field as never, {
        ...props.imgixParams,
        w: props.thumbWidth,
        q: 30,
        auto: ["format", "compress"],
      })
    : null
)

// Reserving the box before the image arrives is what makes lazy loading safe.
// Without it every image is 0px tall until it loads: the document grows under
// the reader as they scroll, and both Lenis and ScrollTrigger end up measuring a
// page whose height keeps changing. Prismic ships the source dimensions, and
// every imgix preset in this project only sets a width, so the ratio holds.
const dimensions = computed(() => {
  const d = (props.field as { dimensions?: { width: number, height: number } } | null)?.dimensions
  return d?.width && d?.height ? d : null
})

const root = ref<HTMLElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
const ramping = ref(false)

const STEPS = [8, 16, 32, 48, 96, 128]
const STEP_MS = 100
// The ramp never works above this width. Every frame is a full repaint, so the
// buffer stays small enough that a gallery of these is still free.
const BUFFER_W = 128

let cancelled = false
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function startRamp(img: HTMLImageElement) {
  if (cancelled || ramping.value) return
  if (!img.naturalWidth) return
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return

  ramping.value = true
  await nextTick()
  const el = canvas.value
  if (!el || cancelled) {
    ramping.value = false
    return
  }

  let w = img.naturalWidth
  let h = img.naturalHeight
  if (w > BUFFER_W) {
    h = Math.max(1, Math.round(BUFFER_W * (h / w)))
    w = BUFFER_W
  }

  el.width = w
  el.height = h
  const ctx = el.getContext("2d")
  if (!ctx) {
    ramping.value = false
    return
  }

  // Pixelate by resampling, not by painting blocks. The original walks every
  // block and issues a fillRect per sample, which at the last two steps means a
  // block size of one pixel — roughly 10,000 fillRect calls per step, per image.
  // Ten images on a page turn that into a visible stall.
  //
  // Drawing the image small and blowing it straight back up with smoothing off
  // gives the identical hard-block result in two drawImage calls. It also needs
  // no pixel readback at all, so the canvas can never be tainted.
  const paint = (resolution: number) => {
    const rw = Math.max(1, Math.round(resolution))
    const rh = Math.max(1, Math.round(resolution * (h / w)))
    ctx.imageSmoothingEnabled = false
    ctx.clearRect(0, 0, w, h)
    ctx.drawImage(img, 0, 0, rw, rh)
    ctx.drawImage(el, 0, 0, rw, rh, 0, 0, w, h)
  }
  for (let i = 0; i < STEPS.length; i++) {
    if (cancelled || !canvas.value) return
    paint(STEPS[i]!)
    if (i < STEPS.length - 1) await wait(STEP_MS)
  }

  ramping.value = false
}

// The ramp runs only once the frame is actually on screen.
//
// It is six canvas repaints, and `loading="lazy"` is not a good enough proxy for
// visibility: browsers start lazy images roughly a screen and a half early, and
// a cached one fires its load before it is anywhere near the viewport. Running
// them off screen spends main-thread time exactly while the page is still laying
// out — and nobody sees the reveal anyway.
let observer: IntersectionObserver | null = null
let loadedImg: HTMLImageElement | null = null
let onScreen = false

function rampWhenReady() {
  if (!onScreen || !loadedImg) return
  const img = loadedImg
  loadedImg = null
  startRamp(img)
}

function onLoad(event: Event) {
  loadedImg = event.target as HTMLImageElement
  rampWhenReady()
}

onMounted(() => {
  // A cached image can finish loading before Vue attaches the listener, in which
  // case `load` never fires and the ramp would silently never play.
  const img = root.value?.querySelector<HTMLImageElement>("img.pixel-image_img")
  if (img?.complete) loadedImg = img

  if (!root.value) return
  observer = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return
    onScreen = true
    observer?.disconnect()
    observer = null
    rampWhenReady()
  })
  observer.observe(root.value)
})
onBeforeUnmount(() => {
  cancelled = true
  observer?.disconnect()
  observer = null
})
</script>

<template>
  <span v-if="hasImage" ref="root" class="pixel-image" :class="wrapperClass" :style="{ position, aspectRatio: ratio ? String(ratio) : undefined }">
    <img
      v-if="thumbSrc"
      :src="thumbSrc"
      alt=""
      aria-hidden="true"
      class="pixel-image_thumb"
      :class="imgClass"
    >
    <PrismicImage
      v-bind="passthrough"
      :field="field"
      :imgix-params="imgixParams"
      :width="dimensions?.width"
      :height="dimensions?.height"
      :class="[imgClass, 'pixel-image_img']"
      :loading="eager ? 'eager' : 'lazy'"
      decoding="async"
      @load="onLoad"
    />
    <canvas v-if="ramping" ref="canvas" class="pixel-image_canvas" aria-hidden="true" />
  </span>
</template>

<style scoped>
.pixel-image {
  display: block;
  /* Contain the thumbnail's negative z-index so it can never slip behind an
     ancestor's background. */
  isolation: isolate;
}

/* The thumbnail and the canvas both stretch over the frame and share the image's
   own object-fit classes, so a `object-contain` image keeps its letterboxing at
   every stage instead of jumping when the real one lands. */
.pixel-image_thumb,
.pixel-image_canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  image-rendering: pixelated;
  pointer-events: none;
}

/* A negative z-index puts the thumbnail below the real image whether that image
   is in flow or absolutely positioned by the call site — forcing a position on
   it instead would silently override a call site's own `absolute`. */
.pixel-image_thumb {
  z-index: -1;
}

.pixel-image_canvas {
  z-index: 1;
}
</style>
