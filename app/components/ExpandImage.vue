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
  }>(),
  { from: 0.98 }
)

const { $gsap } = useNuxtApp()

const el = ref<HTMLElement | null>(null)
let tween: gsap.core.Tween | null = null

onMounted(() => {
  if (!el.value) return
  // Respect reduced-motion: leave the image at full width, static.
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return

  tween = $gsap.fromTo(
    el.value,
    { scale: props.from },
    {
      scale: 1,
      ease: "none",
      scrollTrigger: {
        trigger: el.value,
        // Grow as it enters, reaching full width once centred, then hold.
        start: "top 70%",
        end: "center 70%",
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
  <div ref="el" class="expand-image">
    <slot />
  </div>
</template>

<style scoped>
.expand-image {
  /* Grows toward the centre, leaving an even inset on all sides while small. */
  transform-origin: center center;
  will-change: transform;
}
</style>
