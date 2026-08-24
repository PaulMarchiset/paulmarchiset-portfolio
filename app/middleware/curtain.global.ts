import { useCurtain, useCurtainSkip } from "~/composables/useCurtain"
import { useMenuStore } from "~/stores/menu"

// Holds the navigation until the panel has covered the viewport. Nuxt waits on
// the promise a middleware returns, so the outgoing page stays on screen —
// untouched — until there is something in front of it. Everything after this
// point (data fetching, the scroll reset, the re-measure) happens unseen.
export default defineNuxtRouteMiddleware(async (to, from) => {
  if (import.meta.server) return
  // On the very first render there is nothing to cover, and `from` mirrors `to`.
  if (to.fullPath === from.fullPath) return

  const skip = useCurtainSkip()
  if (skip.value) {
    skip.value = false
    return
  }

  const curtain = useCurtain()
  if (!curtain.value) return

  const menuStore = useMenuStore()
  // Closing the menu here, rather than once the new page has arrived, lets its
  // 0.8s retraction play entirely underneath the panel. Menu-initiated
  // navigations then keep exactly the rhythm of any other one, and the scroll
  // compensation the menu applies to #main is never on screen while we undo it.
  if (menuStore.isOpen) menuStore.isOpen = false

  await curtain.value.cover(to.meta.theme === "dark" ? "dark" : "light")
})
