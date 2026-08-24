import { defineStore } from 'pinia'
import { ref } from 'vue'

// Remembers which projects have already been seen in this browsing session, so
// the endless scroll never sends you back where you just came from.
//
// The point of the chain is that A leads to B leads to C. A plain random draw
// that only excludes the current project would happily produce A → B → A, which
// makes the whole thing feel broken rather than endless.
//
// This lives in memory only: a reload starts a fresh chain, which is the right
// behaviour — the history is about the current run, not about the visitor.
export const useProjectHistoryStore = defineStore('projectHistory', () => {
  const visited = ref<string[]>([])

  const visit = (uid: string) => {
    if (!uid || visited.value.includes(uid)) return
    visited.value.push(uid)
  }

  /**
   * Picks the next project: an unseen one where possible.
   *
   * Once every project has been seen the history is cut back to the current one,
   * so the chain keeps running instead of dead-ending. That is what makes it
   * "almost infinite" — it recycles rather than stopping.
   */
  const pickNext = (uids: string[], current: string): string | null => {
    const candidates = uids.filter((uid) => uid !== current)
    if (!candidates.length) return null

    let unseen = candidates.filter((uid) => !visited.value.includes(uid))
    if (!unseen.length) {
      visited.value = [current]
      unseen = candidates
    }

    // Only ever called from the client, so a plain draw is fine here — the
    // server-rendered fallback is the one that needs a carried seed.
    return unseen[Math.floor(Math.random() * unseen.length)] ?? unseen[0] ?? null
  }

  return { visited, visit, pickNext }
})
