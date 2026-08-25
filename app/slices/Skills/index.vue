<script setup lang="ts">
import type { Content } from '@prismicio/client'
import { ref, computed } from 'vue'

// One card per discipline, edited in Prismic.
//
// The card is built the way round the page needs it: what you can *do* takes the
// body of the card, and what you do it *with* is a footnote at the bottom, set
// small and dim. Naming the software first was what made this read as a desk job
// — "Directing on set" is a competence, "Premiere Pro" is a licence.
//
// The tools still earn their place, because hovering one lights it up in every
// card that uses it: Illustrator flares in four at once, and Figma turns out to
// be the only thing bridging design and web. That is a relationship a list
// cannot show, and it is why they are worth keeping at all.
//
// Both fields are comma-separated text rather than nested groups, because Prismic
// groups cannot contain groups.

const props = defineProps(
  getSliceComponentProps<Content.SkillsSlice>(['slice', 'index', 'slices', 'context'])
)

const split = (value?: string | null) =>
  (value ?? '').split(',').map((part) => part.trim()).filter(Boolean)

const disciplines = computed(() =>
  ((props.slice.primary as {
    disciplines?: { name?: string | null, skills?: string | null, tools?: string | null }[]
  }).disciplines ?? [])
    .map((entry) => ({
      name: entry?.name?.trim() ?? '',
      skills: split(entry?.skills),
      tools: split(entry?.tools),
    }))
    .filter((entry) => entry.name)
)

const hoveredTool = ref<string | null>(null)

// Empty while nothing is hovered, so the grid rests at an even weight rather than
// sitting half dimmed by default.
function toolState(tool: string): 'is-on' | 'is-off' | '' {
  if (!hoveredTool.value) return ''
  return hoveredTool.value === tool ? 'is-on' : 'is-off'
}

function cardState(tools: string[]): 'is-on' | 'is-off' | '' {
  if (!hoveredTool.value) return ''
  return tools.includes(hoveredTool.value) ? 'is-on' : 'is-off'
}
</script>

<template>
  <section v-if="disciplines.length" class="py-24 lg:py-32 text-black">
    <div class="px-8 lg:px-24 flex flex-col gap-8">
      <h2 class="section-name font-sans">What I do</h2>

      <div
        class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
        @mouseleave="hoveredTool = null"
      >
        <article
          v-for="discipline in disciplines"
          :key="discipline.name"
          class="card flex flex-col gap-5 p-6 lg:p-8"
          :class="cardState(discipline.tools)"
        >
          <h3 class="font-serif font-light text-2xl lg:text-[1.75rem] leading-tight">
            {{ discipline.name }}
          </h3>

          <ul v-if="discipline.skills.length" class="flex flex-col gap-1">
            <li
              v-for="skill in discipline.skills"
              :key="skill"
              class="font-sans font-light text-base"
            >
              {{ skill }}
            </li>
          </ul>

          <!-- The tools, kept but demoted: one wrapped line at the foot of the
               card, small and pale, under the thing they serve. -->
          <p v-if="discipline.tools.length" class="tools mt-auto pt-2">
            <span
              v-for="(tool, i) in discipline.tools"
              :key="tool"
              class="tool"
              :class="toolState(tool)"
              @mouseenter="hoveredTool = tool"
              @mouseleave="hoveredTool = null"
            >{{ tool }}<span v-if="i < discipline.tools.length - 1" class="sep"> · </span></span>
          </p>
        </article>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* Filled rather than outlined. The portfolio has no rules anywhere, but it does
   have filled blocks — the category badges on a project card — so a tint keeps
   the card in the vocabulary where a border would not. */
.card {
  background-color: rgba(0, 0, 0, 0.035);
  min-height: 14rem;
  transition: background-color 0.3s cubic-bezier(0.83, 0, 0.29, 0.99),
    opacity 0.3s cubic-bezier(0.83, 0, 0.29, 0.99);
}

.card.is-on {
  background-color: rgba(0, 0, 0, 0.07);
}

.card.is-off {
  opacity: 0.45;
}

.tools {
  font-size: 0.8rem;
  line-height: 1.5;
}

.tool {
  opacity: 0.45;
  cursor: default;
  transition: opacity 0.25s cubic-bezier(0.83, 0, 0.29, 0.99);
}

.tool.is-on {
  opacity: 1;
}

.tool.is-off {
  opacity: 0.18;
}

.sep {
  opacity: 0.5;
}

@media (prefers-reduced-motion: reduce) {
  .card,
  .tool {
    transition: none;
  }
}
</style>
