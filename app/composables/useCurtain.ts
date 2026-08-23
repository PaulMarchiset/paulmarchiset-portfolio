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
