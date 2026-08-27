<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from "vue"

// Scroll-driven "grow to full width" frame. The image starts slightly inset and
// scales up to its full layout width as it scrolls toward the centre of the
// viewport, then holds. Driven by GSAP ScrollTrigger `scrub`, which Lenis feeds
// via `lenis.on("scroll", ScrollTrigger.update)` in the default layout, so it
// stays locked to the smooth scroll.
//
// A uniform `scale` is used (rather than animating `width`) so the growth is
// GPU-composited and never triggers per-frame layout reflow. It ends at exactly
// 1, i.e. the element's true full width — no distortion.
const props = withDefaults(
  defineProps<{
    // Starting scale before it grows in. 0.92 ≈ a 4% inset on each side: subtle.
    from?: number
    // Corner radius while growing in, matching the homepage hero (2rem). It
    // shrinks to 0 in step with the scale so the frame is square once it has
    // reached full size at the end of the scroll. Pass "0" to disable.
    radius?: string
  }>(),
  { from: 0.98, radius: "1rem" }
)

const { $gsap } = useNuxtApp()

const el = ref<HTMLElement | null>(null)
let tween: gsap.core.Tween | null = null

onMounted(() => {
  if (!el.value) return
  // Respect reduced-motion: leave the image at full width, static.
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return

  const round = props.radius && props.radius !== "0"

  tween = $gsap.fromTo(
    el.value,
    { scale: props.from, ...(round && { borderRadius: props.radius }) },
    {
      scale: 1,
      // Square off the corners in lockstep with the growth to full size.
      ...(round && { borderRadius: "0rem" }),
      ease: "none",
      scrollTrigger: {
        trigger: el.value,
        // Grow as it enters, reaching full width once centred, then hold.
        start: "top 70%",
        end: "center 20%",
        scrub: true,
      },
    }
  )
})

onBeforeUnmount(() => {
  tween?.scrollTrigger?.kill()
  tween?.kill()
})
</script>

<template>
  <div ref="el" class="expand-image" :style="{ borderRadius: radius }">
    <slot />
  </div>
</template>

<style scoped>
.expand-image {
  /* Grows toward the centre, leaving an even inset on all sides while small. */
  transform-origin: center center;
  will-change: transform;
  /* Clip the slotted image to the animated corner radius. */
  overflow: hidden;
}
</style>
