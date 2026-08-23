<script setup lang="ts">
import type { Content } from "@prismicio/client";

const props = defineProps(
  getSliceComponentProps<Content.WorksSlice>([
    "slice",
    "index",
    "slices",
    "context",
  ]),
);

const desktopImageParams = {
  auto: ["format", "compress"] as ("format" | "compress")[],
  fit: "crop" as const,
  q: 72,
  w: 1600,
};

const mobileImageParams = {
  auto: ["format", "compress"] as ("format" | "compress")[],
  fit: "crop" as const,
  q: 70,
  w: 960,
};

import { onMounted } from 'vue';
import gsap from 'gsap';

onMounted(() => {
  const animateText = (selector: string, delay: number) => {
    const textWrapper = document.querySelector(selector);
    if (textWrapper) {
      textWrapper.innerHTML = textWrapper.textContent!.replace(/\S/g, "<span class='letter'>$&</span>");

      gsap.fromTo(
        `${selector} .letter`,
        { y: 100, opacity: 0 },
        { y: 0, opacity: 1, duration: 1.4, ease: "expo.out", delay: delay / 1000 }
      );
    }
  };

  animateText(".design-text", 400);
  animateText(".web-text", 500);
  animateText(".video-text", 600);
  animateText(".photo-text", 700);
});

const currentImage = ref<any>(null);

</script>

<template>
  <nav
    class="hidden mr-8 row-start-3 row-span-5 col-span-3 col-end-8 lg:flex flex-col uppercase justify-evenly font-title items-end text-5xl z-10 text-whitezero text-white leading-[88%]">
    
    <NuxtLink  
      v-for="(item, index) in slice.primary.works" 
      :aria-label="`Go to ${item.name}`"
      :key="`${item.name ?? 'work'}-${index}`"
      :to="item.name ? `/${item.name.toLowerCase()}` : '/'"
      :id="item.name"
      :class="item.name ? `${item.name.toLowerCase()}-text` : ''"
      @mouseover="currentImage = item.image"
      @mouseleave="currentImage = null"
      class="opacity-50 hover:opacity-100 transition-opacity duration-250 ease-in-out"
    >
      {{ item.name }}
    </NuxtLink>
  </nav>

  <div class="col-start-2 col-end-8 row-start-2 row-end-9 bg-cover bg-center">
    <PixelImage
      :field="currentImage"
      :imgixParams="desktopImageParams"
      wrapper-class="h-full w-full"
      class="h-full w-full object-cover"
    />
  </div>
  <nav class="flex flex-col px-(--spacing-project-mobile) gap-8 lg:hidden">
    <NuxtLink
      v-for="(item, index) in slice.primary.works"
      :key="`${item.name ?? 'work-mobile'}-${index}`"
      :to="item.name ? `/${item.name.toLowerCase()}` : '/'"
      :aria-label="`Go to ${item.name}`"
      class="grid grid-cols-1 font-mono font-regular text-xl uppercase text-white">

      <p
        class="z-10 lg:row-start-5 col-start-1 col-span-4 row-start-1 lg:col-span-2 font-bold lg:font-normal h-full w-fit flex items-center justify-center pl-8">
        {{
          item.name }}</p>
      <div
        class="project-image relative col-start-1 col-span-5 row-start-1 lg:row-start-2 lg:row-span-7 lg:col-start-3 lg:col-span-4 bg-amber-200 object-cover aspect-[3/2] lg:aspect-auto">
        <PixelImage
          :field="item.image"
          :imgixParams="mobileImageParams"
          wrapper-class="h-full w-full"
          class="h-full w-full object-cover"
        />
        </div>
    </NuxtLink>
  </nav>
</template>

<style scoped>
.project-image::before {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: var(--linear-black-90);
}
</style>
