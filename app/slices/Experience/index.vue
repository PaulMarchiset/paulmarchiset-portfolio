<script setup lang="ts">
import type { Content } from '@prismicio/client'
import type { Entry } from '~/components/EntryList.vue'

// Named above the list, in the same sans the rest of the site uses for a section
// title. Without a name this block and the other one read as the same list twice.

const props = defineProps(
  getSliceComponentProps<Content.ExperienceSlice>(['slice', 'index', 'slices', 'context'])
)

const entries = computed(() => (props.slice.primary.entries ?? []) as Entry[])
</script>

<template>
  <section v-if="entries.length" class="py-16 lg:py-20 text-black">
    <div class="px-8 lg:px-24 flex flex-col gap-8">
      <h2 class="section-name font-sans">Experience</h2>
      <EntryList :entries="entries" />
    </div>
  </section>
</template>

