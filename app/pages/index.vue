<script setup lang="ts">
import { components } from '~/slices'
import { useHead, useSeoMeta } from '@unhead/vue'
import { usePrismic } from '@prismicio/vue'
import { computed } from 'vue'

const prismic = usePrismic();
const { data: page } = await useAsyncData('homepage', () =>
  prismic.client.getSingle('homepage'),
);

const siteUrl = 'https://paulmarchiset.me'
const metaTitle = computed(
  () => page.value?.data.meta_title || 'Paul Marchiset'
)
const metaDescription = computed(
  () => page.value?.data.meta_description
    || 'Portfolio of Paul Marchiset, creative engineer working across art direction, film, typography and interactive tools.'
)
const metaImage = computed(() => page.value?.data.meta_image?.url || undefined)

useSeoMeta({
  title: metaTitle,
  description: metaDescription,
  ogTitle: metaTitle,
  ogDescription: metaDescription,
  ogUrl: siteUrl,
  ogType: 'website',
  ogImage: metaImage,
  twitterTitle: metaTitle,
  twitterDescription: metaDescription,
  twitterImage: metaImage,
  twitterCard: 'summary_large_image',
})

// The `WebSite` item is what decides the name Google prints above a result in
// place of the domain — and it is only read from the home page, which is why it
// lives here and not in a layout. It has to agree with `og:site_name` (set in
// nuxt.config) and with the <title>, since Google picks whichever name the page
// states most consistently.
//
// Person and WebSite are one @graph rather than two scripts, so they can point at
// each other by @id: the site is published by the person, which is what makes the
// two an entity rather than two unrelated claims.
useHead({
  link: [{ rel: 'canonical', href: siteUrl }],
  script: [
    {
      type: 'application/ld+json',
      innerHTML: JSON.stringify({
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'WebSite',
            '@id': `${siteUrl}/#website`,
            // Short, and exactly what should be printed. A name carrying a
            // tagline is the usual reason Google falls back to the domain.
            name: 'Paul Marchiset',
            alternateName: 'paulmarchiset.me',
            url: `${siteUrl}/`,
            inLanguage: 'en',
            publisher: { '@id': `${siteUrl}/#person` },
          },
          {
            '@type': 'Person',
            '@id': `${siteUrl}/#person`,
            name: 'Paul Marchiset',
            url: `${siteUrl}/`,
            jobTitle: 'Creative Engineer',
            // The profiles are what let Google tie this site to an entity it
            // already knows, rather than to a name it has only read here.
            sameAs: [
              'https://www.behance.net/paulmarchiset',
              'https://www.instagram.com/paul.h264',
              'https://www.linkedin.com/in/paulmarchiset',
              'https://github.com/PaulMarchiset',
            ],
          },
        ],
      }),
    },
  ],
})

// onMounted(() => {

//   const windowWidth = window.innerWidth;
//   if (windowWidth < 1024) {
//     const tl = gsap.timeline({
//       scrollTrigger: {
//         trigger: 'scroll',
//         start: '50% 50%',
//         end: 'bottom bottom',
//         scrub: 1,
//       }
//     });
//     tl.to('scriptiner', {
//       duration: 1
//     })
//   }
// });

definePageMeta({
  theme: 'dark'
})
</script>


<template>
  <!-- <Intro /> -->
  <section class="size-full min-h-screen overflow-hidden bg-(--main-black)">
    <div class="z-0 flex flex-col bg-cover bg-center min-h-screen">
      <SliceZone :components="components" :slices="page?.data.slices ?? []" />
    </div>
  </section>
</template>