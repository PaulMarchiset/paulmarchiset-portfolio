import { isFilled } from "@prismicio/client"

// The order the projects are shown in, set by hand in Prismic: the "Project
// order" tab of the Homepage document is a list of projects that can be dragged
// into place. Both the homepage and the Works page sort through here, so they
// can never disagree.
//
// Projects missing from that list are not dropped — a new project shows up
// without anyone having to remember the list. They follow the listed ones,
// newest first.
export async function useProjectOrder() {
  const prismic = usePrismic()

  const { data: orderedIds } = await useAsyncData("project-order", async () => {
    // Only the list itself, not the homepage's slices. Prismic only parses a
    // graphQuery written over several lines — on one line it is rejected.
    const home = await prismic.client
      .getSingle("homepage", {
        graphQuery: `{
          homepage {
            project_order {
              project
            }
          }
        }`,
      })
      .catch((error) => {
        // Not fatal — the projects still show, newest first — but say so, or a
        // broken query passes for an empty list.
        console.warn("[useProjectOrder] could not read the project order:", error)
        return null
      })

    return (home?.data.project_order ?? [])
      .map((item) => (isFilled.contentRelationship(item.project) ? item.project.id : null))
      .filter((id): id is string => Boolean(id))
  })

  return function sortProjects<T extends { id: string; first_publication_date: string }>(projects: T[]): T[] {
    const rank = new Map((orderedIds.value ?? []).map((id, i) => [id, i]))

    return [...projects].sort((a, b) => {
      const ra = rank.get(a.id)
      const rb = rank.get(b.id)
      if (ra !== undefined && rb !== undefined) return ra - rb
      if (ra !== undefined) return -1
      if (rb !== undefined) return 1
      return b.first_publication_date.localeCompare(a.first_publication_date)
    })
  }
}
