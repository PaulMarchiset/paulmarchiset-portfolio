<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue"
import type { ImageFieldImage } from "@prismicio/client"
import type { ZoomItem } from "~/composables/useMediaZoom"

// Makes whatever it wraps openable full screen.
//
// It renders `display: contents`, so it adds no box of its own: a sticky grid
// cell, a ParallaxImage frame or an ExpandImage still measure and lay out exactly
// as they did before being wrapped. That matters more here than it usually would
// — several of these frames are ScrollTrigger targets, and an extra element in
// the middle is one more thing for GSAP to measure.
//
// Media that already sits inside a link is left alone: there the click has a
// meaning, and a second one on top of it would be a coin toss.

const props = withDefaults(
  defineProps<{
    image?: ImageFieldImage | null
    /** A video URL, for the video variation of a slice. */
    video?: string | null
    /** Shown under the photograph while it is open. */
    caption?: string | null
    /** width / height, when the call site already knows it (album pages do). */
    ratio?: number | null
    /** Media sharing a group is walked with the arrows while open. */
    group?: string | null
    alt?: string | null
    disabled?: boolean
  }>(),
  {
    image: null,
    video: null,
    caption: null,
    ratio: null,
    group: null,
    alt: null,
    disabled: false,
  }
)

const zoom = useMediaZoom()

const el = ref<HTMLElement | null>(null)
const zoomable = ref(false)
let item: ZoomItem | null = null
let unregister: (() => void) | null = null

onMounted(() => {
  if (props.disabled || !el.value) return
  if (!props.image && !props.video) return
  // The link check happens here rather than at click time, so neither the cursor
  // nor the button role is ever offered for something that will not open.
  if (el.value.closest("a")) return

  item = {
    group: props.group,
    el: el.value,
    image: props.image,
    video: props.video,
    caption: props.caption?.trim() || null,
    ratio: props.ratio,
    alt: props.alt ?? props.image?.alt ?? null,
  }
  unregister = zoom.register(item)
  zoomable.value = true
})

onBeforeUnmount(() => {
  unregister?.()
  unregister = null
  item = null
})

const activate = () => {
  if (item) zoom.open(item)
}
</script>

<template>
  <span
    ref="el"
    class="zoom-media"
    :class="{ 'is-zoomable': zoomable }"
    :role="zoomable ? 'button' : undefined"
    :tabindex="zoomable ? 0 : undefined"
    :aria-label="zoomable ? (video ? 'Play this video full screen' : 'View this image full screen') : undefined"
    @click="activate"
    @keydown.enter.prevent="activate"
    @keydown.space.prevent="activate"
  >
    <slot />
  </span>
</template>

<style scoped>
.zoom-media {
  display: contents;
}

.zoom-media.is-zoomable > :deep(*) {
  cursor: zoom-in;
}

/* An element with no box of its own cannot paint a focus ring, so the child it
   wraps paints one instead. */
.zoom-media.is-zoomable:focus-visible > :deep(*) {
  outline: 2px solid currentColor;
  outline-offset: 4px;
}
</style>
