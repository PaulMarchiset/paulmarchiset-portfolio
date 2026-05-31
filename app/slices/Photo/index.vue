<script setup lang="ts">
import type { Content } from "@prismicio/client";

// The array passed to `getSliceComponentProps` is purely optional.
// Consider it as a visual hint for you when templating your slice.
const props = defineProps(
  getSliceComponentProps<Content.PhotoSlice>([
    "slice",
    "index",
    "slices",
    "context",
  ]),
);
// Get the photo array from the custom "onephoto" field
const photos = ref(props.slice.primary.onephoto ?? [])

const selectedAlbum = ref<string | null>(null)

// Compute album counts
type AlbumMap = Record<string, number>
const albumCounts = computed(() => {
  const counts: AlbumMap = {}
  photos.value.forEach((photo) => {
    const album = photo.album?.trim()
    if (album) counts[album] = (counts[album] || 0) + 1
  })
  return counts
})

const allAlbums = computed(() => Object.keys(albumCounts.value).sort())

const filteredPhotos = computed(() => {
  if (!selectedAlbum.value) return photos.value
  return photos.value.filter(
    (photo) => photo.album?.trim() === selectedAlbum.value
  )
})

// Desktop shows the inline em-dash list; mobile collapses it into a dropdown.
const isAlbumMenuOpen = ref(false)
const selectAlbum = (album: string) => {
  selectedAlbum.value = album
  isAlbumMenuOpen.value = false
}

const route = useRoute()

onMounted(() => {
  // Honour an album passed via the URL (e.g. linked from the homepage strip),
  // otherwise fall back to a random album.
  const queryAlbum = typeof route.query.album === 'string' ? route.query.album : null

  if (queryAlbum && allAlbums.value.includes(queryAlbum)) {
    selectedAlbum.value = queryAlbum
  } else if (!selectedAlbum.value && allAlbums.value.length > 0) {
    const randomAlbum = allAlbums.value[Math.floor(Math.random() * allAlbums.value.length)]
    selectedAlbum.value = randomAlbum ?? null
  }
})
</script>

<template>
  <section class="p-8 lg:p-12 flex flex-col gap-16 lg:gap-24 bg-(--main-white) text-black">
    <!-- Editorial masthead: active album as the title, switcher alongside it -->
    <header class="flex flex-col gap-8 lg:flex-row lg:items-baseline lg:justify-between">
      <!-- Title: plain on desktop, doubles as the dropdown trigger on mobile -->
      <div class="relative lg:contents">
        <button
          type="button"
          class="flex items-center gap-3 lg:pointer-events-none"
          :aria-expanded="isAlbumMenuOpen"
          aria-label="Filter by album"
          @click="isAlbumMenuOpen = !isAlbumMenuOpen">
          <h2 class="font-serif font-light text-5xl lg:text-6xl leading-(--leading-title) capitalize shrink-0">
            {{ selectedAlbum }}
          </h2>
          <svg
            class="album-chevron lg:hidden w-5 h-5 transition-transform duration-300 ease-out shrink-0"
            :class="{ 'rotate-180': isAlbumMenuOpen }"
            viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M6 9l6 6 6-6" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>

        <!-- Mobile dropdown -->
        <div v-show="isAlbumMenuOpen" class="lg:hidden fixed inset-0 z-20" @click="isAlbumMenuOpen = false" />
        <Transition name="album-menu">
          <div
            v-show="isAlbumMenuOpen"
            class="album-menu lg:hidden absolute top-full left-0 z-30 mt-4 flex flex-col items-start gap-3 bg-(--main-white) text-2xl font-light">
            <button
              v-for="album in allAlbums"
              :key="album"
              :data-active="selectedAlbum === album"
              class="w-fit capitalize text-left"
              @click="selectAlbum(album)">
              {{ album }}
            </button>
          </div>
        </Transition>
      </div>

      <!-- Desktop inline switcher -->
      <div
        class="album-strip hidden lg:flex flex-wrap justify-end items-center gap-x-2 font-light text-3xl max-w-[55%]">
        <template v-for="(album, index) in allAlbums" :key="album">
          <button
            :data-active="selectedAlbum === album"
            class="shrink-0 whitespace-nowrap capitalize"
            @click="selectAlbum(album)">
            {{ album }}
          </button>
          <span v-if="index < allAlbums.length - 1" class="shrink-0 mx-1 select-none">—</span>
        </template>
      </div>
    </header>

    <div class="flex flex-col gap-6 items-center">
      <div v-for="(photoItem, idx) in filteredPhotos" :key="idx" class="mb-16 text-base capitalize font-light">
        <!-- <div
        v-if="photoItem.photo?.dimensions?.height && photoItem.photo?.dimensions?.width && (photoItem.photo.dimensions.height > photoItem.photo.dimensions.width) || (photoItem.photo.dimensions.height === photoItem.photo.dimensions.width)"
        class="flex items-center justify-center uppercase w-full gap-4">
        <p class="hidden md:block w-1/8 text-right">{{ photoItem.name }}</p>
        <div class="flex justify-center">
          <PrismicImage :field="photoItem.photo" class="max-h-[110vh] max-w-full object-contain" />
        </div>
        <p class="hidden md:block w-1/8 text-left">{{ photoItem.date }}</p>
      </div>
      
      
      <div v-else class="flex flex-col items-center gap-2">
        <p class=" hidden md:block text-center">{{ photoItem.name }}</p>
        <PrismicImage :field="photoItem.photo" class="max-h-[110vh] max-w-full object-contain" />
        <p class=" hidden md:block text-center">{{ photoItem.date }}</p>
      </div> -->
        <div class="flex flex-col items-center gap-2">
          <PrismicImage :field="photoItem.photo" class="max-h-[95vh] max-w-full object-contain" />
          <p class="text-center opacity-65">{{ photoItem.name }}, {{ photoItem.date }}</p>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* Album switcher: the active album is bold, the rest dimmed; hovering the list
   previews another choice (active dims while you point at a neighbour). */
.album-strip button {
  opacity: 0.4;
  transition: opacity 0.2s ease;
}

.album-strip button[data-active="true"] {
  opacity: 1;
}

.album-strip span {
  opacity: 0.4;
}

.album-strip:hover button:not(:hover) {
  opacity: 0.4;
}

.album-strip:hover button:hover {
  opacity: 1;
  cursor: pointer;
}

/* Mobile dropdown options: active is bold, the rest dimmed */
.album-menu button {
  opacity: 0.4;
  transition: opacity 0.2s ease;
}

.album-menu button[data-active="true"] {
  opacity: 1;
}

/* Dropdown open / close */
.album-menu-enter-active,
.album-menu-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.album-menu-enter-from,
.album-menu-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}
</style>
