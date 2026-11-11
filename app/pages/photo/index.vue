<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import { usePrismic } from '@prismicio/vue'
import { useRoute } from 'vue-router'
import { components } from '~/slices'
import { albumsFromSlices, slugifyAlbum, coverWidth, pickCover, photoIndexJsonLd } from '~/utils/albums'

// The photographs index.
//
// Seven albums, one photograph each, drawn at random on every request. The album
// name is set very large and the photograph overlaps it — type and image
// interlock rather than sitting in a grid, and the horizontal placement shifts
// from one album to the next so the page has a rhythm without a column system.
//
// Width is decided by orientation, never height. That is the correction to the
// version this replaces: sizing every photograph to a common height handed the
// page to whichever frame happened to be widest.

const prismic = usePrismic()
const route = useRoute()

const { data: page } = await useAsyncData('photo', () =>
  prismic.client.getSingle('photo')
)

const heroSlice = computed(() =>
  page.value?.data.slices?.find((s: { slice_type: string }) => s.slice_type === 'hero')
)

// One seed per request, carried in the payload so the server and the browser draw
// the same photographs. Picking on the client instead would swap every cover a
// moment after the page appeared.
const seed = useState('photo-cover-seed', () => Math.random())

const albums = computed(() =>
  albumsFromSlices(page.value?.data.slices)
)

const entries = computed(() =>
  albums.value.map((album, index) => ({
    album,
    cover: pickCover(album.photos, seed.value, index),
  }))
)

// Legacy links used a query parameter (/photo?album=Summer thoughts). Send them
// to the real route, during SSR, so there is no flash and no curtain for what is
// only a URL correction.
const legacyAlbum = typeof route.query.album === 'string' ? route.query.album.trim() : ''
if (legacyAlbum) {
  const match = albums.value.find((album) => album.slug === slugifyAlbum(legacyAlbum))
  if (match) await navigateTo(`/photo/${match.slug}`, { redirectCode: 301 })
}

// Deliberate, repeating-but-not-regular placements. Seven albums, seven offsets,
// so no two neighbours sit in the same place and the page never settles into a
// column.
const OFFSETS = ['6%', '46%', '18%', '55%', '10%', '42%', '22%']

const coverParams = {
  auto: ['format', 'compress'] as ('format' | 'compress')[],
  q: 74,
  w: 1400,
}

// --- scroll drift ------------------------------------------------------------
// Each cover travels a little against the page as it crosses the viewport: the
// whole element moves, the framing inside it never changes. It is only a
// transform, so nothing reflows and no ScrollTrigger re-measure is needed.
//
// GSAP owns the transform on .album-cover outright — nothing else may set one,
// or the two writes overwrite each other.

// How far a cover lags the page, in pixels at each end of its travel.
const DRIFT = 60

const { $gsap } = useNuxtApp()
const root = ref<HTMLElement | null>(null)
let tweens: gsap.core.Tween[] = []

onMounted(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

  for (const cover of root.value?.querySelectorAll<HTMLElement>('.album-cover') ?? []) {
    tweens.push(
      $gsap.fromTo(
        cover,
        { y: DRIFT },
        {
          y: -DRIFT,
          ease: 'none',
          scrollTrigger: {
            trigger: cover,
            start: 'top bottom',
            end: 'bottom top',
            scrub: true,
            invalidateOnRefresh: true,
          },
        }
      )
    )
  }
})

onBeforeUnmount(() => {
  for (const tween of tweens) {
    tween.scrollTrigger?.kill()
    tween.kill()
  }
  tweens = []
})

const siteUrl = 'https://paulmarchiset.me'
const canonicalUrl = `${siteUrl}/photo`
const metaTitle = computed(
  () => page.value?.data.meta_title || 'Photographs - Paul Marchiset'
)
const metaDescription = computed(
  () => page.value?.data.meta_description || 'Photographs by Paul Marchiset.'
)
const metaImage = computed(() => page.value?.data.meta_image?.url || undefined)

useSeoMeta({
  title: metaTitle,
  description: metaDescription,
  ogTitle: metaTitle,
  ogDescription: metaDescription,
  ogUrl: canonicalUrl,
  ogType: 'website',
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
        JSON.stringify(photoIndexJsonLd(albums.value, metaTitle.value, metaDescription.value))
      ),
    },
  ],
})

// Photographs live on white, works live on black — so the curtain says which of
// the two you are entering before you arrive.
definePageMeta({
  theme: 'light',
})
</script>

<template>
  <section class="bg-(--main-white) text-black">
    <SliceZone v-if="heroSlice" :components="components" :slices="[heroSlice]" />

    <section ref="root" class="albums mt-24 lg:mt-48 flex flex-col gap-[35vh]">
      <NuxtLink
        v-for="(entry, index) in entries"
        :key="entry.album.slug"
        :to="`/photo/${entry.album.slug}`"
        :aria-label="`Open the ${entry.album.name} album`"
        class="album group block"
      >
        <h2 class="album-name font-serif font-light capitalize px-4 lg:px-8">
          {{ entry.album.name }}
        </h2>
        <div
          v-if="entry.cover"
          class="album-cover"
          :style="{ '--offset': OFFSETS[index % OFFSETS.length], '--cover-width': coverWidth(entry.cover.ratio) }"
        >
          <PixelImage
            :field="entry.cover.photo"
            :imgix-params="coverParams"
            :ratio="entry.cover.ratio"
            :eager="index === 0"
            wrapper-class="w-full"
            class="w-full h-full object-cover"
          />
          <p class="album-meta font-sans font-light text-sm opacity-65 pt-3">
            {{ entry.album.span }}
          </p>
        </div>
      </NuxtLink>
    </section>
  </section>
</template>

<style scoped>
/* Large enough that the photograph has something to overlap, and set on its own
   line so the interlock reads as deliberate rather than as a collision. */
.album-name {
  font-size: clamp(2.75rem, 11vw, 11rem);
  line-height: 0.88;
}

.album-cover {
  width: var(--cover-width);
  margin-left: var(--offset);
  /* The overlap. Pulling the photograph up into the name is the whole gesture. */
  margin-top: -3.5vw;
  position: relative;
  /* Never give this a transition: GSAP writes its transform every frame while
     scrubbing, and a transition would smear each of those writes over its own
     duration. */
  will-change: transform;
}

.album-name {
  transition: opacity 0.4s cubic-bezier(0.83, 0, 0.29, 0.99);
}

.group:hover .album-name {
  opacity: 0.55;
}

@media (max-width: 1023px) {
  .album-cover {
    /* Offsets that read as rhythm on a wide screen only crowd a narrow one. */
    width: 74%;
    margin-left: 13%;
    margin-top: -6vw;
  }
}

@media (prefers-reduced-motion: reduce) {
  .album-name {
    transition: none;
  }
}
</style>
