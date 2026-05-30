<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from "vue"

// Reusable scroll-driven parallax frame. Drops any image (PrismicImage, <img>,
// <picture>) into an overflow-clipped frame and drifts it vertically as the
// frame travels through the viewport. The drift is driven by GSAP ScrollTrigger
// `scrub`, which Lenis already feeds via `lenis.on("scroll", ScrollTrigger.update)`
// in the default layout — so it stays in sync with the smooth scroll.
const props = withDefaults(
  defineProps<{
    // How far the image drifts, in % of its height, at each scroll extreme.
    // Kept comfortably below the 10% of headroom the 1.2 scale provides so the
    // frame edges are never revealed.
    speed?: number
    // Set when the frame has an explicit height (e.g. h-screen) and the inner
    // image relies on h-full to fill it.
    fill?: boolean
  }>(),
  { speed: 10, fill: false }
)

const { $gsap, $ScrollTrigger } = useNuxtApp()

const frame = ref<HTMLElement | null>(null)
const inner = ref<HTMLElement | null>(null)
let tween: gsap.core.Tween | null = null

onMounted(() => {
  if (!frame.value || !inner.value) return
  // Respect reduced-motion: leave the image static (CSS resets the scale too).
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return

  tween = $gsap.fromTo(
    inner.value,
    { yPercent: -props.speed, scale: 1.2 },
    {
      yPercent: props.speed,
      scale: 1.2,
      ease: "none",
      scrollTrigger: {
        trigger: frame.value,
        start: "top bottom",
        end: "bottom top",
        scrub: true,
      },
    }
  )

  // Frame height depends on the image, so re-measure once it has loaded.
  const img = inner.value.querySelector("img")
  if (img && !img.complete) {
    img.addEventListener("load", () => $ScrollTrigger.refresh(), { once: true })
  }
})

onBeforeUnmount(() => {
  tween?.scrollTrigger?.kill()
  tween?.kill()
})
</script>

<template>
  <div ref="frame" class="parallax-frame" :class="{ 'h-full': fill }">
    <div ref="inner" class="parallax-inner" :class="{ 'h-full w-full': fill }">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.parallax-frame {
  overflow: hidden;
}

.parallax-inner {
  /* Oversize the image so the vertical drift never exposes the frame edges.
     GSAP keeps this scale (it animates yPercent only), and this CSS value is
     also the SSR / pre-hydration resting state so there is no scale jump. */
  scale: 1.2;
  will-change: transform;
}

@media (prefers-reduced-motion: reduce) {
  .parallax-inner {
    scale: 1;
  }
}
</style>
