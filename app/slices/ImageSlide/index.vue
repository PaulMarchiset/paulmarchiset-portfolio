<script setup lang="ts">
import { asLink, type Content } from "@prismicio/client";

// The array passed to `getSliceComponentProps` is purely optional.
// Consider it as a visual hint for you when templating your slice.
const props = defineProps(
  getSliceComponentProps<Content.ProjectContentSlice>([
    "slice",
    "index",
    "slices",
    "context",
  ]),
);

// verticalVideo variation: the right-hand video, when set, takes the image's place.
const verticalVideoUrl = computed(() =>
  props.slice.variation === "verticalVideo" ? asLink(props.slice.primary.video_vertical) : null,
);
const horizontalVideoUrl = computed(() =>
  props.slice.variation === "verticalVideo" ? asLink(props.slice.primary.video_horizontal) : null,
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
    <ZoomMedia :video="asLink(props.slice.primary.video)">
      <video class="col-start-2 sticky top-32 aspect-video object-cover rounded" :src="asLink(props.slice.primary.video) ?? undefined"
        autoplay muted loop playsinline></video>
    </ZoomMedia>
  </div>
  <div class="flex flex-col lg:grid grid-cols-2 gap-4 px-4" v-if="props.slice.variation === 'verticalVideo'">
    <ZoomMedia v-if="verticalVideoUrl" :video="verticalVideoUrl">
      <video class="block w-full col-start-1 rounded" :src="verticalVideoUrl"
        autoplay muted loop playsinline></video>
    </ZoomMedia>
    <ZoomMedia v-if="horizontalVideoUrl" :video="horizontalVideoUrl">
      <video class="col-start-2 sticky top-32 aspect-video object-cover rounded" :src="horizontalVideoUrl"
        autoplay muted loop playsinline></video>
    </ZoomMedia>
    <ZoomMedia v-else :image="props.slice.primary.image_horizontal">
      <PixelImage :field="props.slice.primary.image_horizontal"
        position="sticky" wrapper-class="col-start-2 top-32 aspect-video rounded overflow-hidden" class="w-full h-full object-cover" />
    </ZoomMedia>
  </div>
</template>
