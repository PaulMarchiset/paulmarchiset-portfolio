<script setup lang="ts">
import { computed } from 'vue'
import { usePrismic } from '@prismicio/vue'
import { useRoute } from 'vue-router'
import { albumJsonLd, albumsFromSlices, albumUrl, plateWidth } from '~/utils/albums'

// One album, read one photograph at a time.
//
// The quiet counterpart to the index: there, large type with an overlapping
// cover; here, a single column with nothing competing. Each photograph gets its
// own line, sized by orientation and set left, right or centre in turn — so the
// page keeps a rhythm without ever putting two photographs side by side, and you
// can stop on any one of them for as long as you like.

const prismic = usePrismic()
const route = useRoute()

const { data: page } = await useAsyncData('photo', () =>
  prismic.client.getSingle('photo')
)

const albums = computed(() => albumsFromSlices(page.value?.data.slices))

const index = computed(() =>
  albums.value.findIndex((entry) => entry.slug === route.params.album)
)
const album = computed(() => albums.value[index.value])

if (!album.value) {
  throw createError({ statusCode: 404, statusMessage: 'Album not found', fatal: true })
}

// Albums come in the order of their blocks in Prismic, so "next" walks the way
// the index reads, and wraps rather than dead-ending on the last one.
const nextAlbum = computed(() => albums.value[(index.value + 1) % albums.value.length])

// left, right, centre — a cycle of three rather than an alternation, so the eye
// never settles into a zig-zag.
const PLACEMENTS = ['flex-start', 'flex-end', 'center'] as const

const photoParams = {
  auto: ['format', 'compress'] as ('format' | 'compress')[],
  q: 76,
  w: 1800,
}

const canonicalUrl = computed(() => (album.value ? albumUrl(album.value) : ''))
const metaTitle = computed(() => `${album.value?.name} - Photographs - Paul Marchiset`)
const metaDescription = computed(
  () =>
    `${album.value?.photos.length} photographs from ${album.value?.name}`
    + `${album.value?.span ? `, ${album.value.span}` : ''}, by Paul Marchiset.`
)
const metaImage = computed(() => album.value?.photos[0]?.photo.url || undefined)

useSeoMeta({
  title: metaTitle,
  description: metaDescription,
  ogTitle: metaTitle,
  ogDescription: metaDescription,
  ogUrl: canonicalUrl,
  ogType: 'article',
  ogImage: metaImage,
  twitterTitle: metaTitle,
  twitterDescription: metaDescription,
  twitterImage: metaImage,
  twitterCard: 'summary_large_image',
})

useHead({
  link: [{ rel: 'canonical', href: canonicalUrl }],
  script: [
    {
      type: 'application/ld+json',
      innerHTML: computed(() =>
        album.value ? JSON.stringify(albumJsonLd(album.value, metaDescription.value)) : ''
      ),
    },
  ],
})

definePageMeta({
  theme: 'light',
})
</script>

<template>
  <section v-if="album" class="bg-(--main-white) text-black pb-40">
    <header class="px-4 lg:px-8 pt-40 pb-24 flex flex-col gap-6">
      <h1 class="album-title font-serif font-light capitalize">
        {{ album.name }}
      </h1>

      <p class="font-sans font-light text-sm opacity-65">
        {{ album.span }}
      </p>
    </header>

    <div class="plates flex flex-col px-4 lg:px-8">
      <figure
        v-for="(item, i) in album.photos"
        :key="`${album.slug}-${i}`"
        class="plate"
        :style="{
          width: plateWidth(item.ratio),
          alignSelf: PLACEMENTS[i % PLACEMENTS.length],
        }"
      >
        <!-- An album is a series, so the viewer opens on one photograph and walks
             the rest of them: same group, document order. -->
        <ZoomMedia
          :image="item.photo"
          :ratio="item.ratio"
          :caption="[item.name, item.date].filter(Boolean).join(', ')"
          group="album"
        >
          <PixelImage
            :field="item.photo"
            :imgix-params="photoParams"
            :ratio="item.ratio"
            :eager="i === 0"
            wrapper-class="w-full"
            class="w-full h-full object-cover"
          />
        </ZoomMedia>
        <figcaption
          v-if="item.name || item.date"
          class="pt-3 font-sans font-light text-sm opacity-65 capitalize"
        >
          {{ item.name }}<template v-if="item.name && item.date">, </template>{{ item.date }}
        </figcaption>
      </figure>
    </div>

    <!-- The bordered pill belongs to outbound links (a project’s "view more").
         Internal navigation on this site reads as text followed by an arrow —
         the same figure as "See all projects" on the homepage. -->
    <NuxtLink
      v-if="nextAlbum && nextAlbum.slug !== album.slug"
      :to="`/photo/${nextAlbum.slug}`"
      :aria-label="`Open the ${nextAlbum.name} album`"
      class="next-album group mt-56 px-4 lg:px-8 flex flex-col md:flex-row gap-8 md:gap-6 justify-between md:items-end"
    >
      <h2 class="next-name font-serif font-light capitalize">
        {{ nextAlbum.name }}
      </h2>
      <span class="next-cta flex items-center gap-3 font-sans font-light text-xl shrink-0 opacity-75 md:pb-4">
        Next album <Arrow />
      </span>
    </NuxtLink>
  </section>
</template>

<style scoped>
.album-title,
.next-name {
  font-size: clamp(2.75rem, 9vw, 8rem);
  line-height: 0.9;
}

.plates {
  gap: 10vw;
}

.next-name {
  display: block;
  transition: transform 0.4s cubic-bezier(0.83, 0, 0.29, 0.99);
}

.group:hover .next-name {
  transform: translateX(12px);
}

.next-cta {
  transition: opacity 0.3s cubic-bezier(0.83, 0, 0.29, 0.99);
}

.group:hover .next-cta {
  opacity: 1;
}

@media (max-width: 1023px) {
  /* Graded widths and off-centre placement are a wide-screen idea; on a phone
     they would only make the photographs small. */
  .plate {
    width: 100% !important;
    align-self: stretch !important;
  }

  .plates {
    gap: 4rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .next-name {
    transition: none;
  }
}
</style>
