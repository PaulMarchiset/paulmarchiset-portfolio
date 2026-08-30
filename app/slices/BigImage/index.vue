<script setup lang="ts">
import type { Content } from "@prismicio/client";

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
</script>

<template>
    <ZoomMedia :image="props.slice.primary.image">
      <ExpandImage class="w-full">
        <PixelImage :field="props.slice.primary.image" wrapper-class="w-full" class="block w-full" />
      </ExpandImage>
    </ZoomMedia>
</template>
