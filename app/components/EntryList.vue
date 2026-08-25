<script setup lang="ts">
import { ref, computed } from 'vue'
import type { ImageFieldImage } from '@prismicio/client'

// The rows of a Record slice. Education and experience used to be two slices
// around this component; they are now one slice added twice, so the only thing
// that ever differed between them — the word above the list — is content.
//
// No headings and no rules: the table form was borrowed from a reference that is
// built on them, and this site is not.

export type Entry = {
  years?: string | null
  title?: string | null
  place?: string | null
  location?: string | null
  image?: ImageFieldImage | null
}

const props = defineProps<{ entries: Entry[] }>()

// "2024 — now" has to outrank "2024", and "2022 — 2024" has to sit below both, so
// the rank is the latest year mentioned — with anything still running promoted
// past every printed year.
function rank(years?: string | null) {
  const text = (years ?? '').toLowerCase()
  const found = [...text.matchAll(/\d{4}/g)].map((match) => Number(match[0]))

  // Anything still running sits above everything finished, and the ongoing ones
  // sort among themselves by the year they *began* — so "2024 — now" comes before
  // "2023 — now". Returning one flat value for all of them left them tied, and
  // they fell back to whatever order Prismic happened to give.
  if (/\b(now|present|today|current)\b/.test(text)) {
    return 100000 + (found.length ? Math.min(...found) : 0)
  }

  // Finished entries rank on the year they ended.
  return found.length ? Math.max(...found) : 0
}

const sorted = computed(() =>
  [...props.entries]
    .filter((entry) => entry?.title?.trim())
    .sort((a, b) => rank(b.years) - rank(a.years))
)

const hovered = ref<number | null>(null)
const pointer = ref({ x: 0, y: 0 })
const frame = ref<HTMLElement | null>(null)

const preview = computed(() => {
  if (hovered.value === null) return null
  const entry = sorted.value[hovered.value]
  return entry?.image?.url ? entry.image : null
})

function onMove(event: MouseEvent) {
  const box = frame.value?.getBoundingClientRect()
  if (!box) return
  pointer.value = { x: event.clientX - box.left, y: event.clientY - box.top }
}

const previewParams = {
  auto: ['format', 'compress'] as ('format' | 'compress')[],
  q: 70,
  w: 700,
}
</script>

<template>
  <div ref="frame" class="frame relative" @mousemove="onMove" @mouseleave="hovered = null">
    <ul class="flex flex-col">
      <li
        v-for="(entry, i) in sorted"
        :key="`${entry.title}-${i}`"
        class="row grid gap-1 lg:gap-10 py-5"
        :class="{ 'is-dim': hovered !== null && hovered !== i }"
        @mouseenter="hovered = i"
      >
        <span class="font-sans font-light text-base opacity-40">{{ entry.years }}</span>
        <span class="title font-serif font-light">{{ entry.title }}</span>
        <!-- Institution and city stack rather than compete for the same line:
             with both on one row the longer titles ran into them. -->
        <span class="flex flex-col lg:items-end lg:text-right">
          <span class="font-sans font-light text-base opacity-65">{{ entry.place }}</span>
          <span v-if="entry.location" class="font-sans font-light text-sm opacity-40">
            {{ entry.location }}
          </span>
        </span>
      </li>
    </ul>

    <!-- Follows the cursor rather than sitting in a fixed panel, so it costs the
         list no room and the rows keep their full width. -->
    <div
      v-if="preview"
      class="preview hidden lg:block"
      :style="{ transform: `translate3d(${pointer.x}px, ${pointer.y}px, 0)` }"
      aria-hidden="true"
    >
      <PixelImage
        :field="preview"
        :imgix-params="previewParams"
        wrapper-class="w-full"
        class="block w-full object-cover"
      />
    </div>
  </div>
</template>

<style scoped>
.row {
  grid-template-columns: 1fr;
  transition: opacity 0.3s cubic-bezier(0.83, 0, 0.29, 0.99);
}

@media (min-width: 1024px) {
  .row {
    grid-template-columns: 9rem 1fr 16rem;
    align-items: baseline;
  }
}

.row.is-dim {
  opacity: 0.35;
}

.title {
  font-size: clamp(1.25rem, 2.2vw, 1.6rem);
  line-height: 1.15;
}

.preview {
  position: absolute;
  top: 0;
  left: 0;
  width: 18rem;
  /* Offset from the cursor so it never sits under it. */
  margin: -1.25rem 0 0 1.5rem;
  pointer-events: none;
  z-index: 5;
}

@media (prefers-reduced-motion: reduce) {
  .row {
    transition: none;
  }
}
</style>
