<script setup lang="ts">
import { nextTick } from 'vue'
import { useCurtain } from '@/composables/useCurtain'

const nuxtApp = useNuxtApp()
const { $ScrollTrigger, $gsap } = nuxtApp
const lenisInstance = useLenisInstance()
const curtain = useCurtain()

// There is no Vue page transition any more. Navigation is driven by <PageCurtain>
// instead: the global `curtain` middleware holds the route until the panel covers
// the viewport, and everything below happens underneath it.
//
// That inversion is the point. Each of these steps used to be visible — the
// scroll snapping back, the menu's leftover transforms, ScrollTrigger re-measuring
// after the page had already appeared. None of them changed; they just no longer
// happen in front of anyone.

// How long to wait on the pixelated placeholders before lifting the panel. They
// are ~1KB each, so this is nearly always instant; the cap exists only so a dead
// connection can't trap someone behind a blank colour.
const PLACEHOLDER_TIMEOUT = 500

function waitForPlaceholders() {
  // Deliberately the *placeholders*, not the images. Waiting on full images would
  // make the panel's duration depend on the network, which is exactly what a
  // panel with no logo can't afford. The real images resolve after the lift, on
  // screen, through the pixel ramp — which is the point of that ramp.
  const thumbs = Array.from(
    document.querySelectorAll<HTMLImageElement>('#main-content img.pixel-image_thumb')
  ).filter((img) => img.getBoundingClientRect().top < window.innerHeight)

  if (!thumbs.length) return Promise.resolve()

  return Promise.race([
    Promise.all(thumbs.map((img) => img.decode().catch(() => {}))),
    new Promise((resolve) => setTimeout(resolve, PLACEHOLDER_TIMEOUT)),
  ])
}

// Suspense for the incoming page has resolved and it is in the DOM — but still
// behind the panel. This is the only safe window to put the page in order.
nuxtApp.hook('page:finish', async () => {
  if (import.meta.server) return

  // The scroll goes back to the top first, before anything here yields.
  //
  // It matters for the one navigation that is not covered — scrolling from a
  // project into the next. There the reset has to land in the same frame as the
  // swap, or the browser paints the incoming page at the outgoing offset and the
  // correction reads as a snap. `force` applies it even while Lenis is stopped,
  // which is how that block holds the page across the swap.
  lenisInstance.value?.scrollTo(0, { immediate: true, force: true })

  await nextTick()

  // The menu's retraction may still be mid-flight under the panel. Kill it and
  // clear its offsets outright rather than waiting it out: its end state is the
  // natural position we want anyway, and there is nothing on screen to tell the
  // difference.
  $gsap.killTweensOf(['#main', '#main-content'])
  $gsap.set(['#main', '#main-content'], { clearProps: 'all' })

  // Again after the patch: the document has its new height now, and the first
  // reset was measured against the old one.
  lenisInstance.value?.scrollTo(0, { immediate: true, force: true })
  lenisInstance.value?.resize()
  $ScrollTrigger.refresh()

  await waitForPlaceholders()
  await curtain.value?.reveal()
})
</script>

<template>
  <div>
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </div>
</template>
