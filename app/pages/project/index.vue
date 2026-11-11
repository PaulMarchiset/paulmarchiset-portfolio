<script setup lang="ts">
import { ref, computed, onMounted, nextTick, watch } from "vue"
import { useHead, useSeoMeta } from "@unhead/vue"
import { usePrismic } from "@prismicio/vue"

const { $gsap, $ScrollTrigger } = useNuxtApp()

const prismic = usePrismic()
const { data: page } = await useAsyncData('projects', () =>
  prismic.client.getAllByType('project')
)

const siteUrl = 'https://paulmarchiset.me'
const canonicalUrl = `${siteUrl}/project`
const metaTitle = 'Works - Paul Marchiset'
const metaDescription = 'Selected work by Paul Marchiset, creative engineer: films, live direction, graphic design, typography and tools.'

// In the order set in Prismic (see useProjectOrder); filtering by category below
// keeps it.
const sortProjects = await useProjectOrder()
const projects = ref(sortProjects(page.value ?? []))

// This page has no Prismic document of its own, so a shared link previews with
// the cover of the first project in the order.
const metaImage = computed(() => {
  const cover = projects.value.find((p) => p.data.image_main?.url)?.data.image_main
  return cover?.url
    ? `${cover.url.split('?')[0]}?auto=format,compress&fit=crop&w=1200&h=630`
    : undefined
})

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
      innerHTML: JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: metaTitle,
        description: metaDescription,
        url: canonicalUrl,
        isPartOf: { '@type': 'WebSite', name: 'Paul Marchiset', url: siteUrl },
      }),
    },
  ],
})

const cardImageParams = {
  auto: ["format", "compress"] as ("format" | "compress")[],
  fit: "crop" as const,
  q: 72,
  w: 1400,
}

type mainCategoryMap = Record<string, number>

const mainCategoryCounts = computed(() => {
  const counts: mainCategoryMap = {}

  projects.value.forEach((project) => {
    project.data.main_categories?.forEach((cat) => {
      const name = cat?.main_category?.trim()
      if (name) {
        counts[name] = (counts[name] || 0) + 1
      }
    })
  })

  return counts
})

// Extract maincategory names sorted alphabetically
const allMainCategories = computed(() => {
  return Object.keys(mainCategoryCounts.value).sort()
})

// Addressable from a URL so other pages can point at a slice of the work —
// "Video Direction" on the about page should land here already filtered. It
// matches either taxonomy: the strip above uses the four broad categories, while
// a link from elsewhere may name one of the finer ones.
const route = useRoute()
const initialCategory = typeof route.query.category === 'string' ? route.query.category : null
const selectedMainCategory = ref<string | null>(initialCategory)

const filteredProjects = computed(() => {
  if (!selectedMainCategory.value) return projects.value

  return projects.value.filter((project) =>
    project.data.main_categories?.some(
      (cat) => cat?.main_category?.trim() === selectedMainCategory.value
    )
    || project.data.categories?.some(
      (cat: { category?: string | null }) => cat?.category?.trim() === selectedMainCategory.value
    )
  )
})

// Clip-path reveal animation (mirrors the homepage "Works" / AllProjects slice)
const runReveal = () => {
  const wrappers = document.querySelectorAll<HTMLElement>(".project-image-reveal")
  if (!wrappers.length) return

  // Reveal earlier on mobile: fire when the image top is lower in the viewport
  // (nearer the bottom) so it isn't still hidden when scrolled into view.
  const start = window.matchMedia("(max-width: 768px)").matches
    ? "top 90%"
    : "top 50%"

  wrappers.forEach((el, i) => {
    $gsap.fromTo(
      el,
      { clipPath: "inset(100% 0% 0% 0%)" },
      {
        clipPath: "inset(0% 0% 0% 0%)",
        duration: 0.7,
        delay: (i % 2) * 0.15,
        ease: "cubic-bezier(0.83, 0, 0.29, 0.99)",
        scrollTrigger: {
          trigger: el,
          start,
          once: true,
        },
      }
    )
  })
}

onMounted(async () => {
  await nextTick()
  runReveal()
})

// The grid re-renders when the category filter changes, so re-run the reveal.
watch(selectedMainCategory, async () => {
  $ScrollTrigger.getAll().forEach((trigger) => trigger.kill())
  await nextTick()
  runReveal()
  $ScrollTrigger.refresh()
})

definePageMeta({
  theme: 'dark'
})

</script>

<template>
  <section class="py-32 bg-(--main-black) text-white">
    <div class="px-4 flex justify-between">
      <h1 class="font-sans text-3xl w-fit font-light">Works</h1>
      <div
        class="group hidden lg:flex flex-wrap items-center gap-x-1 lg:gap-x-2 text-white font-light text-3xl relative">

        <button :class="[selectedMainCategory === null ? 'text-white' : '']" @click="selectedMainCategory = null">
          All ({{ projects.length }})
        </button>
        <template v-for="(cat, index) in allMainCategories" :key="cat">
          <span class="mx-1 select-none">—</span>
          <button :class="[selectedMainCategory === cat ? 'text-white' : '']" @click="selectedMainCategory = cat">
            {{ cat }} ({{ mainCategoryCounts[cat] }})
          </button>
        </template>
      </div>
    </div>



    <!-- Project list -->
    <section class="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-8 p-4">
       <NuxtLink :to="`/project/${project.uid}`" :aria-label="`Go to ${project.data.name}`" v-for="project in filteredProjects" :key="project.id" class="flex flex-col gap-2">
        <div class="project-image-reveal relative w-full overflow-hidden group">
          <PixelImage
            :field="project.data.image_main"
            :imgixParams="cardImageParams"
            wrapper-class="aspect-5/4 lg:aspect-3/2 max-h-[500px] w-full"
            class="w-full h-full object-cover transition duration-300 ease-in-out group-hover:brightness-75"
          />

          <div class="absolute top-5 left-5 flex flex-col items-start gap-2 z-20">
            <p
              v-for="(cat, i) in (project.data.main_categories || []).map((c) => c?.main_category).filter(Boolean)"
              :key="`${project.id}-cat-${i}`"
              class="project-categories-badge px-4 py-2 bg-(--main-white) text-black text-sm font-light"
              :style="{ transitionDelay: `${i * 80}ms` }"
            >
              {{ cat }}
            </p>
          </div>
        </div>

        <!-- Text content -->
        <div class="w-full flex justify-between text-white">
          <h2 class="text-xl font-light">{{ project.data.name }}</h2>
          <p class="text-xl font-light opacity-75">{{ project.data.date }}</p>
        </div>
      </NuxtLink>
    </section>
    
    
    
  </section>
</template>

<style scoped>
.group button,
.group span {
  opacity: 1;
  transition: opacity 0.2s ease;
}

.group:hover button:hover {
  cursor: pointer;
}

.group:hover button:not(:hover),
.group:hover span {
  opacity: 0.9;
}

.nuxt-link-hover {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.project-categories-badge {
  opacity: 0;
  transform: translateY(20px);
  transition:
    opacity 0.5s cubic-bezier(0.83, 0, 0.29, 0.99),
    transform 0.5s cubic-bezier(0.83, 0, 0.29, 0.99);
}

.group:hover .project-categories-badge {
  opacity: 1;
  transform: translateY(0);
}
</style>