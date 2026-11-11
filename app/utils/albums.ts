import type { ImageFieldImage } from "@prismicio/client"

// The albums are the Album slices of the "photo" document: one block per album,
// holding its name and its photos. Albums show in the order of the blocks, and
// photos in the order inside each block, both set by dragging in Prismic.
//
// The slug is computed from the album name, so renaming an album changes its URL.
// Everything that needs the albums goes through `albumsFromSlices`.

type RawPhotoItem = {
  photo: ImageFieldImage
  name?: string | null
  date?: string | null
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

// Latin accents are dropped ("Espace mus\u00e9al" \u2192 espace-museal), but letters from
// any script are kept: an album named in Japanese would otherwise slugify to
// nothing at all. Recomposing (NFC) after stripping the accents keeps a kana's
// voicing mark attached to it instead of discarding it as punctuation.
export const slugifyAlbum = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")

type SliceLike = { slice_type: string; primary?: unknown }

type AlbumSlicePrimary = {
  name?: string | null
  photos?: RawPhotoItem[]
}

function toAlbumPhoto(item: RawPhotoItem): AlbumPhoto | null {
  const dims = item.photo?.dimensions
  if (!dims?.width || !dims?.height) return null
  return {
    photo: item.photo,
    name: (item.name ?? "").trim(),
    date: (item.date ?? "").trim(),
    // Four decimals is far more precision than a layout needs, and it keeps
    // 0.6666666666666666 out of the markup on every photograph.
    ratio: Math.round((dims.width / dims.height) * 1e4) / 1e4,
  }
}

function makeAlbum(name: string, photos: AlbumPhoto[]): Album {
  const years = [...new Set(photos.map((p) => p.date).filter(Boolean))].sort()
  return {
    slug: slugifyAlbum(name),
    name,
    photos,
    span: years.length > 1 ? `${years[0]}–${years[years.length - 1]}` : (years[0] ?? ""),
    latestYear: Number(years[years.length - 1]) || 0,
    width: photos.reduce((sum, p) => sum + p.ratio, 0),
  }
}

export function albumsFromSlices(slices: SliceLike[] | null | undefined): Album[] {
  // Two blocks with the same name would claim the same URL, so they merge into
  // one album, at the position of the first.
  const blocks = new Map<string, { name: string; photos: AlbumPhoto[] }>()

  for (const slice of slices ?? []) {
    if (slice.slice_type !== "album") continue
    const primary = (slice.primary ?? {}) as AlbumSlicePrimary
    const name = (primary.name ?? "").trim()
    if (!name) continue

    const slug = slugifyAlbum(name)
    const entry = blocks.get(slug) ?? { name, photos: [] }
    for (const item of primary.photos ?? []) {
      const photo = toAlbumPhoto(item)
      if (photo) entry.photos.push(photo)
    }
    blocks.set(slug, entry)
  }

  // An album without photos yet stays off the site.
  return [...blocks.values()]
    .filter((a) => a.photos.length)
    .map((a) => makeAlbum(a.name, a.photos))
}

// ── Structured data ──────────────────────────────────────────────────────────
// Shared by /photo and /photo/[album]. Each photograph is credited to the same
// Person the home page declares (same @id), which is what lets search engines
// and AI answers attribute the photographs to Paul rather than to the site.

export const SITE_URL = "https://paulmarchiset.me"
const PERSON = { "@type": "Person", "@id": `${SITE_URL}/#person`, name: "Paul Marchiset" }

/** The album's address, percent-encoded so a Japanese name stays a valid URL. */
export const albumUrl = (album: Album) => `${SITE_URL}/photo/${encodeURIComponent(album.slug)}`

export function photoJsonLd(photo: AlbumPhoto, album: Album) {
  return {
    "@type": "ImageObject",
    contentUrl: photo.photo.url,
    name: photo.name || album.name,
    ...(photo.photo.alt ? { description: photo.photo.alt } : {}),
    // Always present: toAlbumPhoto drops any photo without dimensions.
    width: photo.photo.dimensions?.width,
    height: photo.photo.dimensions?.height,
    ...(photo.date ? { dateCreated: photo.date } : {}),
    creator: PERSON,
    creditText: "Paul Marchiset",
    copyrightHolder: PERSON,
    copyrightNotice: `© ${photo.date || new Date().getFullYear()} Paul Marchiset`,
  }
}

export function albumJsonLd(album: Album, description: string) {
  const url = albumUrl(album)
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "ImageGallery",
        "@id": `${url}#gallery`,
        url,
        name: album.name,
        description,
        author: PERSON,
        isPartOf: { "@type": "CollectionPage", "@id": `${SITE_URL}/photo`, url: `${SITE_URL}/photo` },
        image: album.photos.map((p) => photoJsonLd(p, album)),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
          { "@type": "ListItem", position: 2, name: "Photos", item: `${SITE_URL}/photo` },
          { "@type": "ListItem", position: 3, name: album.name, item: url },
        ],
      },
    ],
  }
}

export function photoIndexJsonLd(albums: Album[], name: string, description: string) {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${SITE_URL}/photo`,
    url: `${SITE_URL}/photo`,
    name,
    description,
    author: PERSON,
    isPartOf: { "@type": "WebSite", name: "Paul Marchiset", url: `${SITE_URL}/` },
    hasPart: albums.map((album) => ({
      "@type": "ImageGallery",
      "@id": `${albumUrl(album)}#gallery`,
      url: albumUrl(album),
      name: album.name,
      numberOfItems: album.photos.length,
      ...(album.photos[0] ? { image: album.photos[0].photo.url } : {}),
    })),
  }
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
