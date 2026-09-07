<script setup lang="ts">
import type { Content } from '@prismicio/client'
import { isFilled } from '@prismicio/client'
import { computed, ref } from 'vue'
import type { Releases } from '~~/server/api/releases.get'

// The life of a thing that shipped.
//
// A project page tells its story once, in the About slice, and that story is
// written the day the page is made. A tool does not stop there: it gets a new
// version next month, and the month after. This slice shows that part, the part
// prose cannot keep true — the current version and the date it landed, then the
// releases before it, read live from GitHub through a cached server route.
//
// The list is set like the experience rows on the about page, because it is
// the same kind of thing: dated entries, most recent first, no headings and no
// rules. The version sits where the year does, the release's own title where
// the job title does, and the date at the far edge. Hovering one row lets the
// others fall back, as they do there.
//
// Without a repository, or for a repository with nothing released yet, the
// slice is just the status line and the links, so a tool still in development
// can carry it from day one and grow the list underneath as it ships.

const props = defineProps(
  getSliceComponentProps<Content.SpecsSlice>(['slice', 'index', 'slices', 'context'])
)

const clean = (value?: string | null) => (value ?? '').trim()

const repo = computed(() => clean(props.slice.primary.repository).replace(/^https?:\/\/github\.com\//i, ''))
const status = computed(() => clean(props.slice.primary.status))

const links = computed(() =>
  (props.slice.primary.links ?? [])
    .map((item) => item?.link)
    .filter((link) => isFilled.link(link))
    .map((link) => ({
      field: link,
      text: clean('text' in link ? link.text : '') || ('url' in link ? link.url : ''),
    }))
)

// Rendered on the server so the list is in the HTML; a GitHub hiccup leaves
// the status and links standing rather than the whole slice.
const { data } = await useFetch<Releases>('/api/releases', {
  key: `releases:${repo.value}`,
  query: { repo: repo.value },
  immediate: Boolean(repo.value),
  default: () => null,
})

const SHOWN = 6

const releases = computed(() => data.value?.releases ?? [])
const latest = computed(() => releases.value[0] ?? null)
const shown = computed(() => releases.value.slice(0, SHOWN))
const total = computed(() => data.value?.total ?? 0)
const allUrl = computed(() => (data.value?.url ? `${data.value.url}/releases` : ''))

const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(iso))

// One line where the project header puts its date: the current version and
// when it landed. Before a first release, the status and the last push stand
// in for them — "In development · last update 28 Aug 2026" is still a pulse.
const headline = computed(() => {
  if (latest.value) {
    const parts = [latest.value.tag, `released ${formatDate(latest.value.date)}`]
    if (status.value && status.value !== 'Released') parts.push(status.value)
    return parts
  }
  const parts = [status.value]
  if (data.value?.updatedAt) parts.push(`last update ${formatDate(data.value.updatedAt)}`)
  return parts.filter(Boolean)
})

const hovered = ref<number | null>(null)

const hasContent = computed(
  () => headline.value.length > 0 || links.value.length > 0 || shown.value.length > 0
)
</script>

<template>
  <section v-if="hasContent" class="px-8 lg:px-24 text-black">
    <div class="flex flex-col gap-12">
      <div class="flex flex-col gap-6">
        <p v-if="headline.length" class="text-lg font-sans font-light">
          <template v-for="(part, i) in headline" :key="part">
            {{ part }}<span v-if="i < headline.length - 1" class="sep"> · </span>
          </template>
        </p>

        <ul v-if="links.length" class="flex flex-col gap-2">
          <li v-for="(link, i) in links" :key="i">
            <PrismicLink
              :field="link.field"
              class="text-lg w-fit font-light flex items-center gap-2 opacity-75 hover:opacity-100 transition-opacity duration-300"
            >
              {{ link.text }} <Arrow />
            </PrismicLink>
          </li>
        </ul>
      </div>

      <div v-if="shown.length" class="flex flex-col gap-6">
        <ul class="flex flex-col" @mouseleave="hovered = null">
          <li
            v-for="(release, i) in shown"
            :key="release.tag"
            class="row"
            :class="{ 'is-dim': hovered !== null && hovered !== i }"
            @mouseenter="hovered = i"
          >
            <a
              :href="release.url"
              target="_blank"
              rel="noopener"
              :aria-label="`${release.tag} — ${release.title}, released ${formatDate(release.date)}`"
              class="grid gap-1 lg:gap-10 py-5"
            >
              <span class="font-sans font-light text-base opacity-40">
                {{ release.tag }}<template v-if="release.prerelease"> · pre-release</template>
              </span>
              <span class="title font-serif font-light">{{ release.title }}</span>
              <span class="font-sans font-light text-base opacity-65 lg:text-right">
                {{ formatDate(release.date) }}
              </span>
            </a>
          </li>
        </ul>

        <a
          v-if="allUrl && total > shown.length"
          :href="allUrl"
          target="_blank"
          rel="noopener"
          class="text-lg w-fit font-light flex items-center gap-2 opacity-75 hover:opacity-100 transition-opacity duration-300"
        >
          All {{ total }} releases <Arrow />
        </a>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* The same row as the experience list: one column on a phone, three from lg,
   with the columns sized for a tag, a sentence and a date. */
.row a {
  grid-template-columns: 1fr;
}

@media (min-width: 1024px) {
  .row a {
    grid-template-columns: 9rem 1fr 10rem;
    align-items: baseline;
  }
}

.row {
  transition: opacity 0.3s cubic-bezier(0.83, 0, 0.29, 0.99);
}

.row.is-dim {
  opacity: 0.35;
}

.title {
  font-size: clamp(1.25rem, 2.2vw, 1.6rem);
  line-height: 1.15;
}

.sep {
  opacity: 0.5;
}

@media (prefers-reduced-motion: reduce) {
  .row {
    transition: none;
  }
}
</style>
