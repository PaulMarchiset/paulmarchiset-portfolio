<script setup lang="ts">
import type { Content } from "@prismicio/client";

// The array passed to `getSliceComponentProps` is purely optional.
// Consider it as a visual hint for you when templating your slice.
const props = defineProps(
  getSliceComponentProps<Content.WorksSlice>([
    "slice",
    "index",
    "slices",
    "context",
  ]),
);

</script>

<template>
  <div class="flex flex-col lg:grid grid-cols-2 gap-4 px-4" v-if="props.slice.variation === 'default'">
    <ZoomMedia :image="props.slice.primary.image_vertical">
      <PixelImage :field="props.slice.primary.image_vertical" wrapper-class="w-full col-start-1 rounded overflow-hidden" class="block w-full" />
    </ZoomMedia>
    <ZoomMedia :image="props.slice.primary.image_horizontal">
      <PixelImage :field="props.slice.primary.image_horizontal"
        position="sticky" wrapper-class="col-start-2 top-32 aspect-video rounded overflow-hidden" class="w-full h-full object-cover" />
    </ZoomMedia>
  </div>
  <div class="flex flex-col lg:grid grid-cols-2 gap-4 px-4" v-if="props.slice.variation === 'videoSlide'">
    <ZoomMedia :image="props.slice.primary.image_vertical">
      <PixelImage :field="props.slice.primary.image_vertical" wrapper-class="w-full col-start-1 rounded overflow-hidden" class="block w-full" />
    </ZoomMedia>
    <ZoomMedia :video="props.slice.primary.video?.url">
      <video class="col-start-2 sticky top-32 aspect-video object-cover rounded" :src="props.slice.primary.video.url"
        autoplay muted loop playsinline></video>
    </ZoomMedia>
  </div>
</template>
