<script setup lang="ts">
import { asLink, type Content } from "@prismicio/client";

// The array passed to `getSliceComponentProps` is purely optional.
// Consider it as a visual hint for you when templating your slice.
const props = defineProps(
  getSliceComponentProps<Content.BigImageSlice>([
    "slice",
    "index",
    "slices",
    "context",
  ]),
);

const videoUrl = computed(() =>
  props.slice.variation === "video" ? asLink(props.slice.primary.video) : null,
);
</script>

<template>
    <ZoomMedia v-if="props.slice.variation === 'default'" :image="props.slice.primary.image">
      <ExpandImage class="w-full">
        <PixelImage :field="props.slice.primary.image" wrapper-class="w-full" class="block w-full" />
      </ExpandImage>
    </ZoomMedia>
    <ZoomMedia v-else-if="videoUrl" :video="videoUrl">
      <ExpandImage class="w-full">
        <video class="block w-full" :src="videoUrl" autoplay muted loop playsinline></video>
      </ExpandImage>
    </ZoomMedia>
</template>
