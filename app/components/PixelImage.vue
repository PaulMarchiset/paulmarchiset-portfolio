<script lang="ts">
// Shared by every PixelImage on the page, so it lives outside `setup`.
//
// Frames that come on screen together — a grid scrolling in — would otherwise
// run their steps on the very same ticks, and those paints pile up into one long
// frame. Each ramp starts a little after the one before it, so their steps
// interleave instead of stacking.
const STAGGER_MS = 60
let nextRampAt = 0

function takeRampSlot(): number {
  const now = performance.now()
  const at = Math.max(now, nextRampAt)
  nextRampAt = at + STAGGER_MS
  return at - now
}
</script>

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
//  2. Once the frame is on screen, a temporary canvas plays a resolution ramp
//     over it — 8, 16, 32, 48, 96, 128 blocks across, 100ms apart — then removes
//     itself. The steps up to the thumbnail's width are drawn from the thumbnail
//     itself, already loaded. The ramp then holds there until the real image has
//     fully loaded, and only then plays its last steps, from a 128px copy. The
//     real image stays hidden until the ramp ends, so it is never seen sharp
//     before being pixelated. It is a reveal, not a placeholder.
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
// While true the real image is hidden and the thumbnail (then the canvas) shows
// in its place. Only ever set on the client, and only when a ramp will run.
const held = ref(false)

const STEPS = [8, 16, 32, 48, 96, 128]
const STEP_MS = 100

// The last steps draw from a small copy of the image, never from the <img>.
//
// Drawing the <img> into a canvas makes the browser decode the full-size file
// synchronously on the main thread — `decoding="async"` and `decode()` do not
// change that for a canvas, both measured: 50–120ms per image, and most of what
// was left of the freezes while scrolling. The ramp never shows more than 128
// blocks across, so a 128px copy holds every pixel it needs and decodes in a
// fraction of a millisecond. Same params as the real image, for the same reason
// as the thumbnail.
const rampSrc = computed(() =>
  hasImage.value
    ? asImageSrc(props.field as never, {
        ...props.imgixParams,
        w: STEPS[STEPS.length - 1],
        auto: ["format", "compress"],
      })
    : null
)

let cancelled = false
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

const loadImage = (src: string) => {
  const img = new Image()
  img.src = src
  // Settles once the file is loaded and decoded. Tiny files, so this is cheap.
  return img.decode().then(() => img)
}

// Resolves once the real image has fully loaded.
let markLoaded: () => void = () => {}
const imageLoaded = new Promise<void>((resolve) => (markLoaded = resolve))

function release() {
  ramping.value = false
  held.value = false
}

async function runRamp() {
  if (cancelled || ramping.value) return

  await wait(takeRampSlot())
  if (cancelled) return

  const thumb = root.value?.querySelector<HTMLImageElement>("img.pixel-image_thumb")
  const thumbReady = await thumb?.decode().then(() => true, () => false)
  if (!thumb || !thumbReady || cancelled) return release()

  ramping.value = true
  await nextTick()
  const el = canvas.value
  const ctx = el?.getContext("2d")
  if (!el || !ctx || cancelled) return release()

  // Pixelate by letting CSS do the enlarging. Each step sizes the canvas to the
  // step's resolution and draws the source into it once; the canvas is already
  // stretched over the frame with `image-rendering: pixelated`, so the browser
  // blows those few pixels up into hard blocks for free. (Copying the canvas onto
  // itself to enlarge it instead forces a GPU readback: 15–30ms per step.)
  const ratio = thumb.naturalHeight / thumb.naturalWidth
  const paint = (source: HTMLImageElement, resolution: number) => {
    el.width = Math.max(1, Math.round(resolution))
    el.height = Math.max(1, Math.round(resolution * ratio))
    // Resizing a canvas resets its context, smoothing included.
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(source, 0, 0, el.width, el.height)
  }

  // First half: as far as the thumbnail's own pixels go.
  const early = STEPS.filter((s) => s <= thumb.naturalWidth)
  const late = STEPS.filter((s) => s > thumb.naturalWidth)
  for (const [i, step] of early.entries()) {
    if (i > 0) await wait(STEP_MS)
    if (cancelled) return
    paint(thumb, step)
  }

  // Hold on the last of those until the real image is entirely there, then
  // fetch the small copy for the finish.
  await imageLoaded
  const small = await (rampSrc.value ? loadImage(rampSrc.value).catch(() => null) : null)
  if (cancelled) return

  if (small) {
    for (const step of late) {
      await wait(STEP_MS)
      if (cancelled) return
      paint(small, step)
    }
    await wait(STEP_MS)
  }

  release()
}

// The ramp starts only once the frame is actually on screen.
//
// `loading="lazy"` is not a good enough proxy for visibility: browsers start lazy
// images roughly a screen and a half early, and a cached one fires its load
// before it is anywhere near the viewport. Running the ramp off screen spends
// main-thread time exactly while the page is still laying out — and nobody sees
// the reveal anyway.
let observer: IntersectionObserver | null = null

function onLoad() {
  markLoaded()
}

// A broken image is not worth hiding behind a ramp that would wait for it forever.
function onError() {
  cancelled = true
  release()
}

onMounted(() => {
  if (!root.value) return

  // A cached image can finish loading before Vue attaches the listener, in which
  // case `load` never fires and the ramp would hold forever.
  const img = root.value.querySelector<HTMLImageElement>("img.pixel-image_img")
  if (img?.complete && img.naturalWidth) markLoaded()

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
  held.value = true

  observer = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return
    observer?.disconnect()
    observer = null
    runRamp()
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
  <span v-if="hasImage" ref="root" class="pixel-image" :class="[wrapperClass, { 'is-held': held }]" :style="{ position, aspectRatio: ratio ? String(ratio) : undefined }">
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
      @error="onError"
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

/* Hidden, not removed: it keeps its box, and it keeps loading. */
.is-held .pixel-image_img {
  opacity: 0;
}
</style>
