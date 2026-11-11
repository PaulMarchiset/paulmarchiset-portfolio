<script setup lang="ts">
import { components } from '~/slices'
import { ref, onMounted, onBeforeUnmount, computed } from "vue"
import { usePrismic } from '@prismicio/vue'
import { useHead, useSeoMeta } from '@unhead/vue'

const { $gsap } = useNuxtApp()

const prismic = usePrismic()
const { data: page } = await useAsyncData('about', () =>
  prismic.client.getSingle('about')
)

const siteUrl = 'https://paulmarchiset.me'
const canonicalUrl = `${siteUrl}/about`
const metaTitle = computed(
  () => page.value?.data.meta_title || 'About - Paul Marchiset'
)
const metaDescription = computed(
  () => page.value?.data.meta_description
    || 'About Paul Marchiset, creative engineer working across art direction, film, typography and interactive tools.'
)
const metaImage = computed(() => page.value?.data.meta_image?.url || undefined)

// Feed the About slice's own copy into the Person schema so answer engines have a
// structured, first-party description to cite — the third-person "about" as the
// description, the first-person line as an extra self-description.
const aboutSlice = computed(() => {
  const s = page.value?.data.slices?.find((sl) => sl.slice_type === 'about')
  return s && s.slice_type === 'about' ? s.primary : undefined
})

useSeoMeta({
  title: metaTitle,
  description: metaDescription,
  ogTitle: metaTitle,
  ogDescription: metaDescription,
  ogUrl: canonicalUrl,
  ogType: 'profile',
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
      innerHTML: computed(() => {
        const person: Record<string, unknown> = {
          '@type': 'Person',
          // Same @id as the home page's Person, so both describe one entity.
          '@id': `${siteUrl}/#person`,
          name: 'Paul Marchiset',
          url: siteUrl,
          jobTitle: 'Creative Engineer',
        }
        if (aboutSlice.value?.about) person.description = aboutSlice.value.about
        if (aboutSlice.value?.testimonial) person.disambiguatingDescription = aboutSlice.value.testimonial

        return JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'AboutPage',
          url: canonicalUrl,
          mainEntity: person,
        })
      }),
    },
  ],
})

const isMobile = ref(false)
onMounted(() => {
  isMobile.value = window.innerWidth < 1024
})

const about = ref(page.value)

const born = computed(() => new Date(about.value?.data?.born ?? ''))
const date = computed(() => Date.now() - born.value.getTime())
const age = computed(() => Math.floor(date.value / 1000 / 60 / 60 / 24 / 365.25))

const year = "©" + born.value.getFullYear()

const activities = about.value?.data?.activities.map(cat => cat.activity) || ['Activity']
const activityIndex = ref(0)
const activityText = ref<HTMLElement | null>(null)

onMounted(() => {
  cycleActivities()
})

// Hero video parallax: instead of scaling the video up to gain drift headroom
// (which made it look zoomed/larger), keep it at its exact full-screen size and
// let it *lag* — drift downward slower than the page as you scroll past. The
// extra bottom it exposes is hidden behind the white content section scrolling
// up over it, and the top has already left the viewport, so no edges show.
const heroTrigger = ref<HTMLElement | null>(null)
const heroVideo = ref<HTMLElement | null>(null)
let heroTween: gsap.core.Tween | null = null

onMounted(() => {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
  if (!heroTrigger.value || !heroVideo.value) return

  heroTween = $gsap.to(heroVideo.value, {
    yPercent: -15,
    ease: "none",
    scrollTrigger: {
      trigger: heroTrigger.value,
      start: "top top",
      end: "bottom top",
      scrub: true,
    },
  })
})

onBeforeUnmount(() => {
  heroTween?.scrollTrigger?.kill()
  heroTween?.kill()
})

function cycleActivities() {
  const showNext = () => {
    const next = activities[activityIndex.value]
    if (activityText.value) {
      $gsap.to(activityText.value, {
        duration: 1,
        text: typeof next === 'string' ? next : String(next),
        ease: "power2.out",
      })
    }

    activityIndex.value = (activityIndex.value + 1) % activities.length
    setTimeout(showNext, 3000)
  }

  showNext()
}




// Drives the colour <PageCurtain> uses when navigating *to* this page, and the
// footer theme in the default layout.
definePageMeta({
  theme: "light",
})
</script>

<template>
 <section class="bg-(--main-white) text-black z-10">
    <header class="pt-[60vh] lg:pt-0 pb-[10vh] flex flex-col gap-4 px-8 lg:px-24 z-20 relative h-screen text-white">
      <div class="h-full flex flex-col justify-end">
        <h1
          class="font-title uppercase font-stretch-condensed w-min font-semibold text-7xl lg:text-9xl leading-(--leading-title)">
          Paul Marchiset
        </h1>
      </div> 

      <div class="flex gap-24 row-start-2 col-span-2">
        <p class="text-lg font-sans font-light">
          {{ year }}
        </p>

        <ul class="flex flex-col">
          <li ref="activityText" class="text-lg font-sans font-light w-max"></li>
        </ul>
      </div>
    </header>
    <div ref="heroTrigger" class="absolute top-0 left-0 right-0 h-screen">
      <video ref="heroVideo" class="h-full w-full object-cover" :src="about?.data.video.url"
    autoplay muted loop playsinline></video>
    </div>

    <section class="flex flex-col gap-32 pt-32">
      <SliceZone :components="components" :slices="about?.data.slices ?? []" />

      <AboutSayHello />
    </section>
  </section> 
</template>

