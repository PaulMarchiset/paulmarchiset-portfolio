import { createClient } from "@prismicio/client"
import { defineSitemapEventHandler } from "#imports"
import { albumsFromSlices } from "../../../app/utils/albums"

// The dynamic part of the sitemap: every project and every photo album, read
// from Prismic each time the sitemap is built (the sitemap module caches it for
// ten minutes). A project published or deleted in Prismic shows up in, or
// leaves, the sitemap without a new deploy.
export default defineSitemapEventHandler(async () => {
  const client = createClient("paulmarchiset-portfolio")

  const [projects, photo] = await Promise.all([
    client.getAllByType("project"),
    client.getSingle("photo"),
  ])

  const projectUrls = projects.map((doc) => ({
    loc: `/project/${doc.uid}`,
    lastmod: new Date(doc.last_publication_date).toISOString(),
    images: doc.data.meta_image?.url ? [{ loc: doc.data.meta_image.url }] : [],
  }))

  // One page per album, listing its photographs so they can surface in image
  // search.
  const lastmod = new Date(photo.last_publication_date).toISOString()
  const albumUrls = albumsFromSlices(photo.data.slices).map((album) => ({
    // Left raw: the sitemap module percent-encodes it (北海道の静寂 included).
    loc: `/photo/${album.slug}`,
    lastmod,
    images: album.photos
      .filter((p) => p.photo.url)
      .map((p) => ({ loc: p.photo.url!, title: p.name || album.name })),
  }))

  return [...projectUrls, ...albumUrls]
})
