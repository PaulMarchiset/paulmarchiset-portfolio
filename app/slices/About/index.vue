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
  <!-- The bio is the only block on this page made of nothing but text, and it is
       wedged between two full-bleed images. The padding is what stops it reading
       as a caption to the one above it — it needs room on both sides to be its
       own beat, well past the page's standard gap between slices. -->
  <div class="px-8 lg:px-24 py-24 lg:py-40">
    <div class="flex flex-col gap-12 lg:max-w-3xl">
      <!-- The bio opens the section, so it carries no title of its own: there is
           nothing here it could be confused with. -->
      <p class="font-medium text-xl lg:text-2xl text-pretty" style="white-space: pre-wrap;">{{ about }}</p>

      <blockquote v-if="testimonial" class="flex flex-col gap-4">
        <!-- <h2 class="section-name font-sans">In my words</h2> -->
        <p class="font-medium text-xl lg:text-2xl text-pretty" style="white-space: pre-wrap;">{{ testimonial }}</p>
      </blockquote>
    </div>

  </div>
</template>

