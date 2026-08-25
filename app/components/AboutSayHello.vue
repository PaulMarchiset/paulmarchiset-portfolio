<script setup lang="ts">
import { ref, computed } from 'vue'
import { usePrismic } from '@prismicio/vue'

// The reason people do not write is the blank page, not the missing address —
// the footer has carried a "Copy Email" for a while and it asks you to invent an
// opening line on your own. So this hands you one: pick what it is about, and the
// mail opens with the subject and the first sentence already written.
//
// The address comes from the footer document, never from anywhere hardcoded, so
// there is one place to change it.

const prismic = usePrismic()

const { data: footer } = await useAsyncData('footer', () =>
  prismic.client.getSingle('footer')
)

const email = computed(() => (footer.value?.data as { mail?: string })?.mail ?? '')

const topics = ['a project', 'a collaboration', 'typography', 'something else']
const topic = ref<string | null>(null)

const href = computed(() => {
  if (!email.value || !topic.value) return null
  const subject = `Let's talk about ${topic.value}`
  const body = `Hi Paul,\n\nI'd like to talk about ${topic.value}.\n\n`
  return `mailto:${email.value}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
})
</script>

<template>
  <section class="py-24 lg:py-32 text-black">
    <div class="px-8 lg:px-24 flex flex-col items-center text-center gap-12">

      <!-- The sentence completes itself as you choose, so what you are about to
           send is legible before you send it. -->
      <p class="line font-serif font-light">
        Hi Paul, I'd like to talk about
        <span v-if="topic" class="chosen">{{ topic }}</span>
        <span v-else class="blank" aria-hidden="true" />
      </p>

      <div class="flex flex-wrap justify-center gap-3">
        <button
          v-for="option in topics"
          :key="option"
          type="button"
          class="topic text-lg leading-none font-light rounded-full border px-5 py-3"
          :class="{ 'is-chosen': topic === option }"
          @click="topic = topic === option ? null : option"
        >
          {{ option }}
        </button>
      </div>

      <!-- The pill is the site's outbound figure, and a mailto does leave the
           site, so it belongs here rather than on an internal link. -->
      <a
        v-if="href"
        :href="href"
        class="send group flex items-center gap-3 font-sans font-light text-xl"
      >
        Write this email <Arrow />
      </a>
      <p v-else class="font-sans font-light text-base opacity-40">
        Pick one and the email writes its own first line.
      </p>
    </div>
  </section>
</template>

<style scoped>
.line {
  font-size: clamp(1.75rem, 4vw, 3rem);
  line-height: 1.15;
  max-width: 21ch;
  text-align: left;
}

.chosen,
.blank {
  border-bottom: 1px solid currentColor;
  transition: opacity 0.3s cubic-bezier(0.83, 0, 0.29, 0.99);
}

/* Holds the width of the longest option so the sentence does not jump around as
   you try them. */
.blank {
  display: inline-block;
  width: 9ch;
  opacity: 0.25;
}

.topic {
  transition:
    background-color 0.3s cubic-bezier(0.83, 0, 0.29, 0.99),
    color 0.3s cubic-bezier(0.83, 0, 0.29, 0.99),
    opacity 0.3s cubic-bezier(0.83, 0, 0.29, 0.99);
  cursor: pointer;
}

.topic:hover {
  background-color: rgba(0, 0, 0, 0.06);
}

.topic.is-chosen {
  background-color: var(--main-black);
  color: var(--main-white);
}

.send {
  opacity: 0.75;
  transition: opacity 0.3s cubic-bezier(0.83, 0, 0.29, 0.99);
}

.send:hover {
  opacity: 1;
}

@media (prefers-reduced-motion: reduce) {
  .chosen,
  .blank,
  .topic,
  .send {
    transition: none;
  }
}
</style>
