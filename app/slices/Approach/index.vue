<script setup lang="ts">
import type { Content } from '@prismicio/client'
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'

// The soft skills, spoken over a picture instead of listed.
//
// A list of qualities is unfalsifiable — everyone claims curiosity and rigour.
// The same qualities, visible in how a constraint was handled, are evidence, and
// evidence is what the rest of this site runs on.
//
// The picture is not simply *behind* the words: it opens for them. A tall section
// pins one screen; inside it the photograph sits in a small upright frame with a
// line above and a line below. Scroll, and the frame widens until it is the whole
// screen — the two lines going with the light as it does, for good — the
// statements cross it there, and the frame closes again onto the empty page.
//
// The frame is animated by its own width and height rather than by a transform,
// which is the one thing that makes the opening read: object-fit re-crops as the
// box changes shape, so an upright portrait becomes a landscape of the same
// photograph. A scaled box can only zoom, and a zoom of a portrait starts on a
// slice of somebody's chest.
//
// Every position below is a fraction of the pinned scroll, so the choreography
// reads as one column of numbers rather than scattered across triggers.

const props = defineProps(
  getSliceComponentProps<Content.ApproachSlice>(['slice', 'index', 'slices', 'context'])
)

const { $gsap } = useNuxtApp()

const image = computed(() => (props.slice.primary.image?.url ? props.slice.primary.image : null))

// Prismic keeps newlines inside a Text field, so a break typed in the editor is a
// break here — and each line gets its own mask, which is what makes the reveal
// read as a stack rather than one block sliding up.
const toLines = (value?: string | null) =>
  (value ?? '').split('\n').map((line) => line.trim()).filter(Boolean)

const leadTop = computed(() => toLines(props.slice.primary.lead_top))
const leadBottom = computed(() => toLines(props.slice.primary.lead_bottom))

const statements = computed(() =>
  (props.slice.primary.statements ?? [])
    .map((entry) => entry?.text?.trim())
    .filter(Boolean) as string[]
)

const imageParams = {
  auto: ['format', 'compress'] as ('format' | 'compress')[],
  q: 74,
  w: 2400,
}

const sectionEl = ref<HTMLElement | null>(null)
const viewportEl = ref<HTMLElement | null>(null)
const maskEl = ref<HTMLElement | null>(null)
const frameEl = ref<HTMLElement | null>(null)

// Server-rendered as the animated version; the still layout is swapped in on
// mount, once the preference can actually be read.
const still = ref(false)

// The closed frame, as a percentage of the pinned screen — percentages so a
// resize needs no recalculation. Each pair is roughly 3:4, the ratio of the
// source photograph, so the closed state crops it as little as possible.
// Mirrored by --frame-w / --frame-h in the stylesheet, which is what the first
// paint uses.
const FRAMES: [string, { width: string, height: string }][] = [
  ['(min-width: 1024px)', { width: '24%', height: '58%' }],
  ['(min-width: 640px) and (max-width: 1023.98px)', { width: '42%', height: '42%' }],
  ['(max-width: 639.98px)', { width: '64%', height: '39%' }],
]

let mm: gsap.MatchMedia | null = null

onMounted(() => {
  if (!sectionEl.value) return

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    still.value = true
    return
  }

  mm = $gsap.matchMedia()
  for (const [query, frame] of FRAMES) {
    mm.add(query, () => {
      build(frame)
    })
  }
})

onBeforeUnmount(() => {
  mm?.revert()
  mm = null
})

function build(closed: { width: string, height: string }) {
  const section = sectionEl.value
  if (!section) return

  const leadLines = section.querySelectorAll('.approach__line-inner')

  const tl = $gsap.timeline({
    scrollTrigger: {
      trigger: section,
      start: 'top top',
      end: 'bottom bottom',
      scrub: true,
    },
  })

  // One tween per property, each spanning the whole pinned scroll, with the
  // phases written as keyframe percentages.
  //
  // This is not a style preference. Two tweens on the same property — one to open
  // the frame, another to close it — disagree the moment the playhead is scrubbed
  // back into the first one's range: the later tween rewinds to its own start
  // value and, rendering second, wins. Scrolling back up mid-opening would snap
  // the frame full-bleed. A single tween per property cannot contradict itself.

  // The pan is small on purpose: it exists to keep half a page of held image from
  // reading as a freeze, not to be noticed. It also fixes the timeline's total
  // duration at 1, so the percentages below are literally progress values.
  tl.fromTo(frameEl.value, { yPercent: 0 }, { yPercent: -14, ease: 'none', duration: 1 }, 0)

  // The frame is never faded in: the section is still rising when progress
  // starts, so it enters from the bottom edge under its own steam.
  tl.to(
    maskEl.value,
    {
      keyframes: {
        '0%': { ...closed },
        '5%': { ...closed },
        '26%': { width: '100%', height: '100%', ease: 'power1.inOut' },
        '78%': { width: '100%', height: '100%' },
        '94%': { ...closed, ease: 'power1.inOut' },
        '100%': { ...closed },
        easeEach: 'none',
      },
      duration: 1,
    },
    0
  )

  tl.to(
    viewportEl.value,
    {
      keyframes: {
        '0%': { backgroundColor: '#fafafa' },
        '5%': { backgroundColor: '#fafafa' },
        '26%': { backgroundColor: '#000000' },
        '78%': { backgroundColor: '#000000' },
        '94%': { backgroundColor: '#fafafa' },
        '100%': { backgroundColor: '#fafafa' },
        easeEach: 'none',
      },
      duration: 1,
    },
    0
  )

  // The lines rise in from below, hold while the frame opens, and leave upward as
  // the page goes dark under them — once. They do not come back for the closing
  // frame: they are what the picture is introduced *by*, and a line you have
  // already read, returned to you at the end, reads as the section restarting
  // rather than finishing. The close is quieter for having nothing on it.
  //
  // The stagger is subtracted from the tween's own length so the *last* line
  // still lands exactly on progress 1, leaving the timeline a clean 1 long.
  const stagger = 0.014
  const span = 1 - stagger * Math.max(0, leadLines.length - 1)

  $gsap.set(leadLines, { yPercent: 110 })
  tl.to(
    leadLines,
    {
      keyframes: {
        '0%': { yPercent: 110 },
        '5%': { yPercent: 0, ease: 'power3.out' },
        '20%': { yPercent: 0 },
        '26%': { yPercent: -110, ease: 'power2.in' },
        '100%': { yPercent: -110 },
        easeEach: 'none',
      },
      duration: span,
      stagger,
    },
    0
  )
}
</script>

<template>
  <section
    v-if="image"
    ref="sectionEl"
    class="approach"
    :class="{ 'approach--still': still }"
  >
    <div ref="viewportEl" class="approach__viewport">
      <div ref="maskEl" class="approach__mask">
        <div ref="frameEl" class="approach__frame">
          <PixelImage
            :field="image"
            :imgix-params="imageParams"
            wrapper-class="block w-full h-full"
            class="w-full h-full object-cover"
          />
        </div>
      </div>

      <!-- Difference blending rather than an accent colour: it is already how the
           header stays legible over anything, it needs no palette this site does
           not have, and no crop can defeat it — the words invert against the page
           at either end and against the picture in between. -->
      <div v-if="leadTop.length" class="approach__lead approach__lead--top">
        <p v-for="(line, i) in leadTop" :key="i" class="approach__line">
          <span class="approach__line-inner">{{ line }}</span>
        </p>
      </div>

      <div v-if="leadBottom.length" class="approach__lead approach__lead--bottom">
        <p v-for="(line, i) in leadBottom" :key="i" class="approach__line">
          <span class="approach__line-inner">{{ line }}</span>
        </p>
      </div>
    </div>

    <!-- Sides alternate on their own: two statements read as a conversation
         across the frame rather than as a list down one edge. -->
    <div v-if="statements.length" class="approach__statements px-8 lg:px-24">
      <div
        v-for="(text, i) in statements"
        :key="i"
        class="approach__statement"
        :class="i % 2 === 1 ? 'is-end' : 'is-start'"
      >
        <p>{{ text }}</p>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* The pinned screen is 100vh, so the section spends (height - 100vh) of scroll
   pinned. --frame-w / --frame-h mirror FRAMES in the script so the first paint is
   already the closed frame rather than a full-bleed image that snaps shut. */
.approach {
  --frame-w: 24%;
  --frame-h: 58%;
  position: relative;
  height: 500vh;
  isolation: isolate;
}

.approach__viewport {
  position: sticky;
  top: 0;
  z-index: 1;
  height: 100vh;
  overflow: hidden;
  background-color: var(--main-white);
}

.approach__mask {
  position: absolute;
  top: 50%;
  left: 50%;
  width: var(--frame-w);
  height: var(--frame-h);
  overflow: hidden;
  transform: translate(-50%, -50%);
  /* The box is what resizes; nothing outside it needs to be re-laid out for that. */
  contain: layout paint;
}

/* Taller than its box so the picture has somewhere to travel while the section is
   pinned; object-cover centres it, so no horizontal offset is needed. */
.approach__frame {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 118%;
  will-change: transform;
}

.approach__lead {
  position: absolute;
  left: 50%;
  z-index: 2;
  width: max-content;
  max-width: 84vw;
  text-align: center;
  color: #fff;
  mix-blend-mode: difference;
  pointer-events: none;
  transform: translateX(-50%);
}

.approach__lead--top {
  top: 7%;
}

.approach__lead--bottom {
  bottom: 7%;
}

/* The mask each line slides out of. It is kept tight to the glyphs — the space
   between lines comes from the margin below, so the leading can be generous
   without the reveal starting from halfway down an empty box. */
.approach__line {
  display: block;
  overflow: hidden;
  padding-bottom: 0.14em;
  margin-bottom: -0.14em;
}

.approach__line + .approach__line {
  margin-top: 0.34em;
}

/* Sans, and no larger than the bio it follows: these are two spoken lines, not a
   title. The vh term keeps them off the frame on a short screen, where a purely
   vw-sized line would run into it. */
.approach__line-inner {
  display: block;
  font-family: var(--font-sans), sans-serif;
  font-weight: 300;
  font-size: clamp(1.25rem, min(3vw, 4.2vh), 2.375rem);
  line-height: 1.12;
  will-change: transform;
}

/* Placed where the picture is already full bleed: 200vh into a 500vh section is
   just after the frame reaches the edges, and the second statement clears the top
   again before it starts closing. */
.approach__statements {
  position: absolute;
  top: 200vh;
  left: 0;
  right: 0;
  z-index: 2;
  display: flex;
  flex-direction: column;
  pointer-events: none;
  margin-top: 16vh;
}

.approach__statement + .approach__statement {
  margin-top: 80vh;
}

.approach__statement p {
  color: #fff;
  mix-blend-mode: difference;
  font-family: var(--font-serif), serif;
  font-weight: 300;
  font-size: clamp(1.75rem, 3.4vw, 3rem);
  line-height: 1.15;
  max-width: 34ch;
}

@media (min-width: 1024px) {
  .approach__statement.is-end {
    align-self: flex-end;
  }
}

@media (min-width: 640px) and (max-width: 1023.98px) {
  .approach {
    --frame-w: 42%;
    --frame-h: 42%;
  }
}

@media (max-width: 639.98px) {
  .approach {
    --frame-w: 64%;
    --frame-h: 39%;
  }
}

/* Reduced motion: the same idea held still — one full-bleed picture with the two
   lines on it, the statements reading underneath instead of crossing it. */
.approach--still {
  height: auto;
}

.approach--still .approach__viewport {
  position: relative;
  background-color: #000;
}

.approach--still .approach__mask {
  width: 100%;
  height: 100%;
}

.approach--still .approach__statements {
  position: static;
  gap: 12vh;
  padding-top: 16vh;
  padding-bottom: 16vh;
}

.approach--still .approach__statement + .approach__statement {
  margin-top: 0;
}
</style>
