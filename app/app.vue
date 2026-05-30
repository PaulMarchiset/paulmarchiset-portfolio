<script setup lang="ts">
import { computed } from 'vue'
import { useMenuStore } from '@/stores/menu'

const menuStore = useMenuStore()
const nuxtApp = useNuxtApp()
const { $ScrollTrigger } = nuxtApp
const lenisInstance = useLenisInstance()

// Keep the transition as a plain (dynamic) name string — exactly as before.
// Passing a transition *object with JS hooks* here overrides the hooks Nuxt
// uses internally to coordinate the page <Transition> with Suspense, which
// leaves #main empty and stalls navigation.
const transitionName = computed(() => (menuStore.isOpen ? 'fade' : 'scale-slide'))

// Instead, drive side effects off Nuxt's runtime hooks, which fire *around* the
// transition without replacing its mechanics.

// Suspense for the incoming page has resolved and it's about to render — reset
// the scroll position here so it isn't seen settling after the page appears.
// This is also the reliable "new page is loaded" signal (it fires for every
// navigation, including async/Suspense pages), so close the menu here so it
// lifts to reveal the page that just arrived. We deliberately do NOT key this
// off page:transition:finish — that hook fires after the CSS enter transition
// and is unreliable with Suspense-async pages, which left the menu stuck open.
nuxtApp.hook('page:finish', () => {
  lenisInstance.value?.scrollTo(0, { immediate: true, force: true })
  if (menuStore.isOpen) menuStore.toggleMenu()
})

// The new page is fully on screen: re-measure Lenis and refresh ScrollTrigger so
// the reveal animations fire against correct coordinates.
nuxtApp.hook('page:transition:finish', () => {
  lenisInstance.value?.resize()
  $ScrollTrigger.refresh()
})
</script>

<template>
  <div>
    <NuxtLayout>
      <NuxtPage :transition="transitionName" />
    </NuxtLayout>
  </div>
</template>

<style scoped>
/* Fade transition */
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.5s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
.fade-enter-to,
.fade-leave-from {
  opacity: 1;
}

/* Scale and slide transition */
.scale-slide-enter-active,
.scale-slide-leave-active {
  transition: all 0.5s cubic-bezier(0.25, 1, 0.5, 1);
}
.scale-slide-enter-from {
  transform: translateY(30px) scale(0.95);
  opacity: 0;
}
.scale-slide-enter-to {
  transform: translateY(0) scale(1);
  opacity: 1;
}
.scale-slide-leave-from {
  transform: translateY(0) scale(1);
  opacity: 1;
}
.scale-slide-leave-to {
  transform: translateY(30px) scale(0.95);
  opacity: 0;
}
</style>