<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { asImageSrc } from "@prismicio/client"
import type { ZoomItem } from "~/composables/useMediaZoom"

// The full-screen viewer. Mounted once, in the default layout, and empty until
// something is opened.
//
// It lives beside <PageCurtain> rather than inside a slice on purpose: `#main` is
// `overflow-clip` with a `translateZ(0)`, and a transform makes an element a
// containing block for `position: fixed` — so a viewer declared down in a slice
// would be fixed to the page rather than to the viewport. Out here, `fixed` means
// what it says.
//
// The opening is a plain FLIP: the frame is placed on the media's own box and
// then transitions to the box it wants. What makes it exact rather than
// approximate is that the destination box is computed from the image's own aspect
// ratio, so `object-fit: cover` holds at every frame in between — it starts on
// the crop the page was showing and opens out to the whole picture, with nothing
// stretched on the way.
//
// The rect is transitioned rather than a transform: on a single fixed element,
// out of the document flow, that costs one layout of one node per frame, and it
// is the only way to open a crop instead of scaling one.

const zoom = useMediaZoom()
const lenisInstance = useLenisInstance()

// Long enough to read as the frame opening, short enough not to be a wait. The
// site's signature curve, shared with the curtain, the menu and the header.
const MOVE_MS = 520
// How much wheel a closing gesture takes. Roughly one deliberate notch — the
// point is that scrolling away closes, not that it is a scrollbar.
const WHEEL_TO_CLOSE = 90

type Frame = { left: number, top: number, width: number, height: number }

const visible = ref(false)
const shown = ref(false)
const morphing = ref(false)
const frame = ref<Frame | null>(null)
// Carried over from whatever was clicked, and unwound to nothing on the way out —
// several frames on the site are rounded, and ExpandImage's radius is mid-flight
// at any given moment, so it is read at click time rather than assumed.
const radius = ref("0px")
const cachedSrc = ref<string | null>(null)
const fullLoaded = ref(false)
const dialog = ref<HTMLElement | null>(null)
const video = ref<HTMLVideoElement | null>(null)
const track = ref<HTMLElement | null>(null)

// Playback state, mirrored out of the element so the bar can be built from the
// site's own vocabulary — thin rules, tabular figures, the signature ease —
// rather than from whatever the browser draws.
const playing = ref(false)
const muted = ref(false)
// The bar is there while you are doing something and gone while you are only
// watching. It never hides on a paused video: a pause is a decision, and the
// controls are what the decision is made with.
const barIdle = ref(false)
const currentTime = ref(0)
const duration = ref(0)
const fraction = computed(() =>
  duration.value ? Math.min(1, Math.max(0, currentTime.value / duration.value)) : 0
)

const formatTime = (seconds: number) => {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00"
  const total = Math.floor(seconds)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${s.toString().padStart(2, "0")}`
}

const current = zoom.current
const hasSeries = computed(() => zoom.series.value.length > 1)
const counter = computed(() => `${zoom.index.value + 1} / ${zoom.series.value.length}`)

let openedFrom: ZoomItem | null = null
let restoreFocus: HTMLElement | null = null
let closing = false
let timer: ReturnType<typeof setTimeout> | null = null
let wheelTravel = 0
let raf = 0
let scrubbing = false
let idleTimer: ReturnType<typeof setTimeout> | null = null

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

/* ---------------------------------------------------------------- measuring */

// The wrapper is `display: contents` and has no box of its own, so everything is
// measured from the media inside it. PixelImage renders its pixelated stand-in
// first in the DOM, hence the explicit order rather than one grouped selector.
const mediaOf = (item: ZoomItem): HTMLElement | null =>
  item.el.querySelector<HTMLElement>("img.pixel-image_img")
  ?? item.el.querySelector<HTMLElement>("video")
  ?? item.el.querySelector<HTMLElement>("img:not([aria-hidden])")
  ?? (item.el.firstElementChild as HTMLElement | null)

// What the viewer opens *from* is the box you can actually see, which is not
// always the media's own box: inside a ParallaxImage the image is oversized and
// drifting, and only the frame around it is on screen. Measuring the image there
// would start the FLIP from a rect a fifth larger than anything ever shown.
const frameOf = (item: ZoomItem): HTMLElement | null =>
  item.el.querySelector<HTMLElement>("[data-zoom-frame], .parallax-frame, .expand-image")
  ?? mediaOf(item)

const rectOf = (item: ZoomItem): Frame => {
  const el = frameOf(item)
  const r = el?.getBoundingClientRect()
  if (!r || !r.width || !r.height) {
    // Nothing measurable left on the page: open from the middle of the screen
    // rather than from a zero-sized box.
    return { left: window.innerWidth / 2, top: window.innerHeight / 2, width: 0, height: 0 }
  }
  return { left: r.left, top: r.top, width: r.width, height: r.height }
}

const ratioOf = (item: ZoomItem): number => {
  if (item.ratio) return item.ratio
  const d = item.image?.dimensions
  if (d?.width && d?.height) return d.width / d.height
  const el = mediaOf(item)
  if (el instanceof HTMLImageElement && el.naturalWidth) return el.naturalWidth / el.naturalHeight
  if (el instanceof HTMLVideoElement && el.videoWidth) return el.videoWidth / el.videoHeight
  const r = rectOf(item)
  return r.height ? r.width / r.height : 1
}

// The box the media opens to: the largest one of its own proportions that fits.
//
// What is centred is the picture, not the picture plus its caption. Centring the
// pair puts the photograph half a caption above the middle of the screen, which
// on a phone — where a portrait picture already reaches nearly the full height —
// reads as the picture sitting too high with its line stranded at the bottom.
// So the frame is centred on its own and the caption hangs in the margin below.
const targetRect = (item: ZoomItem): Frame => {
  const narrow = window.innerWidth < 768
  const padX = narrow ? 16 : 56
  const padY = narrow ? 64 : 56
  // Whatever hangs below the frame — a caption, or the playback bar — is kept
  // out of the box rather than laid over the picture.
  const chrome = item.video ? 60 : item.caption ? 44 : 0

  const availableW = Math.max(80, window.innerWidth - padX * 2)
  // The chrome is paid for twice: a centred box leaves the same gap above it as
  // below, so the room the caption needs under the picture has to be matched by
  // room over it that nothing uses. That is also what stops a tall photograph
  // from growing until its caption is pushed off the bottom of a phone.
  const availableH = Math.max(80, window.innerHeight - padY * 2 - chrome * 2)

  const ratio = ratioOf(item)
  const width = Math.min(availableW, availableH * ratio)
  const height = width / ratio

  return {
    left: (window.innerWidth - width) / 2,
    top: (window.innerHeight - height) / 2,
    width,
    height,
  }
}

const radiusOf = (item: ZoomItem): string => {
  const el = frameOf(item)
  return el ? getComputedStyle(el).borderTopLeftRadius || "0px" : "0px"
}

const frameStyle = computed(() =>
  frame.value
    ? {
        left: `${frame.value.left}px`,
        top: `${frame.value.top}px`,
        width: `${frame.value.width}px`,
        height: `${frame.value.height}px`,
        borderRadius: radius.value,
      }
    : undefined
)

/* ------------------------------------------------------------------ sources */

// The version already on the page, reused as the first frame of the viewer. It
// is decoded and in cache, so it paints immediately and the opening never starts
// on an empty box while the large file is fetched.
const displayedSrc = (item: ZoomItem): string | null => {
  const el = mediaOf(item)
  return el instanceof HTMLImageElement ? el.currentSrc || el.src || null : null
}

// In place, images are served at 1600–1800px because that is all a column needs.
// Full screen is the one place where that isn't true — but never beyond the
// file's own width, which would only be imgix upscaling a photograph for us.
const fullSrc = computed(() => {
  const item = current.value
  if (!item?.image?.url) return null
  const natural = item.image.dimensions?.width ?? 1400
  return asImageSrc(item.image as never, {
    w: Math.min(1400, natural),
    q: 82,
    auto: ["format", "compress"],
  })
})

/* ------------------------------------------------------------- open / close */

const nextFrame = () =>
  new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  )

async function open() {
  const item = current.value
  if (!item) return

  if (timer) clearTimeout(timer)
  closing = false
  openedFrom = item
  restoreFocus = document.activeElement as HTMLElement | null
  wheelTravel = 0

  // The same lock the curtain and the menu use: momentum left over from the
  // gesture that opened this would otherwise unwind under the viewer.
  lenisInstance.value?.stop()

  cachedSrc.value = displayedSrc(item)
  fullLoaded.value = false
  playing.value = false
  muted.value = false
  barIdle.value = false
  currentTime.value = 0
  duration.value = 0

  const still = reducedMotion()
  morphing.value = false
  radius.value = still ? "0px" : radiusOf(item)
  frame.value = still ? targetRect(item) : rectOf(item)
  visible.value = true

  // The frame is painted on the media's own box first, with no transition, so
  // the first frame of the viewer is indistinguishable from the page underneath.
  await nextTick()
  dialog.value?.focus({ preventScroll: true })
  if (still) {
    shown.value = true
    return
  }

  // Arming the transition before changing the box, rather than in the same
  // patch: a browser is entitled to collapse the two into one style resolution
  // and skip straight to the end.
  morphing.value = true
  await nextTick()
  await nextFrame()

  shown.value = true
  radius.value = "0px"
  frame.value = targetRect(item)
}

async function close() {
  if (closing || !visible.value) return
  closing = true

  const item = current.value

  // The ground and the controls go first, and the photograph is left opaque for
  // the whole way back: it lands on the very box the page is still holding for
  // it, showing the same crop, so the hand-over has nothing to see.
  shown.value = false

  const still = reducedMotion()
  morphing.value = !still
  await nextTick()

  // Walking an album with the arrows moves where you are in it. Closing should
  // leave you in front of the photograph you stopped on, not back where you
  // opened the viewer — so the page goes to it first, under the overlay, and the
  // frame then settles onto it.
  if (item && item !== openedFrom) await centreOnPage(item)
  if (item) {
    radius.value = still ? "0px" : radiusOf(item)
    frame.value = rectOf(item)
  }

  timer = setTimeout(finish, still ? 200 : MOVE_MS)
}

function finish() {
  timer = null
  stopTicking()
  if (idleTimer) clearTimeout(idleTimer)
  idleTimer = null
  scrubbing = false
  playing.value = false
  barIdle.value = false
  visible.value = false
  shown.value = false
  morphing.value = false
  frame.value = null
  radius.value = "0px"
  cachedSrc.value = null
  fullLoaded.value = false
  openedFrom = null
  closing = false

  lenisInstance.value?.start()
  zoom.close()
  restoreFocus?.focus?.({ preventScroll: true })
  restoreFocus = null
}

async function centreOnPage(item: ZoomItem) {
  const el = frameOf(item)
  if (!el) return
  const r = el.getBoundingClientRect()
  const delta = r.top + r.height / 2 - window.innerHeight / 2
  if (Math.abs(delta) < 2) return
  // `force` because Lenis is stopped for as long as the viewer is up — the same
  // reason app.vue passes it while the curtain is down.
  lenisInstance.value?.scrollTo(window.scrollY + delta, { immediate: true, force: true })
  await nextFrame()
}

function go(delta: number) {
  if (!hasSeries.value) return
  zoom.go(delta)
}

/* ------------------------------------------------------------------- events */

function onKeydown(event: KeyboardEvent) {
  if (!visible.value) return

  if (event.key === "Escape") {
    event.preventDefault()
    close()
    return
  }

  // A video is never part of a series, so the arrows are free to mean what they
  // mean everywhere else a video plays.
  if (current.value?.video) {
    const onButton = (document.activeElement as HTMLElement | null)?.tagName === "BUTTON"
    if ((event.key === " " || event.key === "Spacebar") && !onButton) {
      event.preventDefault()
      togglePlay()
      return
    }
    if (event.key === "m" || event.key === "M") {
      event.preventDefault()
      toggleMute()
      return
    }
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault()
      seekBy(event.key === "ArrowRight" ? 5 : -5)
      return
    }
  }

  if (event.key === "ArrowRight") {
    event.preventDefault()
    go(1)
    return
  }
  if (event.key === "ArrowLeft") {
    event.preventDefault()
    go(-1)
    return
  }
  if (event.key === "Tab") {
    // Four controls at most, and nothing behind the overlay should be reachable
    // while it is up.
    const focusable = dialog.value?.querySelectorAll<HTMLElement>("button, [role='slider']")
    if (!focusable?.length) {
      event.preventDefault()
      dialog.value?.focus({ preventScroll: true })
      return
    }
    const list = [...focusable]
    const first = list[0]!
    const last = list[list.length - 1]!
    const active = document.activeElement
    if (event.shiftKey && (active === first || active === dialog.value)) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && active === last) {
      event.preventDefault()
      first.focus()
    }
  }
}

function onWheel(event: WheelEvent) {
  event.preventDefault()
  if (closing) return
  wheelTravel += Math.abs(event.deltaY)
  if (wheelTravel > WHEEL_TO_CLOSE) close()
}

// Lenis leaves native touch scrolling alone, so on a phone the page underneath
// would still move behind the viewer unless the gesture is swallowed here. The
// video is exempt: its controls are dragged.
function onTouchMove(event: TouchEvent) {
  // The seek rule declares `touch-action: none` and handles its own dragging, so
  // it is left to do that without the gesture being cancelled underneath it.
  if ((event.target as HTMLElement | null)?.closest(".media-zoom_track")) return
  event.preventDefault()
}

/* ---------------------------------------------------------------- playback */

// The native control bar is the one piece of chrome on this site that nobody
// designed: a grey rounded slab with a system font, over photographs that were
// placed to the pixel. So the element is handed over bare and the bar below is
// built from the same parts as everything else here.
//
// Reading the time back on a frame loop rather than from `timeupdate`, which
// fires about four times a second — at that rate a one-pixel rule visibly steps
// along instead of travelling.
function tick() {
  const el = video.value
  if (el) {
    if (!scrubbing) currentTime.value = el.currentTime
    duration.value = Number.isFinite(el.duration) ? el.duration : 0
  }
  raf = requestAnimationFrame(tick)
}

function startTicking() {
  if (!raf) raf = requestAnimationFrame(tick)
}

function stopTicking() {
  if (raf) cancelAnimationFrame(raf)
  raf = 0
}

// A muted autoplay loop in the page is a texture; full screen it is something you
// chose to watch. Sound is asked for, and refused gracefully — a browser that
// blocks it gets the muted version rather than a video that never starts.
async function playVideo() {
  const el = video.value
  const item = current.value
  if (!el || !item) return

  const source = mediaOf(item)
  if (source instanceof HTMLVideoElement && Number.isFinite(source.currentTime)) {
    el.currentTime = source.currentTime
  }

  duration.value = Number.isFinite(el.duration) ? el.duration : 0
  startTicking()

  el.muted = false
  try {
    await el.play()
  } catch {
    el.muted = true
    el.play().catch(() => {})
  }
  muted.value = el.muted
}

// How long the bar stays after the last thing you did. Short: it is never more
// than a mouse move away, and anything longer reads as it having been forgotten
// rather than withdrawn. Hovering or holding focus keeps it up regardless, so
// this only ever runs out on someone who has settled into watching.
const IDLE_MS = 1100

function keepBarUp() {
  barIdle.value = false
  if (idleTimer) clearTimeout(idleTimer)
  idleTimer = null
  if (!playing.value) return

  idleTimer = setTimeout(() => {
    idleTimer = null
    // Not while it is being used, and not while it holds the focus — a keyboard
    // user would otherwise be tabbing into something invisible.
    if (scrubbing || !playing.value) return
    const focused = document.activeElement
    if (focused instanceof HTMLElement && focused.closest(".media-zoom_bar")) return
    // A pointer resting on the bar sends no events at all, so hovering it has to
    // be asked about rather than waited for.
    if (dialog.value?.querySelector(".media-zoom_bar:hover")) return
    barIdle.value = true
  }, IDLE_MS)
}

function togglePlay() {
  const el = video.value
  if (!el) return
  // A tap on a phone has no hover to precede it: the first one brings the bar
  // back, and only then does a tap mean play or pause.
  if (barIdle.value) {
    keepBarUp()
    return
  }
  if (el.paused) el.play().catch(() => {})
  else el.pause()
}

function toggleMute() {
  const el = video.value
  if (!el) return
  el.muted = !el.muted
  muted.value = el.muted
}

function seekBy(seconds: number) {
  const el = video.value
  if (!el || !el.duration) return
  el.currentTime = Math.min(el.duration, Math.max(0, el.currentTime + seconds))
  currentTime.value = el.currentTime
}

function seekTo(clientX: number) {
  const rail = track.value
  const el = video.value
  if (!rail || !el || !el.duration) return
  const r = rail.getBoundingClientRect()
  const f = Math.min(1, Math.max(0, (clientX - r.left) / r.width))
  el.currentTime = f * el.duration
  currentTime.value = el.currentTime
}

function onTrackDown(event: PointerEvent) {
  scrubbing = true
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  seekTo(event.clientX)
}

function onTrackMove(event: PointerEvent) {
  if (scrubbing) seekTo(event.clientX)
}

function onTrackUp(event: PointerEvent) {
  if (!scrubbing) return
  scrubbing = false
  const el = event.currentTarget as HTMLElement
  if (el.hasPointerCapture(event.pointerId)) el.releasePointerCapture(event.pointerId)
  keepBarUp()
}

// Every pointer move would otherwise tear down and rebuild the timer, which is a
// lot of work to decide the same thing sixty times a second.
let lastActivity = 0
function onPointerActivity() {
  if (!current.value?.video) return
  const now = performance.now()
  if (!barIdle.value && now - lastActivity < 200) return
  lastActivity = now
  keepBarUp()
}

/* ------------------------------------------------------------------- wiring */

watch(
  () => zoom.isOpen.value,
  (isOpen) => {
    if (isOpen) open()
    else if (visible.value && !closing) close()
  }
)

// Starting to play begins the countdown; pausing cancels it and brings the bar
// back, whether the pause came from the button, the picture or the keyboard.
watch(playing, () => keepBarUp())

// Walking the series re-frames in place: the box travels from one photograph's
// proportions to the next while the images cross-fade. No FLIP here — there is
// nothing on screen to fly from.
watch(
  () => zoom.index.value,
  () => {
    const item = current.value
    if (!visible.value || closing || !item) return
    cachedSrc.value = displayedSrc(item)
    fullLoaded.value = false
    morphing.value = !reducedMotion()
    frame.value = targetRect(item)
  }
)

// Nothing in the viewer navigates, but a navigation started elsewhere (a browser
// back, a link reached with the keyboard before it opened) would leave it up over
// a page whose media has unmounted — and Lenis stopped with it.
const route = useRoute()
watch(
  () => route.fullPath,
  () => {
    if (visible.value) finish()
  }
)

function onResize() {
  const item = current.value
  if (!visible.value || closing || !item) return
  morphing.value = false
  frame.value = targetRect(item)
}

onMounted(() => {
  window.addEventListener("keydown", onKeydown)
  window.addEventListener("resize", onResize)
})

onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKeydown)
  window.removeEventListener("resize", onResize)
  stopTicking()
  if (timer) clearTimeout(timer)
  if (visible.value) lenisInstance.value?.start()
})
</script>

<template>
  <div
    v-if="visible"
    ref="dialog"
    class="media-zoom"
    :class="{ 'is-shown': shown }"
    role="dialog"
    aria-modal="true"
    aria-label="Full screen view"
    tabindex="-1"
    @click="close"
    @wheel="onWheel"
    @touchmove="onTouchMove"
    @pointermove="onPointerActivity"
    @pointerdown="onPointerActivity"
  >
    <button
      type="button"
      class="media-zoom_control media-zoom_close"
      aria-label="Close full screen view"
      @click.stop="close"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
        <path d="M5 5l14 14M19 5L5 19" stroke-linecap="round" />
      </svg>
    </button>

    <template v-if="hasSeries">
      <button
        type="button"
        class="media-zoom_control media-zoom_prev"
        aria-label="Previous photograph"
        @click.stop="go(-1)"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
      <button
        type="button"
        class="media-zoom_control media-zoom_next"
        aria-label="Next photograph"
        @click.stop="go(1)"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M9 5l7 7-7 7" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
      <p class="media-zoom_counter font-sans font-light">{{ counter }}</p>
    </template>

    <figure
      class="media-zoom_frame"
      :class="{ 'is-morphing': morphing }"
      :style="frameStyle"
      @click.stop="close"
    >
      <video
        v-if="current?.video"
        ref="video"
        class="media-zoom_media"
        :src="current.video"
        loop
        playsinline
        @click.stop="togglePlay"
        @loadedmetadata="playVideo"
        @play="playing = true"
        @pause="playing = false"
        @volumechange="muted = video?.muted ?? false"
      />
      <template v-else>
        <img
          v-if="cachedSrc"
          :src="cachedSrc"
          class="media-zoom_media"
          alt=""
          aria-hidden="true"
        >
        <img
          v-if="fullSrc"
          :key="fullSrc"
          :src="fullSrc"
          class="media-zoom_media media-zoom_full"
          :class="{ 'is-loaded': fullLoaded }"
          :alt="current?.alt ?? ''"
          @load="fullLoaded = true"
        >
      </template>

      <figcaption v-if="current?.caption" class="media-zoom_caption font-sans font-light">
        {{ current.caption }}
      </figcaption>

      <!-- Set below the picture rather than over it, in the place the caption
           takes on a photograph: the same line of chrome, doing another job. -->
      <div
        v-if="current?.video"
        class="media-zoom_bar font-sans font-light"
        :class="{ 'is-idle': barIdle }"
        @click.stop
      >
        <button
          type="button"
          class="media-zoom_btn"
          :aria-label="playing ? 'Pause' : 'Play'"
          @click.stop="togglePlay"
        >
          <svg v-if="playing" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M8 5h3v14H8zM13 5h3v14h-3z" />
          </svg>
          <svg v-else viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M8 4.5l12 7.5-12 7.5z" />
          </svg>
        </button>

        <div
          ref="track"
          class="media-zoom_track"
          :style="{ '--p': fraction }"
          role="slider"
          tabindex="0"
          aria-label="Seek"
          :aria-valuemin="0"
          :aria-valuemax="Math.round(duration)"
          :aria-valuenow="Math.round(currentTime)"
          :aria-valuetext="`${formatTime(currentTime)} of ${formatTime(duration)}`"
          @pointerdown.stop="onTrackDown"
          @pointermove="onTrackMove"
          @pointerup="onTrackUp"
          @pointercancel="onTrackUp"
        >
          <span class="media-zoom_fill" />
          <span class="media-zoom_head" />
        </div>

        <p class="media-zoom_time">{{ formatTime(currentTime) }} / {{ formatTime(duration) }}</p>

        <button
          type="button"
          class="media-zoom_btn"
          :aria-label="muted ? 'Unmute' : 'Mute'"
          @click.stop="toggleMute"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
            <path d="M11 5L6.5 9H3v6h3.5L11 19z" fill="currentColor" stroke-linejoin="round" />
            <path v-if="muted" d="M16 9.5l5 5M21 9.5l-5 5" stroke-linecap="round" />
            <path v-else d="M15.5 9.2a4 4 0 010 5.6M18.4 6.8a8 8 0 010 10.4" stroke-linecap="round" />
          </svg>
        </button>
      </div>
    </figure>
  </div>
</template>

<style scoped>
.media-zoom {
  position: fixed;
  inset: 0;
  /* Above the header (z-50) but below the curtain (z-60): a navigation still
     covers everything, viewer included. */
  z-index: 55;
  color: var(--main-white);
  overscroll-behavior: contain;
  cursor: zoom-out;
}

/* On the way out the photograph is still travelling, but the page below it is
   live again — closing one image and opening the next should not mean waiting
   out an animation. */
.media-zoom:not(.is-shown) {
  pointer-events: none;
}

/* Everything except the photograph fades. The photograph itself stays opaque
   from the first frame to the last, because at both ends it is sitting exactly
   where the page's own copy is — fading it would be fading one image into an
   identical one, and any drift between the two would show. */
.media-zoom::before {
  content: "";
  position: absolute;
  inset: 0;
  /* Near-black rather than the site's white: full screen, the ground is only
     there to stop the photograph being read as part of the page. */
  background-color: rgb(9 9 9 / 0.94);
  opacity: 0;
  transition: opacity 320ms cubic-bezier(0.83, 0, 0.29, 0.99);
}

.media-zoom.is-shown::before {
  opacity: 1;
}

.media-zoom_frame {
  position: absolute;
  margin: 0;
  /* Not `overflow: hidden`: the caption and the playback bar hang below the box
     and would be cut off by it. The media rounds itself instead. */
  will-change: left, top, width, height;
}

/* Only while the frame is travelling. Left off for the resize, which has to land
   in one frame, and for the first paint, which is the FLIP's starting box. */
.media-zoom_frame.is-morphing {
  transition:
    left 520ms cubic-bezier(0.83, 0, 0.29, 0.99),
    top 520ms cubic-bezier(0.83, 0, 0.29, 0.99),
    width 520ms cubic-bezier(0.83, 0, 0.29, 0.99),
    height 520ms cubic-bezier(0.83, 0, 0.29, 0.99),
    border-radius 520ms cubic-bezier(0.83, 0, 0.29, 0.99);
}

.media-zoom_media {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  /* `cover` throughout, which is exact rather than a compromise: the destination
     box has the image's own proportions, so the crop is fully open by the time
     the frame stops. */
  object-fit: cover;
  object-position: center;
  /* Follows the frame's radius as it unwinds, which is what clips the media now
     that the frame itself no longer does. */
  border-radius: inherit;
}

video.media-zoom_media {
  cursor: pointer;
}

.media-zoom_full {
  opacity: 0;
  transition: opacity 300ms ease;
}

.media-zoom_full.is-loaded {
  opacity: 1;
}

.media-zoom_caption {
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  padding-top: 0.75rem;
  text-align: center;
  font-size: 0.875rem;
  text-transform: capitalize;
  opacity: 0;
  transition: opacity 320ms cubic-bezier(0.83, 0, 0.29, 0.99);
}

.media-zoom.is-shown .media-zoom_caption {
  opacity: 0.65;
}

/* --------------------------------------------------------------- playback */

.media-zoom_bar {
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  display: flex;
  align-items: center;
  gap: 1rem;
  padding-top: 1rem;
  font-size: 0.8125rem;
  opacity: 0;
  transition: opacity 320ms cubic-bezier(0.83, 0, 0.29, 0.99);
  cursor: default;
}

.media-zoom.is-shown .media-zoom_bar {
  opacity: 1;
}

/* Withdrawn while the film is simply running, and back on the first sign of
   anyone. */
.media-zoom.is-shown .media-zoom_bar.is-idle {
  opacity: 0;
  pointer-events: none;
  transition-duration: 300ms;
}

.media-zoom_btn {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  color: inherit;
  opacity: 0.55;
  cursor: pointer;
  transition: opacity 300ms cubic-bezier(0.83, 0, 0.29, 0.99);
}

.media-zoom_btn:hover,
.media-zoom_btn:focus-visible {
  opacity: 1;
}

.media-zoom_btn svg {
  width: 1.125rem;
  height: 1.125rem;
}

/* A rule, not a slab. The hit area is 18px tall so it can be grabbed; what is
   drawn in it is one pixel. */
.media-zoom_track {
  position: relative;
  flex: 1;
  height: 18px;
  cursor: pointer;
  touch-action: none;
}

.media-zoom_track::before,
.media-zoom_fill {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  height: 1px;
  background-color: currentColor;
  transition: height 200ms cubic-bezier(0.83, 0, 0.29, 0.99);
}

.media-zoom_track::before {
  opacity: 0.3;
}

.media-zoom_fill {
  transform: scaleX(var(--p, 0));
  transform-origin: left center;
}

.media-zoom_head {
  position: absolute;
  top: 50%;
  left: calc(var(--p, 0) * 100%);
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background-color: currentColor;
  transform: translate(-50%, -50%);
  opacity: 0;
  transition: opacity 200ms cubic-bezier(0.83, 0, 0.29, 0.99);
}

.media-zoom_track:hover .media-zoom_head,
.media-zoom_track:focus-visible .media-zoom_head {
  opacity: 1;
}

.media-zoom_track:hover::before,
.media-zoom_track:hover .media-zoom_fill {
  height: 2px;
}

.media-zoom_time {
  flex-shrink: 0;
  opacity: 0.55;
  font-variant-numeric: tabular-nums;
}

.media-zoom_control {
  position: absolute;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 3rem;
  height: 3rem;
  border-radius: 999px;
  color: inherit;
  opacity: 0;
  cursor: pointer;
  transition: opacity 300ms cubic-bezier(0.83, 0, 0.29, 0.99);
}

.media-zoom.is-shown .media-zoom_control {
  opacity: 0.55;
}

.media-zoom.is-shown .media-zoom_control:hover,
.media-zoom.is-shown .media-zoom_control:focus-visible {
  opacity: 1;
}

.media-zoom_control svg {
  width: 1.5rem;
  height: 1.5rem;
}

.media-zoom_close {
  top: 1rem;
  right: 1rem;
}

.media-zoom_prev,
.media-zoom_next {
  top: 50%;
  transform: translateY(-50%);
}

.media-zoom_prev {
  left: 0.5rem;
}

.media-zoom_next {
  right: 0.5rem;
}

.media-zoom_counter {
  position: absolute;
  bottom: 1.25rem;
  left: 0;
  right: 0;
  text-align: center;
  font-size: 0.8125rem;
  font-variant-numeric: tabular-nums;
  opacity: 0;
  transition: opacity 320ms cubic-bezier(0.83, 0, 0.29, 0.99);
}

.media-zoom.is-shown .media-zoom_counter {
  opacity: 0.5;
}

@media (max-width: 767px) {
  .media-zoom_control {
    width: 2.75rem;
    height: 2.75rem;
  }

  .media-zoom_prev {
    left: 0;
  }

  .media-zoom_next {
    right: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  /* No travel: the viewer simply is, and the ground fades. */
  .media-zoom_frame.is-morphing {
    transition: none;
  }

  .media-zoom::before,
  .media-zoom_caption,
  .media-zoom_counter,
  .media-zoom_control,
  .media-zoom_bar {
    transition-duration: 160ms;
  }
}
</style>
