<script setup lang="ts">
import type { Content } from "@prismicio/client";
import { computed, onMounted, nextTick } from "vue";
import { getSliceComponentProps } from "@prismicio/vue";

const { $gsap, $ScrollTrigger } = useNuxtApp();

defineProps(getSliceComponentProps<Content.AllPhotosSlice>(["slice", "index", "slices", "context"]));

const prismic = usePrismic();

// How many photos to tease on the homepage. The editorial layout reads best
// with a small, curated set.
const TEASER_COUNT = 6;

// Photos live inside the single "photo" document, in the repeatable group of
// its Photo slice(s). We pull a teaser here rather than the whole set.
const { data: photos } = await useAsyncData("homepage-photos", async () => {
  const doc = await prismic.client.getSingle("photo");

  const all = (doc.data.slices ?? [])
    .filter((s: any) => s.slice_type === "photo")
    .flatMap((s: any) => s.primary.onephoto ?? [])
    .filter((p: any) => p.photo?.url);

  // One photo per album, in document order: shows the breadth of the work
  // without revealing everything, so visitors want to explore the full page.
  const seen = new Set<string>();
  const perAlbum: any[] = [];
  for (const p of all) {
    const album = (p.album ?? "").trim();
    if (album && !seen.has(album)) {
      seen.add(album);
      perAlbum.push(p);
    }
  }

  return ((perAlbum.length ? perAlbum : all).slice(0, TEASER_COUNT)) as any[];
});

// Split into two ordered halves: left = first half, right = second half. The
// right column is offset downward on desktop for the staggered editorial feel,
// while on mobile the columns stack back into the original reading order.
const leftPhotos = computed(() => {
  const list = photos.value ?? [];
  return list.slice(0, Math.ceil(list.length / 2));
});
const rightPhotos = computed(() => {
  const list = photos.value ?? [];
  return list.slice(Math.ceil(list.length / 2));
});

// Vary widths within a column so the gallery doesn't read as a rigid stack.
const itemWidth = (i: number) => {
  const m = i % 3;
  if (m === 1) return "w-[88%] ml-auto";
  if (m === 2) return "w-[82%] mr-auto";
  return "w-full";
};

const photoParams = {
  auto: ["format", "compress"] as ("format" | "compress")[],
  q: 72,
  w: 1200,
};

onMounted(async () => {
  await nextTick();
  const items = document.querySelectorAll<HTMLElement>(".photo-reveal");
  if (!items.length) return;

  // Vertical clip-reveal on scroll — same easing/feel as the projects grid.
  items.forEach((el, i) => {
    $gsap.fromTo(
      el,
      { clipPath: "inset(100% 0% 0% 0%)" },
      {
        clipPath: "inset(0% 0% 0% 0%)",
        duration: 0.7,
        delay: (i % 2) * 0.12,
        ease: "cubic-bezier(0.83, 0, 0.29, 0.99)",
        scrollTrigger: {
          trigger: el,
          start: "top 85%",
          once: true,
        },
      }
    );
  });

  window.addEventListener("load", () => $ScrollTrigger.refresh());
  setTimeout(() => $ScrollTrigger.refresh(), 500);
});
</script>

<template>
  <section class="py-32 text-white">
    <div class="px-4 lg:px-8 flex justify-between">
      <h2 class="font-sans text-xl w-fit font-light">Photos</h2>
      <NuxtLink
        to="/photo"
        aria-label="See all photos"
        class="text-xl w-fit font-light opacity-75 hover:opacity-100 flex items-center gap-2"
      >
        See all photos <Arrow />
      </NuxtLink>
    </div>

    <!-- Editorial asymmetric: two unequal columns, the right one offset down -->
    <div class="mt-4 flex flex-col lg:flex-row lg:items-start gap-12 lg:gap-16 px-4 lg:px-8">
      <div class="flex flex-col gap-12 lg:gap-20 lg:w-[55%]">
        <NuxtLink
          v-for="(item, i) in leftPhotos"
          :key="`l-${i}`"
          :to="item.album ? { path: '/photo', query: { album: item.album } } : '/photo'"
          :aria-label="item.album ? `See the ${item.album} album` : 'See all photos'"
          :class="itemWidth(i)"
          class="group block"
        >
          <div class="photo-reveal overflow-hidden">
            <PrismicImage
              :field="item.photo"
              :imgixParams="photoParams"
              loading="lazy"
              class="w-full h-auto object-cover transition duration-300 ease-in-out group-hover:brightness-75"
            />
          </div>
          <p v-if="item.album" class="mt-3 text-sm font-light opacity-65 group-hover:opacity-100 transition-opacity capitalize">
            {{ item.album }}
          </p>
        </NuxtLink>
      </div>

      <div class="flex flex-col gap-12 lg:gap-20 lg:w-[38%] lg:mt-32">
        <NuxtLink
          v-for="(item, i) in rightPhotos"
          :key="`r-${i}`"
          :to="item.album ? { path: '/photo', query: { album: item.album } } : '/photo'"
          :aria-label="item.album ? `See the ${item.album} album` : 'See all photos'"
          :class="itemWidth(i + 1)"
          class="group block"
        >
          <div class="photo-reveal overflow-hidden">
            <PrismicImage
              :field="item.photo"
              :imgixParams="photoParams"
              loading="lazy"
              class="w-full h-auto object-cover transition duration-300 ease-in-out group-hover:brightness-75"
            />
          </div>
          <p v-if="item.album" class="mt-3 text-sm font-light opacity-65 group-hover:opacity-100 transition-opacity capitalize">
            {{ item.album }}
          </p>
        </NuxtLink>
      </div>
    </div>
  </section>
</template>
