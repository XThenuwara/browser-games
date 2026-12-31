/** The shape of the land. Everything that stands, walks or slides asks here how high the ground is. */

/** The trail winds across the plain. People marked it with flags; it only happens to lead to the mountains. */
export const trail = (n: number) => 26 * Math.sin(n * 0.011) + 9 * Math.sin(n * 0.027)

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
export const smooth = (from: number, to: number, v: number) => {
  const t = clamp01((v - from) / (to - from))
  return t * t * (3 - 2 * t)
}

/** Where the trail splits, and what it splits into. Each other way leaves the trail and comes back to it. */
export type Route = 'lake' | 'ridge' | 'slope' | 'gorge'
export type Fork = { n: number; left: Route; right: Route }
export const FORKS: Fork[] = [
  { n: 106, left: 'lake', right: 'ridge' },
  { n: 514, left: 'gorge', right: 'slope' },
]
export const ridgeAside = (n: number) => 76 * smooth(106, 190, n) * (1 - smooth(396, 478, n))
export const gorgeAside = (n: number) => -78 * smooth(514, 600, n) * (1 - smooth(700, 782, n))
/** The middle of the chosen way. */
export const lane = (n: number, routes: Route[]) => trail(n) + (routes.includes('ridge') ? ridgeAside(n) : 0) + (routes.includes('gorge') ? gorgeAside(n) : 0)
export const laneHeading = (n: number, routes: Route[]) => Math.atan((lane(n + 1, routes) - lane(n - 1, routes)) / 2)
/** Half the width of the ridge, and of the floor of the gorge. */
export const CREST = 5.6
export const FLOOR = 7.5

/** Height along the trail: dunes, down to the frozen lake, over a saddle, a long slope down, and up to the pass. */
const PROFILE: [n: number, y: number][] = [
  [0, 0], [55, 5], [105, 1.5], [150, 3], [188, -4.4], [392, -4.4], [425, 1], [500, 17], [545, 14], [598, 21], [700, -1], [722, 0], [790, 20], [815, 21], [890, 44], [960, 34], [1060, 30],
]
function profile(n: number) {
  let i = PROFILE.findIndex((p) => p[0] > n)
  if (i === 0) return PROFILE[0]![1]
  if (i < 0) i = PROFILE.length - 1
  const [n0, y0] = PROFILE[i - 1]!
  const [n1, y1] = PROFILE[i]!
  return y0 + (y1 - y0) * smooth(n0, n1, n)
}

/** The surface of the frozen lake. */
export const LAKE = -3
/** Snow and rock, without the ice of the lake. */
export function land(e: number, n: number) {
  const aside = Math.abs(e - trail(n))
  const lake = smooth(165, 195, n) * (1 - smooth(385, 415, n))
  const waves = 0.9 * Math.sin(e * 0.045 + 1) * Math.cos(n * 0.052) + 0.6 * Math.sin(e * 0.021 - n * 0.031)
  // Broad hills away from the trail; around the lake its banks.
  const hills = aside < 26 ? 0 : 24 * (0.5 + 0.5 * Math.sin(e * 0.027 + 2) * Math.cos(n * 0.021 + Math.sin(e * 0.011) * 1.5)) * smooth(26, 130, aside)
  const level = profile(n)
  let y = level + waves * (1 - lake) + hills * (1 - lake * 0.4) + lake * 7 * smooth(42, 62, aside)
  const toRidge = ridgeAside(n)
  if (toRidge > 0.5) {
    // A crest high above the lake, falling off on both sides.
    const off = Math.abs(e - trail(n) - toRidge)
    const high = smooth(122, 198, n) * (1 - smooth(388, 452, n))
    const crest = level + (16 + 2 * Math.sin(n * 0.07) - level) * high
    y += (crest - y) * (1 - smooth(CREST, 19, off)) * smooth(0.5, 20, toRidge)
  }
  const toGorge = -gorgeAside(n)
  if (toGorge > 0.5) {
    // A cut between two walls of ice.
    const off = Math.abs(e - trail(n) + toGorge)
    const deep = smooth(578, 606, n) * (1 - smooth(692, 716, n))
    const wall = 30 * deep * smooth(FLOOR, 17, off) * (1 - smooth(34, 62, off))
    y += (level - y) * (1 - smooth(FLOOR, 24, off)) * smooth(0.5, 20, toGorge)
    y = Math.max(y, level + wall)
  }
  return y
}
const nearLake = (n: number) => n > 160 && n < 420
export const onLake = (e: number, n: number) => nearLake(n) && land(e, n) < LAKE
/** What the feet stand on. */
export const ground = (e: number, n: number) => (nearLake(n) ? Math.max(LAKE, land(e, n)) : land(e, n))

/** Rise per metre when walking that way. */
export function slopeAt(e: number, n: number, heading: number) {
  const de = Math.sin(heading)
  const dn = Math.cos(heading)
  return (ground(e + de, n + dn) - ground(e - de, n - dn)) / 2
}
