<script setup lang="ts">
import type { Content } from "@prismicio/client";

// Renders nothing on its own. The photo pages read every Album slice of the
// "photo" document through utils/albums.ts and lay the albums out themselves —
// the index shows one cover per album, /photo/[album] shows one album in full.
// This component only exists because Slice Machine needs one per slice.
defineProps(getSliceComponentProps<Content.AlbumSlice>(["slice", "index", "slices", "context"]));
</script>

<template>
  <template />
</template>
