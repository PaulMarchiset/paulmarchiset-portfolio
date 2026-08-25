<script setup lang="ts">
import type { Content } from '@prismicio/client'
import type { Entry } from '~/components/EntryList.vue'

// Experience and education were two slices rendering the same list under a
// different hard-coded word. The word is now content, so the slice is added once
// per list instead of being copied once per kind — and a third kind (awards,
// residencies) costs nothing.
//
// The title is what keeps two of these in a row from reading as one list twice,
// so it is worth filling in even though nothing forces it.

const props = defineProps(
  getSliceComponentProps<Content.RecordSlice>(['slice', 'index', 'slices', 'context'])
)

const title = computed(() => props.slice.primary.title?.trim())
const entries = computed(() => (props.slice.primary.entries ?? []) as Entry[])
</script>

<template>
  <section v-if="entries.length" class="py-16 lg:py-20 text-black">
    <div class="px-8 lg:px-24 flex flex-col gap-8">
      <h2 v-if="title" class="section-name font-sans">{{ title }}</h2>
      <EntryList :entries="entries" />
    </div>
  </section>
</template>
