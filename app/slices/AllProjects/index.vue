<script setup lang="ts">
import type { Content } from "@prismicio/client";
import { ref, computed, onMounted, nextTick } from "vue";
import { getSliceComponentProps } from "@prismicio/vue";

const { $gsap } = useNuxtApp();

// Props from Prismic Slice
const props = defineProps(getSliceComponentProps<Content.AllProjectsSlice>(["slice", "index", "slices", "context"]));

const prismic = usePrismic();

// Fetch all projects from Prismic
const { data: rawProjects } = await useAsyncData("projects", () => prismic.client.getAllByType("project"));

const projects = ref(rawProjects.value ?? []);

const cardImageParams = {
  auto: ["format", "compress"] as ("format" | "compress")[],
  fit: "crop" as const,
  q: 72,
  w: 1400,
};

const sortProjects = await useProjectOrder();

// The homepage shows the top of the order set in Prismic: whatever is first in
// the "Project order" list is what gets featured.
const FEATURED_COUNT = 4;
const favoriteProjects = computed(() => sortProjects(projects.value).slice(0, FEATURED_COUNT));

// Main categories as one line, shown under the name on hover.
const categoriesOf = (project: (typeof projects.value)[number]) =>
  (project.data.main_categories || [])
    .map((c) => c?.main_category)
    .filter(Boolean)
    .join(" · ");

onMounted(async () => {
  await nextTick();
  const wrappers = document.querySelectorAll<HTMLElement>(".project-image-reveal");
  if (!wrappers.length) return;

  // Reveal earlier on mobile: fire when the image top is lower in the viewport
  // (nearer the bottom) so it isn't still hidden when scrolled into view.
  const start = window.matchMedia("(max-width: 768px)").matches
    ? "top 70%"
    : "top 65%";

  wrappers.forEach((el, i) => {
    $gsap.fromTo(
      el,
      { clipPath: "inset(100% 0% 0% 0%)" },
      {
        clipPath: "inset(0% 0% 0% 0%)",
        duration: .7,
        delay: (i % 2) * 0.15,
        ease: "cubic-bezier(0.83, 0, 0.29, 0.99)",
        scrollTrigger: {
          trigger: el,
          start,
          once: true,
        },
      }
    );
  });

  // Recalculate trigger positions after images load (their height affects layout)
});
</script>

<template>
  <section class="py-32 text-white">
    <div class="px-4 lg:px-8 flex justify-between">
      <h2 class="font-sans text-xl w-fit font-light">Works</h2>
      <NuxtLink to="/project" aria-label="See all projects" class="text-xl w-fit font-light opacity-75 hover:opacity-100 flex items-center gap-2"> See all projects <Arrow /> </NuxtLink>
    </div>

    <!-- Project list -->
    <article class="grid grid-cols-1 md:grid-cols-2 gap-4 py-4 px-4 lg:px-8">
      <NuxtLink :to="`/project/${project.uid}`" :aria-label="`Go to ${project.data.name}`" v-for="project in favoriteProjects" :key="project.id" class="flex flex-col gap-2">
        <div class="project-image-reveal relative w-full overflow-hidden group">
          <PixelImage
            :field="project.data.image_main"
            :imgixParams="cardImageParams"
            wrapper-class="aspect-5/4 lg:aspect-3/2 max-h-[500px] w-full"
            class="w-full h-full object-cover"
          />

          <!-- A light gradient from the bottom only, so the photo keeps its colours
               and the title still reads over a bright image. -->
          <div class="project-hover-shade pointer-events-none absolute inset-x-0 bottom-0 h-1/2 z-10 bg-linear-to-t from-black/70 to-transparent"></div>

          <div class="project-hover-text pointer-events-none absolute inset-x-5 bottom-5 lg:inset-x-8 lg:bottom-8 z-20 flex flex-col gap-2 text-white">
            <h3 class="font-sans font-medium text-3xl lg:text-5xl leading-none tracking-tight text-balance">
              {{ project.data.name }}
            </h3>
            <p v-if="categoriesOf(project)" class="font-sans font-light text-sm lg:text-base opacity-80">
              {{ categoriesOf(project) }}
            </p>
          </div>
        </div>

        <!-- Text content -->
        <!-- <div class="w-full flex justify-between text-white">
          <h2 class="text-xl font-light">{{ project.data.name }}</h2>
          <p class="text-xl font-light opacity-75">
            {{
              (project.data.main_categories || [])
                .map((c) => c?.main_category)
                .filter(Boolean)
                .join(", ") || "None"
            }}
          </p>
        </div> -->
      </NuxtLink>
    </article>
  </section>
</template>

<style scoped>
.nuxt-link-hover {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}

.project-hover-shade {
  opacity: 0;
  transition: opacity 0.4s ease;
}

.project-hover-text {
  /* Carries most of the legibility now that the shade is so light. */
  text-shadow: 0 1px 12px rgb(0 0 0 / 0.35);
  opacity: 0;
  transform: translateY(20px);
  transition:
    opacity 0.5s cubic-bezier(0.83, 0, 0.29, 0.99),
    transform 0.5s cubic-bezier(0.83, 0, 0.29, 0.99);
}

.group:hover .project-hover-shade,
.group:hover .project-hover-text {
  opacity: 1;
}

.group:hover .project-hover-text {
  transform: translateY(0);
}
</style>
