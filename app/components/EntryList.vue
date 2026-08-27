<script setup lang="ts">
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import type { ImageFieldImage } from '@prismicio/client'

// The rows of a Record slice. Education and experience used to be two slices
// around this component; they are now one slice added twice, so the only thing
// that ever differed between them — the word above the list — is content.
//
// No headings and no rules: the table form was borrowed from a reference that is
// built on them, and this site is not.
//
// The image behind a row is reached two different ways, because the two pointers
// are not the same instrument. A mouse hovers, so the image simply follows it. A
// finger cannot hover, so below lg the row is tapped instead and the image wipes
// open across the list at the height the finger landed. Same content, same
// element — only the gesture and the geometry differ, and the geometry is settled
// in CSS from two coordinates the script publishes as custom properties.

export type Entry = {
  years?: string | null
  title?: string | null
  place?: string | null
  location?: string | null
  image?: ImageFieldImage | null
}

const props = defineProps<{ entries: Entry[] }>()

// "2024 — now" has to outrank "2024", and "2022 — 2024" has to sit below both, so
// the rank is the latest year mentioned — with anything still running promoted
// past every printed year.
function rank(years?: string | null) {
  const text = (years ?? '').toLowerCase()
  const found = [...text.matchAll(/\d{4}/g)].map((match) => Number(match[0]))

  // Anything still running sits above everything finished, and the ongoing ones
  // sort among themselves by the year they *began* — so "2024 — now" comes before
  // "2023 — now". Returning one flat value for all of them left them tied, and
  // they fell back to whatever order Prismic happened to give.
  if (/\b(now|present|today|current)\b/.test(text)) {
    return 100000 + (found.length ? Math.min(...found) : 0)
  }

  // Finished entries rank on the year they ended.
  return found.length ? Math.max(...found) : 0
}

const sorted = computed(() =>
  [...props.entries]
    .filter((entry) => entry?.title?.trim())
    .sort((a, b) => rank(b.years) - rank(a.years))
)

const hovered = ref<number | null>(null)
const tapped = ref<number | null>(null)
// x and y in pixels for the pointer that follows a mouse; fx as a 0–1 fraction of
// the list's width as well, because the tap layout has to keep the image inside
// the list and CSS can only clamp it against the list if it is told where the
// finger fell in the list's own terms.
const pointer = ref({ x: 0, y: 0, fx: 0 })
const frame = ref<HTMLElement | null>(null)

// A tap wins over a stale hover: touch devices still emit the mouse events, so
// without this the two could disagree about which row is open.
const active = computed(() => tapped.value ?? hovered.value)

const preview = computed(() => {
  if (active.value === null) return null
  const entry = sorted.value[active.value]
  return entry?.image?.url ? entry.image : null
})

// Matched to the `lg` breakpoint the rest of this file lays out on, and read from
// a live MediaQueryList rather than measured per event — onMove fires on every
// mouse move, and matchMedia is not free enough for that.
const TAP_QUERY = '(max-width: 1023.98px)'
const tapMode = ref(false)
let mql: MediaQueryList | null = null

function onQueryChange(event: MediaQueryListEvent) {
  tapMode.value = event.matches
  // The gesture that opened the image no longer exists on the other side of the
  // breakpoint, so nothing should stay open across it.
  hovered.value = null
  tapped.value = null
}

onMounted(() => {
  mql = window.matchMedia(TAP_QUERY)
  tapMode.value = mql.matches
  mql.addEventListener('change', onQueryChange)
})

onBeforeUnmount(() => {
  mql?.removeEventListener('change', onQueryChange)
  mql = null
  document.removeEventListener('click', onOutsideClick)
})

function pointFrom(event: MouseEvent) {
  const box = frame.value?.getBoundingClientRect()
  if (!box) return null
  const x = event.clientX - box.left
  return {
    x,
    y: event.clientY - box.top,
    fx: box.width ? x / box.width : 0,
  }
}

function onMove(event: MouseEvent) {
  if (tapMode.value) return
  const point = pointFrom(event)
  if (point) pointer.value = point
}

function onEnter(index: number) {
  if (tapMode.value) return
  hovered.value = index
}

// Where to reopen once the frame currently on screen has finished wiping shut.
let pendingTap: { index: number, point: { x: number, y: number, fx: number } } | null = null

// Tapping the open row closes it — and because the image never takes the pointer,
// tapping the image itself is tapping that same row, so it closes under the
// finger that opened it.
function onTap(event: MouseEvent, index: number) {
  if (!tapMode.value) return

  const point = pointFrom(event)
  if (!point) return

  if (tapped.value === index) {
    pendingTap = null
    tapped.value = null
    return
  }

  // Another row while one is already open. Closing first and reopening at the new
  // place is the whole gesture; swapping the picture inside a frame that never
  // moved reads as a glitch, because the frame is what says *where* you tapped.
  if (tapped.value !== null) {
    pendingTap = { index, point }
    tapped.value = null
    return
  }

  pointer.value = point
  tapped.value = index
}

// Hung off the leave hook rather than a timer: the reopen cannot drift from the
// CSS duration, and it is immediate when the transition is off — under
// reduced motion a timer would leave a held gap with nothing in it.
function onAfterLeave() {
  if (!pendingTap) return
  pointer.value = pendingTap.point
  tapped.value = pendingTap.index
  pendingTap = null
}

// Anywhere off the list closes it. `click` rather than `pointerdown` so that
// dragging the page to scroll is not mistaken for dismissing — a scroll never
// produces a click.
//
// The click that *opens* the image reaches this too, since the listener goes on
// as soon as the row sets `tapped`. It is harmless: that click's target is a row,
// which is inside the list, so it takes the same early exit as a tap on the image
// itself — the image never receives the pointer, so it is the row underneath that
// is hit either way.
function onOutsideClick(event: MouseEvent) {
  if (!frame.value || frame.value.contains(event.target as Node)) return
  pendingTap = null
  tapped.value = null
}

watch(tapped, (index) => {
  if (index === null) {
    document.removeEventListener('click', onOutsideClick)
  } else {
    document.addEventListener('click', onOutsideClick)
  }
})

const previewParams = {
  auto: ['format', 'compress'] as ('format' | 'compress')[],
  q: 70,
  w: 700,
}
</script>

<template>
  <div ref="frame" class="frame relative" @mousemove="onMove" @mouseleave="hovered = null">
    <ul class="flex flex-col">
      <li
        v-for="(entry, i) in sorted"
        :key="`${entry.title}-${i}`"
        class="row grid gap-1 lg:gap-10 py-5"
        :class="{ 'is-dim': active !== null && active !== i }"
        @mouseenter="onEnter(i)"
        @click="onTap($event, i)"
      >
        <span class="font-sans font-light text-base opacity-40">{{ entry.years }}</span>
        <span class="title font-serif font-light">{{ entry.title }}</span>
        <!-- Institution and city stack rather than compete for the same line:
             with both on one row the longer titles ran into them. -->
        <span class="flex flex-col lg:items-end lg:text-right">
          <span class="font-sans font-light text-base opacity-65">{{ entry.place }}</span>
          <span v-if="entry.location" class="font-sans font-light text-sm opacity-40">
            {{ entry.location }}
          </span>
        </span>
      </li>
    </ul>

    <!-- Follows the cursor rather than sitting in a fixed panel, so it costs the
         list no room and the rows keep their full width. The script hands CSS
         where the pointer is and no layout at all; each mode reads the axes and
         the units it needs. -->
    <Transition name="wipe" @after-leave="onAfterLeave">
      <div
        v-if="preview"
        class="preview"
        :style="{
          '--pointer-x': `${pointer.x}px`,
          '--pointer-y': `${pointer.y}px`,
          '--pointer-fx': pointer.fx,
        }"
        aria-hidden="true"
      >
        <div class="preview__inner">
          <!-- No height here: hovering, the image keeps its own ratio. The tap
               layout is the only one that caps it, and it does so in CSS. -->
          <PixelImage
            :field="preview"
            :imgix-params="previewParams"
            wrapper-class="block w-full"
            class="block w-full object-cover"
          />
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.row {
  grid-template-columns: 1fr;
  transition: opacity 0.3s cubic-bezier(0.83, 0, 0.29, 0.99);
}

@media (min-width: 1024px) {
  .row {
    grid-template-columns: 9rem 1fr 16rem;
    align-items: baseline;
  }
}

.row.is-dim {
  opacity: 0.35;
}

.title {
  font-size: clamp(1.25rem, 2.2vw, 1.6rem);
  line-height: 1.15;
}

.preview {
  position: absolute;
  top: 0;
  left: 0;
  width: 18rem;
  /* Vertically centred on the pointer and pushed clear of it horizontally. It can
     sit near the cursor because it never receives the pointer: the row underneath
     keeps the hover, which is what decides which image is showing at all. */
  transform: translate3d(var(--pointer-x, 0), var(--pointer-y, 0), 0) translate(15%, -50%);
  pointer-events: none;
  z-index: 5;
}

.preview__inner {
  width: 100%;
}

/* Tap mode. The frame opens from nothing to --tap-w while the image inside holds
   that same width throughout — what travels is the edge of the frame, not the
   picture, which would otherwise be stretched open rather than revealed.
   --tap-w is the one number to tune here; nothing constrains the height, so the
   image is sized by its width and keeps its own ratio. Both boxes read it, and it
   is in vw rather than a percentage precisely so the inner one does not resolve
   against the parent that is busy animating. */
@media (max-width: 1023.98px) {
  .preview {
    --tap-w: min(58vw, 22rem);
    width: var(--tap-w);
    overflow: hidden;
    /* The left edge sits under the finger, so the wipe starts there and opens
       rightward from it. Tapping near the right of the list would put the far
       edge off-screen, so the clamp slides it back just far enough to fit —
       measured against the list itself, which is what --pointer-fx is for. */
    left: clamp(
      0px,
      calc(var(--pointer-fx, 0) * 100%),
      calc(100% - var(--tap-w))
    );
    /* Never transitioned: every change of row tears this element down and builds
       a new one, so it is only ever placed once, already at the right spot. */
    transform: translate3d(0, var(--pointer-y, 0), 0) translate(0, -50%);
  }

  .preview__inner {
    width: var(--tap-w);
  }

  .wipe-enter-active,
  .wipe-leave-active {
    transition: width 0.5s cubic-bezier(0.83, 0, 0.29, 0.99);
  }

  .wipe-enter-from,
  .wipe-leave-to {
    width: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .row {
    transition: none;
  }

  .preview,
  .wipe-enter-active,
  .wipe-leave-active {
    transition: none;
  }
}
</style>
