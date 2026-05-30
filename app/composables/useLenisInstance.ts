import { ref } from "vue"
import type Lenis from "lenis"

// The Lenis instance lives inside <VueLenis> in the default layout, but the
// page transition hooks that need to drive it (scroll reset, resize) live in
// app.vue, which sits *above* VueLenis in the tree and can't inject it. This
// module-scoped ref bridges the two: the layout publishes the instance, and
// anything in the app can read it.
const lenis = ref<Lenis | null>(null)

export const useLenisInstance = () => lenis
