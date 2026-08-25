<script setup lang="ts">
import type { Content } from '@prismicio/client'
import { computed } from 'vue'

// The soft skills, spoken over a picture instead of listed.
//
// A list of qualities is unfalsifiable — everyone claims curiosity and rigour.
// The same qualities, visible in how a constraint was handled, are evidence, and
// evidence is what the rest of this site runs on.
//
// One image, several statements: the picture runs well past the height of the
// screen and the sentences are spread down it, so each is read against a
// different part of the frame. Sides alternate on their own; the height is fixed
// here rather than in Prismic, because neither is a content decision.

const props = defineProps(
  getSliceComponentProps<Content.ApproachSlice>(['slice', 'index', 'slices', 'context'])
)

const image = computed(() => (props.slice.primary.image?.url ? props.slice.primary.image : null))

const statements = computed(() =>
  (props.slice.primary.statements ?? [])
    .map((entry) => entry?.text?.trim())
    .filter(Boolean) as string[]
)

const imageParams = {
  auto: ['format', 'compress'] as ('format' | 'compress')[],
  q: 74,
  w: 2000,
}
</script>

<template>
  <section v-if="image && statements.length" class="approach relative overflow-hidden">
    <PixelImage
      :field="image"
      :imgix-params="imageParams"
      eager
      wrapper-class="absolute inset-0 w-full h-full"
      position="absolute"
      class="w-full h-full object-cover"
    />

    <!-- Spread apart rather than evenly distributed: the last sentence should sit
         near the foot of the picture, not float in the middle of it. -->
    <div class="relative h-full flex flex-col justify-between pt-[26vh] pb-[22vh]">
      <div
        v-for="(text, i) in statements"
        :key="i"
        class="line flex px-8 lg:px-24"
        :class="i % 2 === 1 ? 'justify-start lg:justify-end' : 'justify-start'"
      >
        <!-- Difference blending rather than an accent colour: it is already how
             the header stays legible over anything, it needs no palette this site
             does not have, and no crop can defeat it — light or dark, the words
             invert. -->
        <p class="statement font-serif font-light">{{ text }}</p>
      </div>
    </div>
  </section>
</template>

<style scoped>
.approach {
  height: 250vh;
}
.statement {
  color: #fff;
  mix-blend-mode: difference;
  font-size: clamp(1.75rem, 3.4vw, 3rem);
  line-height: 1.15;
  max-width: 34ch;
}
</style>
