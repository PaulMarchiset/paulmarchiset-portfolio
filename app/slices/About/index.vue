<script setup lang="ts">
import type { Content } from "@prismicio/client";

const props = defineProps(
  getSliceComponentProps<Content.AboutSlice>([
    "slice",
    "index",
    "slices",
    "context",
  ]),
);

const about = props.slice.primary.about || "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.";

// Second block: Paul in the first person. Kept separate from the (third-person)
// description above so the shift in voice is clear — and only rendered when set.
const testimonial = props.slice.primary.testimonial;
</script>

<template>
  <div class="px-8 lg:ml-24 lg:px-0 lg:w-3xl flex flex-col gap-16">
    <div>
      <span class="text-[10px] tracking-[0.4em] uppercase opacity-40 block mb-4">#ABOUT</span>
      <p class="font-medium text-xl lg:text-2xl" style="white-space: pre-wrap;">{{ about }}</p>
    </div>

    <blockquote v-if="testimonial">
      <span class="text-[10px] tracking-[0.4em] uppercase opacity-40 block mb-4">#IN MY WORDS</span>
      <p class="font-medium text-xl lg:text-2xl" style="white-space: pre-wrap;">{{ testimonial }}</p>
    </blockquote>
  </div>
</template>
