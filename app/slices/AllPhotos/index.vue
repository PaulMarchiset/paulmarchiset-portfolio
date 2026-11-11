<script setup lang="ts">
import type { Content } from "@prismicio/client";
import { isFilled } from "@prismicio/client";
import { computed } from "vue";
import { getSliceComponentProps } from "@prismicio/vue";

const props = defineProps(getSliceComponentProps<Content.AllPhotosSlice>(["slice", "index", "slices", "context"]));

const prismic = usePrismic();

// One large image that opens the gallery. A handful of small photos only read as
// decoration; a single full-width frame under the "Photos" heading says plainly
// that there is a whole section of photographs behind it.

// The fallback cover: the first photo of the first Album block, as it reads in
// Prismic.
const { data: firstPhoto } = await useAsyncData("homepage-photos", async () => {
  const doc = await prismic.client.getSingle("photo");

  for (const slice of doc.data.slices ?? []) {
    if (slice.slice_type !== "album") continue;
    const found = slice.primary.photos.find((item) => isFilled.image(item.photo));
    if (found) return found.photo;
  }
  return null;
});

// The cover picked in the slice wins; otherwise the gallery's first photo.
const cover = computed(() =>
  isFilled.image(props.slice.primary.image) ? props.slice.primary.image : firstPhoto.value,
);

const coverParams = {
  auto: ["format", "compress"] as ("format" | "compress")[],
  fit: "crop" as const,
  q: 72,
  w: 2400,
};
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

    <NuxtLink v-if="cover" to="/photo" aria-label="See all photos" class="block mt-4 px-4 lg:px-8">
      <!-- Same hover as the project cards above it: a shade from the bottom and a
           title that slides up, so the whole homepage speaks one language. -->
      <div class="relative w-full overflow-hidden group">
        <PixelImage
          :field="cover"
          :imgixParams="coverParams"
          wrapper-class="aspect-4/5 md:aspect-16/9 lg:aspect-21/9 w-full"
          class="w-full h-full object-cover"
        />

        <div class="photo-hover-shade pointer-events-none absolute inset-x-0 bottom-0 h-1/2 z-10 bg-linear-to-t from-black/70 to-transparent"></div>

        <div class="photo-hover-text pointer-events-none absolute inset-x-5 bottom-5 lg:inset-x-8 lg:bottom-8 z-20 text-white">
          <h3 class="font-sans font-medium text-3xl lg:text-5xl leading-none tracking-tight">Explore the gallery</h3>
        </div>
      </div>
    </NuxtLink>
  </section>
</template>

<style scoped>
/* Copied from the project cards in AllProjects; keep the two in step. */
.photo-hover-shade {
  opacity: 0;
  transition: opacity 0.4s ease;
}

.photo-hover-text {
  text-shadow: 0 1px 12px rgb(0 0 0 / 0.35);
  opacity: 0;
  transform: translateY(20px);
  transition:
    opacity 0.5s cubic-bezier(0.83, 0, 0.29, 0.99),
    transform 0.5s cubic-bezier(0.83, 0, 0.29, 0.99);
}

.group:hover .photo-hover-shade,
.group:hover .photo-hover-text {
  opacity: 1;
}

.group:hover .photo-hover-text {
  transform: translateY(0);
}
</style>
