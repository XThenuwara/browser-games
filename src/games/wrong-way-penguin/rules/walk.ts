import { FORKS, lane, laneHeading, type Route } from './land'
import { SOUL_IDS, alongWay, type SoulId, type SoulState } from './souls'
import { zoneAt } from './track'
import { FULL, newWorld, startTrek, type Goal, type World } from './world'

/** A walk as it was at the start of a stretch. The land comes out of the seed again. */
export type Walk = { v: 1; seed: number; mark: number; routes: Route[]; strength: number; gift: Goal | null; risen: number; souls: Partial<Record<SoulId, SoulState>>; eaten: number[] }
const KEY = 'wrong-way-penguin.walk'

export function noteWalk(w: World): Walk {
  return {
    v: 1, seed: w.seed, mark: w.mark, routes: [...w.routes], strength: Math.max(1, w.strength), gift: w.gift, risen: w.risen,
    souls: Object.fromEntries(w.track.souls.map((s) => [s.id, s.state])),
    eaten: w.track.fish.flatMap((f, i) => (f.eaten ? [i] : [])),
  }
}

export function resumeWalk(walk: Walk): World {
  const w = newWorld(walk.seed)
  startTrek(w, walk.gift)
  const { mark, strength, risen } = walk
  const routes = [...walk.routes]
  Object.assign(w, { mark, n: mark, routes, strength, risen, e: lane(mark, routes), heading: laneHeading(mark, routes), speed: 0, daze: 0, zone: zoneAt(mark, routes).id })
  for (const s of w.track.souls) s.state = walk.souls[s.id] ?? 'waiting'
  for (const i of walk.eaten) if (w.track.fish[i]) w.track.fish[i].eaten = true
  w.spotted = alongWay(w.track.souls, routes).filter((s) => s.n <= mark).length
  return w
}

/** Null for anything that no walk could have left behind. */
function check(raw: unknown): Walk | null {
  const r = raw as Partial<Walk> | null
  if (r?.v !== 1 || !Number.isSafeInteger(r.seed) || !Number.isFinite(r.mark) || !Array.isArray(r.routes) || !Array.isArray(r.eaten)) return null
  const mark = r.mark!
  // Every fork behind the mark is decided, none ahead of it.
  const behind = FORKS.filter((f) => f.n <= mark)
  if (behind.length !== r.routes.length || behind.some((f, i) => r.routes![i] !== f.left && r.routes![i] !== f.right)) return null
  if (zoneAt(mark, r.routes).from !== mark) return null
  if (!(r.strength! > 0 && r.strength! <= FULL * 1.3)) return null
  const states: unknown[] = ['waiting', 'helped', 'passed', 'robbed'] satisfies SoulState[]
  const souls = Object.fromEntries(SOUL_IDS.flatMap((id) => (states.includes(r.souls?.[id]) ? [[id, r.souls![id]]] : [])))
  return { v: 1, seed: r.seed!, mark, routes: r.routes, strength: r.strength!, gift: r.gift === 'sea' || r.gift === 'camp' ? r.gift : null, risen: Number.isSafeInteger(r.risen) ? r.risen! : 0, souls, eaten: r.eaten.filter((i) => Number.isSafeInteger(i)) }
}

export function readWalk(): Walk | null {
  try {
    return check(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  } catch {
    return null
  }
}

/** Null takes the walk away. False if this browser keeps nothing. */
export function writeWalk(walk: Walk | null) {
  try {
    if (walk) localStorage.setItem(KEY, JSON.stringify(walk))
    else localStorage.removeItem(KEY)
    return true
  } catch {
    return false
  }
}
