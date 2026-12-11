const KEY = 'cadence.problems.filters'

export type ProblemFilters = { step: string; topic: string; status: string; conf: string; due: string }

/** Filters pinned on the Problems page, or null when nothing is pinned. Kept in this browser only. */
export function loadPinnedFilters(): ProblemFilters | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const v = JSON.parse(raw) as Partial<ProblemFilters>
    return {
      step: v.step ?? 'all',
      topic: v.topic ?? 'all',
      status: v.status ?? 'all',
      conf: v.conf ?? 'all',
      due: v.due ?? 'all',
    }
  } catch {
    return null
  }
}

export function savePinnedFilters(f: ProblemFilters | null) {
  try {
    if (f) localStorage.setItem(KEY, JSON.stringify(f))
    else localStorage.removeItem(KEY)
  } catch {
    // storage full or blocked: pinning just does not persist
  }
}
