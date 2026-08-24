<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from "vue"
import { useCurtain, type CurtainTheme } from "~/composables/useCurtain"

// A plain colour panel that crosses the viewport in one direction: it rises to
// cover, the page is swapped and settled underneath, then it carries on off the
// top. It never retreats the way it came — a panel that returns to where it
// started reads as a loader; one that passes through reads as a transition.
//
// The two durations are floors, not budgets. cover() and reveal() always take
// exactly this long and any waiting happens *between* them, which is what keeps
// the rhythm identical on a fast connection and a slow one. Without a logo or
// any content to look at, that constancy is the whole signature.

const COVER_MS = 550

// A pass short enough to read as a cut rather than as a gesture. It exists only
// to hide a scroll reset, not to announce anything.
const REVEAL_MS = 650

// The site's signature curve — sharp attack, long release. Already shared by the
// menu, the header links and the original intro panel.
const EASE = "cubic-bezier(0.83, 0, 0.29, 0.99)"

const el = ref<HTMLElement | null>(null)
const theme = ref<CurtainTheme>("dark")
const active = ref(false)

const controller = useCurtain()
const lenisInstance = useLenisInstance()

// Scrolling is locked for as long as the panel is up. Two reasons, both of which
// surface as a scroll that feels broken: momentum from a wheel gesture made
// during the cover would still be unwinding when the panel lifts, dragging the
// new page down on arrival; and app.vue resets the scroll underneath, so any
// movement during that window is discarded anyway.

// A CSS transition rather than GSAP: the signature ease is a cubic-bezier, and
// GSAP only accepts those through the CustomEase plugin. The curve matters more
// here than the tooling does.
function travel(from: string, to: string, ms: number) {
  return new Promise<void>((resolve) => {
    const node = el.value
    if (!node) return resolve()

    node.style.transition = "none"
    node.style.transform = `translateY(${from})`
    // Force a reflow so the browser registers the start position before the
    // transition is armed. Without it the two writes coalesce and the panel
    // snaps straight to `to`.
    void node.offsetHeight
    node.style.transition = `transform ${ms}ms ${EASE}`
    node.style.transform = `translateY(${to})`

    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      node.removeEventListener("transitionend", finish)
      resolve()
    }
    node.addEventListener("transitionend", finish)
    // transitionend can simply not arrive — a backgrounded tab, an interrupted
    // transition. A navigation must never be left waiting on an event that isn't
    // coming.
    setTimeout(finish, ms + 120)
  })
}

type CurtainState = "idle" | "covering" | "covered" | "revealing"

// A covered viewport is a blocked user, so the panel tracks its own state rather
// than trusting callers to arrive in order. Two navigations can overlap — a click
// during the cover, a redirect — and each of these must be safe to call twice.
let state: CurtainState = "idle"
let pending: Promise<void> | null = null
let watchdog: ReturnType<typeof setTimeout> | null = null

// If the step meant to lift the panel never runs — an aborted navigation, a hook
// that throws — lift it anyway. Being briefly wrong about the page underneath is
// recoverable; a flat colour that never leaves is not.
const WATCHDOG_MS = 5000

function clearWatchdog() {
  if (watchdog) clearTimeout(watchdog)
  watchdog = null
}

async function cover(next: CurtainTheme) {
  if (pending) await pending
  if (state === "covered") {
    theme.value = next
    return
  }
  theme.value = next
  active.value = true
  state = "covering"
  lenisInstance.value?.stop()
  pending = travel("100%", "0%", COVER_MS)
  await pending
  pending = null
  state = "covered"
  // Again after the travel: closing the menu restarts Lenis from the watcher in
  // the default layout, which can land in the middle of the cover.
  lenisInstance.value?.stop()

  clearWatchdog()
  watchdog = setTimeout(() => {
    if (state === "covered") reveal()
  }, WATCHDOG_MS)
}

async function reveal() {
  if (pending) await pending
  if (state !== "covered") return
  clearWatchdog()
  state = "revealing"
  // No reset back to the bottom afterwards: travel() always writes its start
  // position with transitions off, so the next crossing begins from below on its
  // own.
  pending = travel("0%", "-100%", REVEAL_MS)
  await pending
  pending = null
  state = "idle"
  active.value = false
  lenisInstance.value?.start()
}
onMounted(() => {
  controller.value = { cover, reveal }
})

onBeforeUnmount(() => {
  clearWatchdog()
  controller.value = null
})
</script>

<template>
  <div
    ref="el"
    class="page-curtain"
    :class="[theme === 'dark' ? 'page-curtain--dark' : 'page-curtain--light', { 'is-active': active }]"
    aria-hidden="true"
  />
</template>

<style scoped>
.page-curtain {
  position: fixed;
  inset: 0;
  /* Above the header (z-50). The header is the one element that survives a
     navigation, and covering it too is the deliberate choice here: the whole
     frame goes, and comes back complete. */
  z-index: 60;
  transform: translateY(100%);
  pointer-events: none;
  will-change: transform;
}

/* Swallow clicks for as long as a navigation is in flight, so a second one can't
   be started against a page nobody can see. */
.page-curtain.is-active {
  pointer-events: auto;
}

.page-curtain--dark {
  background-color: var(--main-black);
}

.page-curtain--light {
  background-color: var(--main-white);
}

/* The transition is written inline, so overriding it needs !important — which a
   stylesheet does win over an inline declaration that has none. */
@media (prefers-reduced-motion: reduce) {
  .page-curtain {
    transition-duration: 1ms !important;
  }
}
</style>
