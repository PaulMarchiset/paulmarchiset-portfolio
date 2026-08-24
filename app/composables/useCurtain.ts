import { ref } from "vue"

export type CurtainTheme = "light" | "dark"

export type CurtainController = {
  /** Raises the panel over the viewport. Resolves once it fully covers. */
  cover: (theme: CurtainTheme) => Promise<void>
  /** Continues the panel's travel off the top. Resolves once it has gone. */
  reveal: () => Promise<void>
}

// <PageCurtain> is rendered by the default layout, but the two things that drive
// it — the global navigation middleware and app.vue's runtime hooks — both sit
// outside that tree and can't inject it. Same module-scoped bridge as
// useLenisInstance.
const controller = ref<CurtainController | null>(null)

export const useCurtain = () => controller

// Set immediately before a navigation that must not be covered.
//
// Scrolling from one project into the next is one continuous movement: the next
// project's opening is already on screen when the route changes, and the scroll
// reset that follows lands on the same view. Dropping a panel over that would be
// covering something that does not need covering.
//
// Consumed whether or not it was set, so a skipped navigation can never disable
// the panel for the next one.
const skipOnce = ref(false)

export const useCurtainSkip = () => skipOnce
