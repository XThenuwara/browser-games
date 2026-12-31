import { FORKS, gorgeAside, lane, ridgeAside, smooth, trail, type Route } from './land'
import { THIN } from './plates'
import { SOUL_IDS, SOULS, type Soul } from './souls'

/** The way to the mountains: what lies where. Metres in the game, not the 70 km of the story. */
export const TREK = 900
export const KM = 70
/** How far from the trail somebody can stray. There is nothing out there. */
export const SIDE = 160

export type ZoneId = 'plain' | 'ice' | 'thin' | 'ridge' | 'storm' | 'slope' | 'gorge' | 'hills' | 'pass'
const ZONES: { id: ZoneId; from: number; via?: Route }[] = [
  { id: 'plain', from: 0 },
  { id: 'ice', from: 180, via: 'lake' },
  { id: 'ridge', from: 180, via: 'ridge' },
  { id: 'thin', from: 319, via: 'lake' },
  { id: 'storm', from: 400 },
  { id: 'slope', from: 596, via: 'slope' },
  { id: 'gorge', from: 596, via: 'gorge' },
  { id: 'hills', from: 706 },
  { id: 'pass', from: 830 },
]
/** The slope that breaks away. It starts once somebody is past `wake`, and stops at `to`. */
export const BREAK = { from: 600, wake: 608, to: 698 }
/** How far north the slope is gone at a place. The sides soon run ahead, so there is only one way: down the middle. */
export const brokenTo = (front: number, e: number, n: number) => (front ? Math.min(BREAK.to, front + 52 * smooth(2, 13, front - BREAK.from) * smooth(10, 24, Math.abs(e - trail(n)))) : 0)
export const zoneAt = (n: number, routes: Route[]) => ZONES.findLast((z) => n >= z.from && (!z.via || routes.includes(z.via))) ?? ZONES[0]!

/** Where the two people and their tent stand. */
export const PEOPLE = 72

export type Fish = { e: number; n: number; eaten: boolean }
export type Ridge = { e: number; n: number; r: number }
/** A long crack across the trail with one bridge of snow. A narrow one can also be crossed in a fast slide. */
export type Crack = { n: number; bridge: number; wide: boolean; middle: number; reach: number }
export const BRIDGE = 2.6
/** How far a crack runs to either side of the trail. */
export const CRACK = 34
export type Track = { souls: Soul[]; fish: Fish[]; ridges: Ridge[]; cracks: Crack[]; drops: Drop[] }
/** Loose ice high up in the gorge. It comes down once somebody is closer than `wake`. */
export type Drop = { e: number; n: number; wake: number }
/** Seconds it takes to come down, and how close to it is too close. */
export const DROPS = { time: 1.5, reach: 2 }

/** Seeded random numbers (mulberry32), so that a way can be walked again in a test. */
export function random(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

const MAIN: Route[] = ['lake', 'slope']

export function makeTrack(seed: number): Track {
  const rnd = random(seed)
  const souls = SOUL_IDS.map((id): Soul => {
    const n = SOULS[id].n
    const via = SOULS[id].via
    // On the ridge there is no room for a detour.
    if (via === 'ridge') return { id, n, via, e: trail(n) + ridgeAside(n) + (rnd() < 0.5 ? -3 : 3), state: 'waiting' }
    // Always a detour, never on the trail itself.
    return { via, id, n, e: trail(n) + (rnd() < 0.5 ? -1 : 1) * (12 + rnd() * 6), state: 'waiting' }
  })
  const cracks: Crack[] = []
  let aside = 0
  for (let n = 205; n < THIN.from - 8; n += 26 + rnd() * 8) {
    if (Math.abs(n - SOULS.seal.n) < 16) continue
    // Never further to the side than can be walked between two cracks.
    aside = clamp(aside + (rnd() * 2 - 1) * 11, -11, 11)
    cracks.push({ n, bridge: trail(n) + aside, wide: cracks.length % 3 === 2, middle: trail(n), reach: CRACK })
  }
  // Gaps in the ridge. The bridge is left standing at one edge.
  for (const n of [222, 258, 344, 380]) {
    const middle = trail(n) + ridgeAside(n)
    cracks.push({ n, bridge: middle + (rnd() < 0.5 ? -2.6 : 2.6), wide: n === 344, middle, reach: 11 })
  }
  const fish: Fish[] = []
  for (let n = 35; n < TREK - 30; n += 31 + rnd() * 9) {
    if (n > THIN.from - 4 && n < THIN.to + 2) continue
    const near = cracks.find((c) => c.reach === CRACK && Math.abs(c.n - n) < 6)
    const at = near ? near.n + 8 : n
    // On the slope nothing may lure anybody to the edge.
    const wide = zoneAt(at, MAIN).id === 'slope' ? 4 : 9
    fish.push({ e: trail(at) + (rnd() * 2 - 1) * wide, n: at, eaten: false })
  }
  // The other ways have their own.
  for (const [from, to, beside] of [[120, 472, ridgeAside], [528, 776, gorgeAside]] as const) {
    for (let n = from; n < to; n += 27 + rnd() * 7) {
      const at = cracks.some((c) => c.reach !== CRACK && Math.abs(c.n - n) < 5) ? n + 9 : n
      fish.push({ e: trail(at) + beside(at) + (rnd() * 2 - 1) * 3, n: at, eaten: false })
    }
  }
  // Something to eat after the ice, in the storm and before the climb.
  for (const n of [THIN.to + 9, 476, BREAK.to + 14]) fish.push({ e: trail(n) + (rnd() * 2 - 1) * 3, n, eaten: false })
  fish.sort((a, b) => a.n - b.n)
  const ridges: Ridge[] = []
  const gap = { plain: 34, ice: 34, thin: 10, ridge: 20, storm: 14, slope: 9, gorge: 20, hills: 12, pass: 26 }
  for (let n = 24; n < TREK - 12; n += gap[zoneAt(n, MAIN).id] * (0.7 + rnd() * 0.6)) {
    if (n > THIN.from - 8 && n < THIN.to + 6) continue
    const slope = zoneAt(n, MAIN).id === 'slope'
    const ridge = { e: trail(n) + (rnd() * 2 - 1) * (slope ? 15 : 26), n, r: slope ? 0.8 + rnd() * 0.7 : 1 + rnd() * 1.3 }
    const blocks = cracks.some((c) => Math.abs(c.n - n) < 9) || fish.some((f) => Math.hypot(f.e - ridge.e, f.n - n) < ridge.r + 2.5) || souls.some((s) => Math.hypot(s.e - ridge.e, s.n - n) < 7) || Math.abs(n - PEOPLE) < 8 || FORKS.some((f) => Math.abs(f.n - n) < 12)
    if (!blocks) ridges.push(ridge)
  }
  const drops: Drop[] = []
  for (let n = 616; n < 696; n += 3.6 + rnd() * 2.6) drops.push({ n, e: lane(n, ['gorge']) + (rnd() * 2 - 1) * (drops.length % 2 ? 6 : 2), wake: 6 + rnd() * 6 })
  return { drops, souls, fish, ridges, cracks }
}
