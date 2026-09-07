// The release history of a public GitHub repository, for the Specs slice.
//
// Fetched here rather than in the browser for two reasons. GitHub allows sixty
// anonymous requests an hour per address, and a portfolio that hits that limit
// on a busy day would show its tools as having no releases at all; one cached
// fetch an hour, served stale while it refreshes, keeps the page well inside
// it. And it keeps the shape of GitHub's answer out of the component: what
// goes back is exactly what the slice draws, nothing more.
//
// Set GITHUB_TOKEN in the environment to lift the limit to five thousand; it
// is optional, and the route works without it.

type GitHubRelease = {
  tag_name: string
  name: string | null
  body: string | null
  draft: boolean
  prerelease: boolean
  published_at: string | null
  html_url: string
}

type GitHubRepo = {
  html_url: string
  pushed_at: string
}

export type Release = {
  tag: string
  title: string
  date: string
  url: string
  prerelease: boolean
}

export type Releases = {
  repo: string
  url: string
  updatedAt: string | null
  total: number
  releases: Release[]
}

const REPO = /^[\w.-]+\/[\w.-]+$/

// Release names on GitHub default to the tag, which says nothing the tag does
// not. When that happens the first line of the notes is the title: "Hello,
// ready to Baguette?" says more about v1.4.0 than "v1.4.0" does. Long first
// lines are cut at the end of their first sentence, then hard-capped.
function titleOf(release: GitHubRelease): string {
  const name = (release.name ?? '').trim()
  if (name && name.toLowerCase() !== release.tag_name.toLowerCase()) return name

  const first =
    (release.body ?? '')
      .split('\n')
      .map((line) =>
        line
          .replace(/^#+\s*/, '')
          .replace(/[*_`]/g, '')
          .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
          .trim()
      )
      .find(Boolean) ?? ''

  if (!first) return release.tag_name
  if (first.length <= 72) return first

  // Too long for a row. A dash clause usually opens with the summary ("A patch
  // release fixing two visible bugs — wildly inaccurate…"), so keep the head
  // when it says enough on its own; otherwise the first sentence; and if that
  // is still too long, cut on a word.
  const head = first.split(/\s[—–]\s/)[0] ?? first
  if (head.length >= 24 && head.length <= 96) return head

  const sentence = first.split(/(?<=[.!?])\s/)[0] ?? first
  if (sentence.length <= 96) return sentence

  const cut = sentence.slice(0, 90)
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:]$/, '')}…`
}

export default defineCachedEventHandler(
  async (event): Promise<Releases> => {
    const repo = String(getQuery(event).repo ?? '').trim()
    if (!REPO.test(repo)) {
      throw createError({ statusCode: 400, statusMessage: 'repo must be owner/name' })
    }

    const headers: Record<string, string> = {
      'User-Agent': 'paulmarchiset.me',
      Accept: 'application/vnd.github+json',
    }
    if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`

    const base = `https://api.github.com/repos/${repo}`
    const [meta, list] = await Promise.all([
      $fetch<GitHubRepo>(base, { headers }),
      $fetch<GitHubRelease[]>(`${base}/releases`, { headers, query: { per_page: 100 } }),
    ])

    const releases = list
      .filter((release) => !release.draft && release.published_at)
      .map((release) => ({
        tag: release.tag_name,
        title: titleOf(release),
        date: release.published_at as string,
        url: release.html_url,
        prerelease: release.prerelease,
      }))

    return {
      repo,
      url: meta.html_url,
      updatedAt: meta.pushed_at ?? null,
      total: releases.length,
      releases,
    }
  },
  {
    maxAge: 60 * 60,
    swr: true,
    getKey: (event) => `releases:${String(getQuery(event).repo ?? '')}`,
  }
)
