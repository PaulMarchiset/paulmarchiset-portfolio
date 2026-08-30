<script setup lang="ts">
import { ref, onMounted, computed, watch } from "vue";
import { useMenuStore } from "../stores/menu";
import { openHeaderAnimation, closeHeaderAnimation } from "../animations/menuAnimation";
import { useRoute } from "vue-router";

const { $ScrollTrigger } = useNuxtApp();

const route = useRoute()
// A project page ends on the next project rather than on the footer: the whole
// point of that block is that scrolling past it continues into the next piece,
// and a footer underneath would be caught by the same gesture.
const showFooter = computed(() => route.meta.footer !== false);

const theme = computed(() => {
  const t = route.meta.theme;
  return t === "dark" ? "dark" : "light";
});

const lenisRef = ref();
const lenisInstance = useLenisInstance();

// Publish the Lenis instance app-wide and connect it to ScrollTrigger. Without
// this link, ScrollTrigger listens for native scroll events that Lenis never
// emits, so scroll-driven reveals never fire (and scrollTo never updates them).
watch(
  () => lenisRef.value?.lenis,
  (lenis) => {
    if (!lenis) return;
    lenisInstance.value = lenis;
    lenis.on("scroll", $ScrollTrigger.update);
    window.addEventListener("load", () => lenis.resize());
    $ScrollTrigger.refresh();
  },
  { immediate: true }
);

let menuStore = useMenuStore();

onMounted(() => {
  menuStore = useMenuStore();
});

// Menu open/close animations (unrelated to scroll)
watch(
  () => menuStore.isOpen,
  (isOpen) => {
    if (import.meta.server) return;

    if (isOpen) {
      lenisRef.value?.lenis?.stop();
      openHeaderAnimation({
        isMobile: window.innerWidth < 768,
        yOffset: window.scrollY,
        borderRadius: 20,
        duration: 0.8,
      });
    } else {
      lenisRef.value?.lenis?.start();
      closeHeaderAnimation({
        yOffset: window.scrollY,
        duration: 0.8,
      });
    }
  }
);

onMounted(() => {
  // Scroll reset is intentionally NOT done here on the route event — that fires
  // while the old page is still playing its leave transition, so the reset is
  // visible as a jump. It now happens in app.vue's transition onBeforeEnter,
  // once the old page is gone and the new one is about to appear.

  const observer = new ResizeObserver(() => {
    lenisRef.value?.lenis?.resize();
    $ScrollTrigger.refresh();
  });

  const mainContent = document.getElementById("main-content");
  if (mainContent) {
    observer.observe(mainContent);
  }
});

</script>

<template>
  <VueLenis root ref="lenisRef" :options="{ autoRaf: true }">
    <LayoutHeader />
    <LayoutMenu />

    <div id="main" class="z-10 absolute top-0 w-full overflow-clip" style="backface-visibility: hidden">
      <div id="main-content">
        <slot />
        <LayoutFooter v-if="showFooter" :theme="theme"/>
      </div>
    </div>

    <PageCurtain />
    <!-- Mounted here, outside #main, because #main's own transform would make it
         the containing block for anything `fixed` declared inside it. -->
    <MediaZoom />
  </VueLenis>
</template>

<style scoped>
#main {
  scrollbar-gutter: stable;
  transform-origin: center top;
  transform: translateZ(0);
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.5s;
}

.fade-enter,
.fade-leave-to {
  opacity: 0;
}
</style>
