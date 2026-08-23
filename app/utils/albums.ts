import type { ImageFieldImage } from "@prismicio/client"

// The photos page keeps every image in one repeatable field, with the album as a
// plain text value on each item. Albums are therefore derived, not stored — which
// is why the slug is computed here rather than read from Prismic. It also means
// renaming an album changes its URL; the day albums become their own document
// type, only this file has to change.

export type RawPhotoItem = {
  photo: ImageFieldImage
  name?: string | null
  date?: string | null
  album?: string | null
}

export type AlbumPhoto = {
  photo: ImageFieldImage
  name: string
  date: string
  /** width ÷ height. The layout is built entirely from this. */
  ratio: number
}

export type Album = {
  slug: string
  name: string
  photos: AlbumPhoto[]
  /** "2023" for a single year, "2023–2025" for a span. */
  span: string
  latestYear: number
  /** Total width when every photo is laid out at the same height, in units of
   *  that height. Drives how far a strip overruns the viewport. */
  width: number
}

export const slugifyAlbum = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")

export function groupAlbums(items: RawPhotoItem[] | null | undefined): Album[] {
  const byName = new Map<string, AlbumPhoto[]>()

  for (const item of items ?? []) {
    const name = (item.album ?? "").trim()
    const dims = item.photo?.dimensions
    if (!name || !dims?.width || !dims?.height) continue

    const list = byName.get(name) ?? []
    list.push({
      photo: item.photo,
      name: (item.name ?? "").trim(),
      date: (item.date ?? "").trim(),
      // Four decimals is far more precision than a layout needs, and it keeps
      // 0.6666666666666666 out of the markup on every photograph.
      ratio: Math.round((dims.width / dims.height) * 1e4) / 1e4,
    })
    byName.set(name, list)
  }

  const albums: Album[] = [...byName].map(([name, photos]) => {
    const years = [...new Set(photos.map((p) => p.date).filter(Boolean))].sort()
    return {
      slug: slugifyAlbum(name),
      name,
      photos,
      span: years.length > 1 ? `${years[0]}–${years[years.length - 1]}` : (years[0] ?? ""),
      latestYear: Number(years[years.length - 1]) || 0,
      width: photos.reduce((sum, p) => sum + p.ratio, 0),
    }
  })

  // Most recent first; the larger body of work wins a tie. Alphabetical order
  // would be arbitrary here — it is not a list to look things up in.
  return albums.sort((a, b) => b.latestYear - a.latestYear || b.width - a.width)
}

/**
 * Picks one photograph to stand for an album.
 *
 * The seed is drawn once per request and carried in the payload, so the server
 * and the browser choose the same photograph — picking on the client instead
 * would swap every cover a moment after the page appeared. Mixing the album
 * index into the hash keeps the seven picks from landing on the same position
 * in all seven albums.
 */
export function pickCover<T>(photos: T[], seed: number, index: number): T | undefined {
  if (!photos.length) return undefined
  const hash = Math.abs(Math.sin(seed * 12.9898 + index * 78.233) * 43758.5453) % 1
  return photos[Math.floor(hash * photos.length)]
}

/**
 * Width of an album cover on the index, from its orientation.
 *
 * Width rather than height, deliberately. Sizing every photograph to a common
 * height gives the page to whichever frame is widest — a panorama ends up five
 * times the area of a portrait for no editorial reason. Grading by orientation
 * keeps their presence comparable.
 */
export function coverWidth(ratio: number): string {
  const base = ratio >= 2.5 ? "52vw" : ratio >= 1.15 ? "38vw" : ratio <= 0.87 ? "24vw" : "30vw"
  return capHeight(base, ratio)
}

/** Same grading, at reading size, for the album page. */
export function plateWidth(ratio: number): string {
  const base = ratio >= 2.5 ? "100%" : ratio >= 1.15 ? "64%" : ratio <= 0.87 ? "34%" : "46%"
  return capHeight(base, ratio)
}

/**
 * Keeps a photograph within 95vh tall.
 *
 * Height cannot be capped directly without breaking the ratio, but height is
 * width ÷ ratio — so the width that lands exactly on 95vh is 95vh × ratio.
 * Taking the smaller of the two leaves landscapes untouched and stops portraits
 * from running just past the bottom of the screen, which is where they kept
 * ending up.
 */
function capHeight(base: string, ratio: number): string {
  return `min(${base}, calc(95vh * ${ratio}))`
}
