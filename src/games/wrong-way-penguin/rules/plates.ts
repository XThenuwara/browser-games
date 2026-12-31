import { onLake, trail } from './land'

/** The thin end of the lake: loose six-sided plates that break under whoever stands on them. */
export const THIN = { from: 326, to: 382 }
/** From the middle of a plate to its corners. */
export const PLATE = 2.3
export type Kind = 'thick' | 'thin' | 'hole'
/** Seconds a plate holds from the first step on. */
const HOLDS: Record<Kind, number> = { thick: 2.4, thin: 0.85, hole: 0 }

const W = PLATE * Math.sqrt(3)
const H = PLATE * 1.5
export const middle = (q: number, r: number) => ({ e: W * (q + r / 2), n: THIN.from + H * r })

/** The plate at a place, as column and row of a honeycomb. */
export function plateAt(e: number, n: number): [q: number, r: number] {
  const r = (n - THIN.from) / H
  const q = e / W - r / 2
  let [x, z] = [Math.round(q), Math.round(r)]
  const y = Math.round(-q - r)
  const [dx, dy, dz] = [Math.abs(x - q), Math.abs(y + q + r), Math.abs(z - r)]
  if (dx > dy && dx > dz) x = -y - z
  else if (dz >= dy) z = -x - y
  // No minus zero: it would be a different plate to whoever compares.
  return [x + 0, z + 0]
}

function hash(seed: number, q: number, r: number) {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(q + 512, 0xc2b2ae35) ^ Math.imul(r + 512, 0x27d4eb2f)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39)
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}
const ROWS = Math.ceil((THIN.to - THIN.from) / H) + 1
let known = { seed: NaN, way: [] as number[] }
/** One way across that always holds: its column in every row. It keeps near the trail but never runs straight. */
function wayAcross(seed: number) {
  if (known.seed === seed) return known.way
  const way = [plateAt(trail(THIN.from), THIN.from)[0]]
  for (let r = 1; r <= ROWS; r++) {
    const q = way[r - 1]!
    const off = middle(q, r - 1).e - trail(THIN.from + H * r)
    // The two plates ahead lie half a plate to the right (same column) and to the left (one less).
    way.push(hash(seed, r, 77) < 0.5 - off * 0.05 ? q : q - 1)
  }
  known = { seed, way }
  return way
}
export function kindOf(seed: number, q: number, r: number): Kind {
  // Whoever arrives gets a moment to look.
  if (r < 1) return 'thick'
  if (wayAcross(seed)[r] === q) return 'thick'
  const v = hash(seed, q, r)
  return v < 0.13 ? 'hole' : v < 0.42 ? 'thin' : 'thick'
}

/** Seconds since the first step on each plate, by its name. */
export type Plates = Map<string, number>
export const nameOf = (q: number, r: number) => `${q},${r}`
export const isPlated = (e: number, n: number) => n >= THIN.from && n <= THIN.to && onLake(e, n)
export const isBroken = (plates: Plates, seed: number, q: number, r: number) => {
  const kind = kindOf(seed, q, r)
  return kind === 'hole' || (plates.get(nameOf(q, r)) ?? 0) > HOLDS[kind]
}
/** 0 untouched to 1 broken. */
export const wear = (plates: Plates, seed: number, q: number, r: number) => {
  const kind = kindOf(seed, q, r)
  return kind === 'hole' ? 1 : Math.min(1, (plates.get(nameOf(q, r)) ?? 0) / HOLDS[kind])
}
