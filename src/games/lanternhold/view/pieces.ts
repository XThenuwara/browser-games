import { ball, hash, mid, mixHex, moved, path, sheet, sideways, slab, tilted, tube, turned, type Box, type Profile } from './voxels'

/** Parts that several models share. x and z are the middle of a piece, y its lower end. Doors and windows look along +z. */

export const IRON = 0x4a4c58
export const TIMBER = 0x6b4a30
export const DARK = 0x4a3222
const FIRE = 0xff8a1e

const FLAME: Profile = [[0.3, 0], [0.86, 0.16], [1, 0.32], [0.72, 0.6], [0.28, 0.86], [0, 1]]
export const flame = (x: number, y: number, z: number, w = 0.2, h = 0.34, c = FIRE): Box[] => [
  turned(x, y, z, w, h, w, c, FLAME, { glow: true }),
  turned(x + w * 0.34, y, z + w * 0.2, w * 0.6, h * 0.62, w * 0.6, mixHex(c, 0xffe07a, 0.55), FLAME, { glow: true, tilt: [0, 0, -0.2] }),
  turned(x - w * 0.3, y, z + w * 0.3, w * 0.5, h * 0.5, w * 0.5, mixHex(c, 0xffe07a, 0.35), FLAME, { glow: true, tilt: [0, 0, 0.24] }),
]
export const torch = (x: number, y: number, z: number, h = 0.42): Box[] => [
  path([[x, y, z, 0.035], [x, y + h, z, 0.05]], DARK),
  turned(x, y + h - 0.05, z, 0.2, 0.12, 0.2, IRON, [[0.4, 0], [0.8, 0.4], [1, 1]]), ...flame(x, y + h + 0.03, z),
]
/** A small lamp: glass, foot, hat and ring. */
export const lamp = (x: number, y: number, z: number, w = 0.2, c = 0xffb648): Box[] => [
  tube(x, y, z, w * 0.9, w * 0.2, w * 0.9, IRON), turned(x, y + w * 0.18, z, w * 0.84, w * 1.02, w * 0.84, c, [[0.7, 0], [1, 0.3], [0.94, 0.7], [0.6, 1]], { glow: true }),
  turned(x, y + w * 1.14, z, w * 1.1, w * 0.5, w * 1.1, IRON, [[1, 0], [0.5, 0.45], [0.14, 1]]),
]
export const barrel = (x: number, y: number, z: number, w = 0.34, h = 0.44, c = 0x80563a): Box[] => [
  turned(x, y, z, w, h, w, c, [[0.78, 0], [0.94, 0.22], [1, 0.5], [0.94, 0.78], [0.78, 1]]),
  ...[0.16, 0.74].map((t) => tube(x, y + h * t, z, w * 0.98, h * 0.09, w * 0.98, IRON)), tube(x, y + h * 0.985, z, w * 0.66, h * 0.03, w * 0.66, mixHex(c, 0xffffff, 0.15)),
]
export const crate = (x: number, y: number, z: number, w = 0.34, c = 0x8a6238): Box[] => {
  const e = w / 2 - 0.02
  return [slab(x, y, z, w - 0.03, w - 0.03, w - 0.03, c, 1, 1, { boards: 4 }), ...[-e, e].flatMap((i) => [mid(x + i, y, z + e, 0.05, w, 0.05, DARK), mid(x + i, y + w - 0.05, z, 0.05, 0.05, w, DARK), mid(x + e, y, z + i, 0.05, w, 0.05, DARK)])]
}
const ROCK: Profile = [[0.88, 0], [1, 0.3], [0.88, 0.74], [0.58, 1]]
export const rock = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, turn = 0): Box => turned(x, y, z, w, h, d, c, ROCK, { sides: 7, tilt: [0, turn, 0.08] })
export const crystal = (x: number, y: number, z: number, w: number, h: number, c: number, o: { glow?: boolean; tilt?: readonly [number, number, number] } = {}): Box => turned(x, y, z, w, h, w, c, [[0.62, 0], [1, 0.3], [0.86, 0.66], [0, 1]], { sides: 6, ...o })

/** Blades of grass at the foot of something. */
const tuft = (x: number, z: number, c: number): Box[] => [0, 1, 2, 3].map((i) => {
  const [u, v, h] = [Math.cos(i * 1.7 + x), Math.sin(i * 1.7 + x), 0.13 + hash(i, Math.round(x * 9 + z * 31), 9) * 0.12]
  return path([[x, 0, z, 0.018], [x + u * 0.025, h * 0.6, z + v * 0.025, 0.013], [x + u * 0.055, h, z + v * 0.055, 0.002]], i % 2 ? c : mixHex(c, 0xd8e070, 0.25))
})
/** What a building stands on: a low course of stone, flagstones laid by hand, and grass that grows along its edge. `at` is the middle. */
export function plinth(at: number, w: number, h: number, c: number): Box[] {
  const n = Math.round(w / 0.6)
  const step = (w - 0.05) / n
  const low = at - w / 2 + 0.025
  const out = stones(at, 0, at, w, h - 0.04, w, mixHex(c, 0, 0.12), 1)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const tone = hash(i, j, n)
    out.push(slab(low + (i + 0.5) * step, h - 0.045, low + (j + 0.5) * step, step - 0.02, 0.04 + tone * 0.022, step - 0.02, tone < 0.5 ? mixHex(c, 0, 0.16 - tone * 0.3) : mixHex(c, 0xffffff, (tone - 0.5) * 0.36), 0.95))
  }
  for (let i = 0; i < n + 1; i++) {
    const t = low + 0.1 + hash(i, n, 4) * (w - 0.25)
    out.push(...(i % 2 ? tuft(at + w / 2 + 0.03, t, 0x5c8a44) : tuft(t, at + w / 2 + 0.03, 0x4f7c40)))
  }
  return out
}
/** Trodden ground with loose stones and grass around its edge. */
export const yard = (at: number, w: number, h: number, c: number, sides: number): Box[] => [
  turned(at, 0, at, w, h, w, c, [[1, 0], [0.95, 1]], { sides }), turned(at, h - 0.01, at, w * 0.72, 0.02, w * 0.66, mixHex(c, 0xffe0b0, 0.14), [[1, 0], [0.94, 1]], { sides: 9 }),
  ...Array.from({ length: sides }, (_, i) => {
    const [a, s] = [(i + hash(i, sides, 2) * 0.7) * ((Math.PI * 2) / sides), 0.1 + hash(i, sides, 3) * 0.12]
    const [x, z] = [at + Math.cos(a) * w * 0.455, at + Math.sin(a) * w * 0.455]
    return i % 3 ? [rock(x, h - 0.03, z, s, s * 0.6, s * 0.9, mixHex(c, 0xb0b0b0, 0.35), i)] : moved(tuft(x, z, 0x5c8a44), 0, h - 0.02, 0)
  }).flat(),
]
/** Leaves that climb a corner; they grow along the way from the first point to the second. */
export const ivy = (from: readonly [number, number, number], to: readonly [number, number, number], n = 9, c = 0x4a7a3e): Box[] => Array.from({ length: n }, (_, i) => {
  const [t, k, s] = [i / (n - 1), hash(i, n, 6) - 0.5, 0.2 - (i / n) * 0.08]
  return ball(from[0] + (to[0] - from[0]) * t + k * 0.16, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t - k * 0.1, s, s * 0.8, s * 0.8, i % 3 ? c : mixHex(c, 0xc8e070, 0.3))
})

/** Rows of cut stone, each a hair narrower at its top so that the joints catch the light. Single stones stand out on the two sides that are seen. */
export const stones = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, rows = Math.max(1, Math.round(h / 0.24)), shrink = 0): Box[] =>
  Array.from({ length: rows }, (_, i) => {
    const less = shrink * (i / rows)
    const [low, tall, W, D] = [y + (h * i) / rows, h / rows, w - less, d - less]
    const course = slab(x, low, z, W, tall, D, c, 1 - 0.035 / w, 1 - 0.035 / d, { boards: Math.max(2, Math.round(w / 0.42)) + (i % 2) })
    if (rows === 1) return [course]
    const proud = (k: number) => {
      const n = hash(i * 7 + Math.round(x * 5), Math.round(w * 31), k)
      return { at: (n - 0.5) * 0.62, long: 0.16 + n * 0.14, c: mixHex(c, n < 0.5 ? 0xffffff : 0, 0.08 + n * 0.08) }
    }
    const [p, q] = [proud(1), proud(2)]
    return [
      course, slab(x + p.at * W, low + tall * 0.08, z + D / 2 - 0.015, p.long, tall * 0.84, 0.06, p.c, 0.94, 0.7), slab(x + W / 2 - 0.015, low + tall * 0.08, z + q.at * D, 0.06, tall * 0.84, q.long, q.c, 0.7, 0.94),
      // Longer and shorter stones take turns at the corners.
      ...(w > 1.3 ? [[1, 1], [1, -1], [-1, 1]].map(([u, v]) => slab(x + u! * (W / 2 - (i % 2 ? 0.09 : 0.15)), low + 0.01, z + v! * (D / 2 - (i % 2 ? 0.15 : 0.09)), i % 2 ? 0.22 : 0.34, tall - 0.02, i % 2 ? 0.34 : 0.22, mixHex(c, 0xffffff, 0.16), 0.96)) : []),
    ]
  }).flat()
/** A round wall of stones; `waist` is its width in the middle. */
export const tower = (x: number, y: number, z: number, w: number, h: number, c: number, waist = 0.88): Box => {
  const rows = Math.max(2, Math.round(h / 0.22))
  return turned(x, y, z, w, h, w, c, Array.from({ length: rows + 1 }, (_, i) => [1 - (1 - waist) * Math.sin((Math.min(1, (i / rows) * 1.4) * Math.PI) / 2), i / rows] as const), { sides: w > 1 ? 14 : 10 })
}
/** A cone of tiles in rings that lie on each other, slightly hollow like old spires. */
export const spire = (x: number, y: number, z: number, w: number, h: number, c: number, trim: number, rings = 4): Box[] => [
  ...Array.from({ length: rings }, (_, i) => {
    const at = (t: number) => (1 - t) ** 1.25
    const wide = w * at(i / rings) + 0.05
    return turned(x, y + (h * i) / rings, z, wide, h / rings + 0.02, wide, mixHex(c, 0xffffff, i * 0.03), [[1, 0], [Math.max(0.04, (w * at((i + 1) / rings)) / wide), 1]], { sides: w > 1 ? 14 : 10 })
  }),
  path([[x, y + h - 0.08, z, 0.03], [x, y + h + 0.12, z, 0.02]], trim), ball(x, y + h + 0.1, z, 0.12, 0.12, 0.12, trim),
]
/** Four sloping sides of overlapping shingles. `tx` and `tz` are left of width and depth at the top. */
export const hipped = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, tx = 0.1, tz = tx, rows = 4): Box[] => [
  // Rounded tiles along the three edges that are seen, in one line with the rows.
  ...[[1, 1], [1, -1], [-1, 1]].map(([u, v]) => path([[x + (u! * w) / 2, y + 0.05, z + (v! * d) / 2, 0.055], [x + (u! * w * tx) / 2, y + h + 0.02, z + (v! * d * tz) / 2, 0.045]], mixHex(c, 0, 0.28))),
  ...Array.from({ length: rows }, (_, i) => {
    const wide = (all: number, left: number, t: number) => all * (1 - (1 - left) * t)
    const [W, D] = [wide(w, tx, i / rows) + (i ? 0.07 : 0), wide(d, tz, i / rows) + (i ? 0.07 : 0)]
    return slab(x, y + (h * i) / rows, z, W, h / rows + 0.02, D, c, wide(w, tx, (i + 1) / rows) / W, wide(d, tz, (i + 1) / rows) / D, { boards: Math.max(3, Math.round(W / 0.3)) + (i % 2) })
  }),
]
/** A ridge along x: two slopes of shingles over a wall of plaster, with rafters at the ends. */
export function gabled(x: number, y: number, z: number, w: number, h: number, d: number, c: number, wall: number, o: { rows?: number; trim?: number } = {}): Box[] {
  const rows = o.rows ?? 4
  const lean = Math.atan2(h, d / 2)
  const long = Math.hypot(h, d / 2)
  const out: Box[] = [slab(x, y, z, w - 0.24, h - 0.04, d - 0.24, wall, 1, 0.02)]
  for (const side of [1, -1]) {
    for (let i = 0; i < rows; i++) {
      const t = (i + 0.5) / rows
      out.push(slab(x, y + h * t - 0.02, z + (side * d * (1 - t)) / 2, w - 0.04, 0.06, long / rows + 0.05, c, 1, 1, { boards: Math.max(3, Math.round(w / 0.28)) + (i % 2), tilt: [side * (lean - 0.06), 0, 0] }))
    }
    for (const end of [-1, 1]) out.push(tilted(mid(x + end * (w / 2 - 0.04), y + h / 2 - 0.02, z + (side * d) / 4, 0.08, 0.09, long, o.trim ?? TIMBER), side * lean))
  }
  out.push(tilted(mid(x, y + h - 0.04, z, w, 0.11, 0.11, o.trim ?? TIMBER), Math.PI / 4))
  return out
}
/** Plaster between posts, rails and braces. */
export function framed(x: number, y: number, z: number, w: number, h: number, d: number, c: number, beam = TIMBER): Box[] {
  const out: Box[] = [mid(x, y, z, w - 0.08, h, d - 0.08, c)]
  const face = (wide: number, deep: number): Box[] => {
    const [e, f] = [wide / 2 - 0.06, deep / 2 - 0.02]
    const [bay, rise] = [wide / 4.4, h * 0.44]
    const lean = Math.atan2(bay, rise)
    return [
      mid(0, y, f, wide, 0.1, 0.07, beam), mid(0, y + h - 0.1, f, wide, 0.1, 0.07, beam), mid(0, y + h * 0.5, f - 0.01, wide, 0.07, 0.07, beam),
      ...[-e, e].map((i) => mid(i, y, f - 0.03, 0.13, h, 0.13, beam)), ...[-1, 1].map((i) => tilted(mid(i * (e - bay / 2 - 0.05), y + h * 0.52, f - 0.01, 0.07, Math.hypot(bay, rise), 0.06, beam), 0, 0, -i * lean)),
    ]
  }
  out.push(...moved(face(w, d), x, 0, z), ...moved(sideways(face(d, w)), x, 0, z))
  return out
}
const arch = (x: number, y: number, z: number, w: number, h: number, r: number, c: number): Box => {
  const [e, t] = [w / 2, y + h - w / 2]
  return path([[x - e, y, z, r], [x - e, t, z, r], [x - e * 0.7, t + e * 0.7, z, r], [x, y + h, z, r], [x + e * 0.7, t + e * 0.7, z, r], [x + e, t, z, r], [x + e, y, z, r]], c)
}
const panel = (x: number, y: number, z: number, w: number, h: number, c: number, glow: boolean): Box[] => [
  glow ? mid(x, y, z, w, h - w / 2, 0.05, c, true) : slab(x, y, z, w, h - w / 2, 0.06, c, 1, 1, { boards: 4 }), turned(x, y + h - w, z, w, w, 0.05, c, [[1, 0], [1, 1]], { lying: true, glow }),
]
export const door = (x: number, y: number, z: number, w: number, h: number, frame: number, c = DARK, glow = false): Box[] => [
  ...panel(x, y, z, w, h, c, glow), arch(x, y, z + 0.02, w, h, 0.05, frame),
  ...(glow ? [] : [...[0.18, 0.55].map((t) => mid(x, y + h * t, z + 0.035, w * 0.92, 0.05, 0.02, IRON)), ball(x + w * 0.3, y + h * 0.4, z + 0.05, 0.07, 0.07, 0.07, 0xd8a83a)]),
]
export const pane = (x: number, y: number, z: number, w: number, h: number, frame: number, c = 0xff9a30): Box[] => [
  ...panel(x, y, z, w, h, c, true), arch(x, y, z + 0.02, w, h, 0.03, frame), mid(x, y, z + 0.03, 0.03, h - 0.02, 0.02, frame), mid(x, y + h * 0.45, z + 0.03, w, 0.03, 0.02, frame), mid(x, y - 0.05, z + 0.03, w + 0.14, 0.06, 0.12, frame),
]
/** Cloth that hangs from its upper edge, with a swallow tail and a bar of `trim`. */
export function banner(x: number, y: number, z: number, w: number, h: number, c: number, trim: number, wave = 0.05): Box[] {
  const cloth = sheet(Array.from({ length: 6 }, (_, r) => Array.from({ length: 5 }, (__, i) => {
    const [u, t] = [i / 4 - 0.5, r / 5]
    return [x + u * w, y + h * (1 - t) + (r === 5 ? (0.5 - Math.abs(u)) * h * 0.3 : 0), z + Math.sin(t * 5 + u * 3) * wave * t] as const
  })), c)
  const sign = sheet([-1, -0.5, 0, 0.5, 1].map((v) => [-1, 0, 1].map((u) => {
    const t = 0.42 + v * 0.17
    const e = u * (1 - Math.abs(v)) * 0.24
    return [x + e * w, y + h * (1 - t), z + 0.02 + Math.sin(t * 5 + e * 3) * wave * t] as const
  })), trim)
  return [cloth, sign, path([[x - w * 0.6, y + h, z, 0.03], [x + w * 0.6, y + h, z, 0.03]], DARK), ...[-0.6, 0.6].map((u) => ball(x + w * u, y + h - 0.045, z, 0.09, 0.09, 0.09, trim))]
}
/** A flag that blows along +x from a pole. */
export function flag(x: number, y: number, z: number, w: number, h: number, c: number): Box {
  return sheet([0, 0.25, 0.5, 0.75, 1].map((u) => [0, 0.5, 1].map((v) => [x + u * w, y + h * (0.5 + (v - 0.5) * (1 - u * 0.55)) - u * 0.04, z + Math.sin(u * 5.5) * 0.06] as const)), c)
}
export const bolt = (x: number, y: number, z: number, s = 0.07, c = 0xd8a83a): Box => ball(x, y - s / 2, z, s, s, s, c)
