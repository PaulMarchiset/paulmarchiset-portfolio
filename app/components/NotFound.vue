<script setup lang="ts">
// The site's "page not found". Pages render it themselves and it sends the 404
// status, instead of throwing an error for error.vue: rendering an error page on
// the server fails here (Pinia's payload step trips over Nitro's error object
// and turns every 404 into a 500). Search engines get a real 404, so they drop
// the address; visitors are still taken back to the homepage after a moment.
const event = useRequestEvent()
if (event) setResponseStatus(event, 404, "Page not found")

useSeoMeta({
  title: "Page not found - Paul Marchiset",
  robots: "noindex",
})

const REDIRECT_AFTER = 5000

// The name keeps rewriting itself, the same way the job titles do on the
// contact page: first into a jumble of its own letters, then back into the
// name, which always comes out with two letters the wrong way round.
const NAME = "PAUL MARCHISET"
const FIRST_TRY = { text: "PAUL MARCHIEST", at: 11 }
const SPACE = NAME.indexOf(" ")

// The name with one pair of neighbouring letters swapped. Never the space,
// never two identical letters (the A's), never next to the previous mistake.
function misspelled(previous: { at: number }) {
  for (;;) {
    const chars = [...NAME]
    const at = Math.floor(Math.random() * (chars.length - 1))
    const a = chars[at]!, b = chars[at + 1]!
    if (a === " " || b === " " || a === b) continue
    if (Math.abs(at - previous.at) <= 1) continue
    chars[at] = b
    chars[at + 1] = a
    return { text: chars.join(""), at }
  }
}

// Its letters shuffled so that none is left where it belongs (the space
// stays put). Halfway through a rewrite, part of the line is always jumbled,
// so the name can never read right, even for an instant.
function jumbled() {
  const pool = [...NAME].filter((c) => c !== " ")
  for (;;) {
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[pool[i], pool[j]] = [pool[j]!, pool[i]!]
    }
    const chars = [...pool]
    chars.splice(SPACE, 0, " ")
    if (chars.every((c, i) => c === " " || c !== NAME[i])) return chars.join("")
  }
}

const { $gsap } = useNuxtApp()
// One element per line, rewritten together: the first name, then the last.
const lineEls = ref<HTMLElement[]>([])
const lines = (text: string) => text.split(" ")
let timer: ReturnType<typeof setTimeout> | undefined
let redirectTimer: ReturnType<typeof setTimeout> | undefined

onMounted(() => {
  redirectTimer = setTimeout(() => navigateTo("/"), REDIRECT_AFTER)
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
  let current = FIRST_TRY
  const rewrite = () => {
    if (lineEls.value.length < 2) return
    current = misspelled(current)
    const jumble = lines(jumbled())
    const target = lines(current.text)
    const timeline = $gsap.timeline()
    lineEls.value.forEach((el, i) => {
      timeline.to(el, { duration: 0.8, text: jumble[i], ease: "power2.out" }, 0)
      timeline.to(el, { duration: 0.8, text: target[i], ease: "power2.out" }, 0.95)
    })
    timer = setTimeout(rewrite, 3000)
  }
  timer = setTimeout(rewrite, 700)
})

onBeforeUnmount(() => {
  clearTimeout(timer)
  clearTimeout(redirectTimer)
  $gsap.killTweensOf(lineEls.value)
})
</script>

<template>
  <main class="min-h-svh flex flex-col justify-end gap-8 px-8 lg:px-24 pt-40 pb-12 lg:pb-16 bg-(--main-white) text-black">
    <!-- A poster: the name huge at the bottom left, like the project titles,
         and one line underneath. One root element, so pages can swap it in. -->
    <div role="img" aria-label="Paul Marchiset">
      <p aria-hidden="true" class="name font-title uppercase font-stretch-condensed font-semibold">
        <span v-for="(line, i) in lines(FIRST_TRY.text)" :key="i"
          :ref="(el) => { if (el) lineEls[i] = el as HTMLElement }" class="block whitespace-nowrap">{{ line }}</span>
      </p>
    </div>

    <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-lg lg:text-2xl font-sans font-light">
      <span>404</span>
      <span aria-hidden="true">·</span>
      <h1 class="font-light">This page doesn't exist</h1>
      <!-- On a phone the link wraps to its own line: no dot left dangling. -->
      <span aria-hidden="true" class="hidden sm:inline">·</span>
      <NuxtLink to="/" class="home-link font-medium basis-full sm:basis-auto">Back home</NuxtLink>
    </div>
  </main>
</template>

<style scoped>
.name {
  line-height: 0.85;
  font-size: clamp(2.5rem, 16vw, 10rem);
}

/* The same underline as the e-mail address on the contact page. */
.home-link {
  position: relative;
  display: inline-block;
}

.home-link::after {
  content: "";
  position: absolute;
  width: 100%;
  height: 1.5px;
  bottom: 0;
  left: 0;
  background-color: black;
  transform: scaleX(0);
  transform-origin: bottom right;
  transition: transform 0.5s cubic-bezier(0.83, 0, 0.29, 0.99);
}

.home-link:hover::after {
  transform: scaleX(1);
  transform-origin: bottom left;
}
</style>
