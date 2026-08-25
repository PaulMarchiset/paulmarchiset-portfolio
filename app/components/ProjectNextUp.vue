<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useCurtainSkip } from '~/composables/useCurtain'

// The end of a project is the next project.
//
// This block reproduces the opening of the next project exactly as its own page
// renders it. When its top reaches the top of the viewport the two coincide: the
// screen shows the next project from its beginning, which is precisely what that
// page shows at scroll 0. Navigating there and resetting the scroll then moves
// nothing.
//
// Nothing is held back and no gesture is asked for. Scrolling fills the bar,
// the bar reaches the end, the page changes — the way locomotive.ca does it.
// Lenis is frozen for the length of the swap only: without that its momentum
// keeps running into a page whose scroll has just been reset, which is what the
// jumps were.

const props = defineProps<{
  project: {
    uid?: string | null
    data?: Record<string, unknown>
  } | null
}>()

const name = computed(() => (props.project?.data?.name as string) ?? '')
const date = computed(() => (props.project?.data?.date as string) ?? '')
const categories = computed(() => {
  const list = props.project?.data?.categories as { category?: string }[] | undefined
  return (list ?? []).map((entry) => entry?.category).filter(Boolean) as string[]
})
const image = computed(() => props.project?.data?.image_main ?? null)
const to = computed(() => (props.project?.uid ? `/project/${props.project.uid}` : null))

const heroParams = {
  auto: ['format', 'compress'] as ('format' | 'compress')[],
  q: 60,
  w: 900,
}

// Extra scroll ahead of the seam. The block travelling from the bottom of the
// screen to the top is one viewport height on its own, which fills the bar
// faster than it reads; starting the count this much earlier stretches it
// without touching where it ends.
//
// Only the beginning can move. The end has to stay at "top top" — that is the
// one position where the block and the destination show the same thing, and
// the whole seam depends on it.
const LEAD_IN = 800

const { $ScrollTrigger } = useNuxtApp()
const lenis = useLenisInstance()
const skipCurtain = useCurtainSkip()

const root = ref<HTMLElement | null>(null)
const progress = ref(0)

let trigger: ScrollTrigger | null = null
let fired = false
// The trigger is built on mount, and on arrival the scroll has not been reset
// yet — so it reads as complete straight away and would fire on the spot,
// hopping through projects nobody saw. It only arms once seen well short of the
// seam, which takes actually scrolling to it.
let armed = false

async function go() {
  if (fired || !to.value) return
  fired = true

  // Freeze Lenis across the swap and clear whatever it was still heading for.
  // Left running, it carries on animating towards a target set before the seam,
  // and the reset to zero that follows snaps back over it.
  lenis.value?.stop()
  lenis.value?.reset()

  // The next project's opening already fills the screen and the reset lands on
  // the same view, so there is nothing here for a panel to cover.
  skipCurtain.value = true
  await navigateTo(to.value)

  // Once the swap and its reset have both happened.
  requestAnimationFrame(() => lenis.value?.start())
}

onMounted(() => {
  if (!root.value || !to.value) return

  // Without motion the block stays an ordinary link — nothing should carry
  // somebody off a page on its own.
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

  trigger = $ScrollTrigger.create({
    trigger: root.value,
    start: `top bottom+=${LEAD_IN}`,
    end: 'top top',
    scrub: true,
    invalidateOnRefresh: true,
    onUpdate: (self) => {
      progress.value = self.progress
      if (self.progress < 0.6) armed = true
      if (armed && self.progress >= 0.995) go()
    },
  })
})

onBeforeUnmount(() => {
  trigger?.kill()
  trigger = null
})
</script>

<template>
  <!-- The ref sits on a wrapper rather than on NuxtLink, whose template ref would
       hand back the component instance instead of an element for ScrollTrigger. -->
  <div v-if="to" ref="root" class="next-up">
    <!-- A link as well as a scroll target: clicking is the deliberate route, and
         it keeps the curtain, prefetches the destination, and works without JS. -->
    <NuxtLink :to="to" :aria-label="`Go to ${name}`" class="block">
      <!-- Sticky so it stays under the header for the whole descent, but zero
           height so it takes no room in the flow. Any height here would push the
           masthead down and the two pages would no longer line up at the seam. -->
      <div class="next-bar">
        <div class="next-bar_inner px-8 lg:px-24 py-4 flex items-center gap-8">
          <span class="font-sans font-light text-lg shrink-0">
            Next project — {{ name }}
          </span>
          <span class="ml-auto font-sans font-light text-lg shrink-0">Scroll down ↓</span>
          <div class="progress-track" aria-hidden="true">
            <div class="progress-fill" :style="{ transform: `scaleX(${progress})` }" />
          </div>
        </div>
      </div>

      <!-- Identical to what the destination renders, down to the pt-[60vh], so
           the swap moves nothing on screen. -->
      <header class="flex flex-col pt-[60vh] gap-12">
        <div class="flex flex-col px-8 lg:px-24">
          <h2
            class="font-title uppercase text-balance font-stretch-condensed font-semibold text-7xl lg:text-9xl leading-(--leading-title)"
          >
            {{ name }}
          </h2>
          <div class="flex gap-24">
            <p class="text-lg font-sans font-light">©{{ date }}</p>
            <ul class="flex flex-col">
              <li v-for="category in categories" :key="category" class="text-lg font-sans font-light">
                {{ category }}
              </li>
            </ul>
          </div>
        </div>

        <!-- No ParallaxImage and a smaller request than the real page uses: only
             the top edge of this image is on screen at the moment of the swap,
             and it is replaced immediately after. A scrubbed trigger and a
             full-size download for that is not worth its cost. -->
        <PixelImage
          v-if="image"
          :field="image"
          :imgix-params="heroParams"
          wrapper-class="w-full"
          class="block w-full object-cover object-center"
        />
      </header>
    </NuxtLink>
  </div>
</template>

<style scoped>
.next-up {
  position: relative;
  /* The seam is this block's top meeting the top of the screen, which needs a
     viewport's worth of block underneath it. A project with no main image would
     otherwise fall short and the seam would never be reached. */
  min-height: 110vh;
}

.next-bar {
  position: sticky;
  top: 0;
  /* Sticks, but occupies nothing: the row below overflows out of it. */
  height: 0;
  z-index: 2;
}

.next-bar_inner {
  border-top: 1px solid currentColor;
  background-color: var(--main-white);
}

.progress-track {
  flex: 1;
  height: 2px;
  background-color: currentColor;
  opacity: 0.18;
}

.progress-fill {
  width: 100%;
  height: 100%;
  background-color: currentColor;
  transform-origin: left center;
  /* No transition: the value comes straight from a scrub, and smoothing it would
     put the bar behind the gesture driving it. */
  will-change: transform;
}

@media (max-width: 767px) {
  .next-bar_inner {
    gap: 1rem;
  }

  .next-bar_inner span:first-child {
    display: none;
  }
}
</style>
