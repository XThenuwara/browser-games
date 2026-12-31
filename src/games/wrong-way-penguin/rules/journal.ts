import type { Ending } from './world'

/** What stays in the browser between visits. */
export type Journal = { found: Exclude<Ending, 'snow'>[]; bestKm: number; muted: boolean }
const KEY = 'wrong-way-penguin'
export const ENDINGS = ['sea', 'camp', 'kind', 'cold'] as const

export function readJournal(): Journal {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Journal> | null
    return {
      found: ENDINGS.filter((e) => Array.isArray(raw?.found) && raw.found.includes(e)),
      bestKm: Number.isFinite(raw?.bestKm) ? Math.min(70, Math.max(0, raw!.bestKm!)) : 0,
      muted: raw?.muted === true,
    }
  } catch {
    return { found: [], bestKm: 0, muted: false }
  }
}

/** False if this browser keeps nothing. */
export function writeJournal(j: Journal) {
  try {
    localStorage.setItem(KEY, JSON.stringify(j))
    return true
  } catch {
    return false
  }
}
