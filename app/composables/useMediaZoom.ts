import { computed, ref, shallowRef } from "vue"
import type { ImageFieldImage } from "@prismicio/client"

// The state behind the full-screen viewer.
//
// It is module-scoped rather than provided, for the same reason `useLenisInstance`
// is: the overlay is mounted once in the default layout, far above the slices and
// pages that own the media, and neither side can inject the other.
//
// Every <ZoomMedia> registers itself here on mount and drops out on unmount, so
// the registry only ever holds what is currently on the page. A `group` is what
// turns a run of registrations into a series you can walk with the arrows — an
// album, typically. Media with no group opens alone.

export type ZoomItem = {
  group: string | null
  /** The wrapper element, used to find the media and its box on screen. */
  el: HTMLElement
  image: ImageFieldImage | null
  /** A video URL, for media that isn't an image. */
  video: string | null
  caption: string | null
  /** width ÷ height, when the call site already knows it. */
  ratio: number | null
  alt: string | null
}

const registry = shallowRef<ZoomItem[]>([])
const series = shallowRef<ZoomItem[]>([])
const index = ref(0)
const isOpen = ref(false)

// Registration order follows mount order, which for a v-for is document order —
// but a page that mixes a v-for with standalone media, or that adds one later,
// would break that assumption silently. Sorting at open time costs nothing and
// removes the assumption.
const byDocumentOrder = (a: ZoomItem, b: ZoomItem) =>
  a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1

export const useMediaZoom = () => {
  const register = (item: ZoomItem) => {
    registry.value = [...registry.value, item]
    return () => {
      registry.value = registry.value.filter((entry) => entry !== item)
    }
  }

  const open = (item: ZoomItem) => {
    const list = item.group
      ? registry.value.filter((entry) => entry.group === item.group).sort(byDocumentOrder)
      : [item]

    series.value = list
    index.value = Math.max(0, list.indexOf(item))
    isOpen.value = true
  }

  // The series holds element references, so it is dropped rather than left
  // pointing at a page that may since have been navigated away from.
  const close = () => {
    isOpen.value = false
    series.value = []
    index.value = 0
  }

  // Wraps, so the end of an album returns to its first photograph rather than
  // dead-ending — the same choice the "next album" link makes.
  const go = (delta: number) => {
    const count = series.value.length
    if (count < 2) return
    index.value = (index.value + delta + count) % count
  }

  return {
    isOpen,
    index,
    series,
    current: computed(() => series.value[index.value] ?? null),
    register,
    open,
    close,
    go,
  }
}
