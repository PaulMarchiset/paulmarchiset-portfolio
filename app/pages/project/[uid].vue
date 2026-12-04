<script setup lang="ts">
import { components } from '~/slices'
import { useHead, useSeoMeta } from '@unhead/vue'
import { usePrismic } from '@prismicio/vue'
import { NotFoundError } from '@prismicio/client'
import { useRoute } from 'vue-router'

import { computed, ref, onMounted } from 'vue'
import { useProjectHistoryStore } from '~/stores/projectHistory'

const prismic = usePrismic()
const route = useRoute()
const { data: page } = await useAsyncData(`project-${route.params.uid}`, () =>
  prismic.client.getByUID('project', route.params.uid as string)
    // "No such project" becomes an empty result, handled just below, rather
    // than an error carried into the page payload.
    .catch((error) => {
      if (error instanceof NotFoundError) return null
      throw error
    })
)

// A project that doesn't exist, or no longer does, shows <NotFound>, which
// sends a real 404. An empty page sent as a success kept deleted projects in
// Google's index.
const notFound = !page.value

// The uid is captured once rather than read reactively. During a navigation the
// route changes while this page is still mounted, and a reactive read would
// quietly re-pick the "next" project under the visitor mid-transition.
const currentUid = route.params.uid as string

// Only the four fields the end-of-page block actually shows. Fetching whole
// project documents here put every slice, image and rich-text field of every
// project into the payload of every project page.
const { data: projectIndex } = await useAsyncData('project-index', () =>
  prismic.client.getAllByType('project', {
    graphQuery: `{
      project {
        name
        date
        categories
        image_main
      }
    }`,
  })
)

const otherUids = computed(() =>
  (projectIndex.value ?? [])
    .map((entry) => entry.uid)
    .filter((uid): uid is string => Boolean(uid) && uid !== currentUid)
)

// Drawn on the server so the markup is complete and indexable, then refined on
// the client against what has already been seen.
const seed = useState('project-next-seed', () => Math.random())
const chosenUid = ref<string | null>(null)

const nextUid = computed(() => {
  if (chosenUid.value) return chosenUid.value
  const list = otherUids.value
  if (!list.length) return null
  return list[Math.floor(Math.abs(seed.value % 1) * list.length)] ?? list[0] ?? null
})

const nextProject = computed(() =>
  (projectIndex.value ?? []).find((entry) => entry.uid === nextUid.value) ?? null
)

const history = useProjectHistoryStore()

onMounted(() => {
  history.visit(currentUid)
  chosenUid.value = history.pickNext(otherUids.value, currentUid)
})
const projectName = computed(() => page.value?.data.name)
const projectDate = computed(() => page.value?.data.date)
const projectCategories = computed(
  () =>
    page.value?.data.categories?.map((cat: { category: any }) => cat.category)
    || ['Project']
)

const siteUrl = 'https://paulmarchiset.me'
const canonicalUrl = `${siteUrl}/project/${route.params.uid}`
const metaTitle = computed(
  () => page.value?.data.meta_title || `${projectName.value} - Paul Marchiset`
)
const metaDescription = computed(
  () => page.value?.data.meta_description
    || `${projectName.value} — ${projectCategories.value.join(', ')} project by Paul Marchiset.`
)
const metaImage = computed(
  () => page.value?.data.meta_image?.url || page.value?.data.image_main?.url || undefined
)

// No metadata for a missing project: <NotFound> sets its own.
if (!notFound) useSeoMeta({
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

if (!notFound) useHead({
  link: [{ rel: 'canonical', href: canonicalUrl }],
  script: [
    {
      type: 'application/ld+json',
      innerHTML: computed(() =>
        JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'CreativeWork',
          name: projectName.value,
          url: canonicalUrl,
          dateCreated: projectDate.value,
          genre: projectCategories.value,
          image: metaImage.value,
          author: {
            '@type': 'Person',
            '@id': `${siteUrl}/#person`,
            name: 'Paul Marchiset',
            url: siteUrl,
          },
        })
      ),
    },
  ],
})

const collaborators = computed(() => {
  const items = (page.value?.data as any)?.collaborators ?? []
  return items
    .map((c: any) => ({ ...c, name: (c?.name ?? '').toString().trim() }))
    .filter((c: any) => c.name.length > 0)
})

const hasCollaborators = computed(() => collaborators.value.length > 0)



// Drives the colour <PageCurtain> uses when navigating *to* this page, and the
// footer theme in the default layout.
// The page ends on the next project instead. A footer below it would be caught
// by the very gesture that block listens for.
definePageMeta({
  theme: "light",
  footer: false,
})
</script>

<template>
  <NotFound v-if="notFound" />
  <section v-else class="bg-(--main-white) text-black z-10">
    <header class="flex flex-col pt-[60vh] gap-12">
      <div class="flex flex-col px-8 lg:px-24">
        <h1
          class="font-title uppercase text-balance font-stretch-condensed font-semibold text-7xl lg:text-9xl leading-(--leading-title)">
          {{ projectName }}</h1>
        <div class="flex gap-24">
          <p class="text-lg font-sans font-light">©{{ projectDate }}</p>
          <ul class="flex flex-col">
            <li class="text-lg font-sans font-light" v-for="category in projectCategories"
              :key="category || 'default-category'">{{ category }}</li>
          </ul>
        </div>
      </div>
      <ZoomMedia v-if="page?.data.image_main" :image="page?.data.image_main">
        <ParallaxImage class="w-full">
          <PixelImage :field="page?.data.image_main" eager wrapper-class="w-full h-full"
            class="block w-full h-full object-cover object-center" />
        </ParallaxImage>
      </ZoomMedia>
    </header>
    <div class="flex flex-col gap-32 py-32">
      <SliceZone :slices="page?.data.slices ?? []" :components="components" class="flex flex-col gap-32 " />
      <div class="flex flex-col px-8 lg:px-16">
        <div class="flex flex-col md:flex-row gap-6 md:gap-auto  justify-between items-start md:items-center">
          <div class="flex flex-col">
            <h3 class="text-5xl lg:text-8xl font-medium">{{ projectName }}</h3>
            <div v-if="hasCollaborators" class="flex md:hidden gap-3">
              <h5 class="text-lg font-sans font-light">With
                <span v-for="(oneCollaborator, index) in collaborators" :key="`${oneCollaborator.name}-${index}`">
                  {{ oneCollaborator.name }}
                  <template v-if="Number(index) < collaborators.length - 2">, </template>
                  <template v-else-if="Number(index) === collaborators.length - 2"> and </template>
                </span>
              </h5>
            </div>
          </div>
          <PrismicLink v-if="page?.data.view_more" :field="page?.data.view_more"
            class="text-xl leading-none font-light rounded-full border text-black px-5 py-3 h-fit flex items-center justify-center hover:bg-black hover:text-white transition-colors duration-300" />
        </div>
          <div v-if="hasCollaborators" class="hidden md:flex gap-3">
            <h5 class="text-base font-sans font-light">With
              <span v-for="(oneCollaborator, index) in collaborators" :key="`${oneCollaborator.name}-${index}`">
                {{ oneCollaborator.name }}
                <template v-if="Number(index) < collaborators.length - 2">, </template>
                <template v-else-if="Number(index) === collaborators.length - 2"> and </template>
              </span>
            </h5>
          </div>
        </div>
    </div>

    <ProjectNextUp :project="nextProject" />
  </section>
</template>
