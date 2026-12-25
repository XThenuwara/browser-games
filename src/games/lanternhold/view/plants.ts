import { clump } from './structures'
import { ball, hash, mixHex, path, sheet, turned, type Box } from './voxels'

/** Whatever grows, for the fields around a hold and for the wilds. */

/** Leaves of grass that bend outwards. */
export const blades = (n: number, tall: number, wide: number, colours: readonly number[], spread = 0.16): Box[] => Array.from({ length: n }, (_, i) => {
  const a = i * 2.4
  const [c, k, h] = [Math.cos(a), Math.sin(a), tall * (0.6 + hash(i, n, 3) * 0.4)]
  const [x, z] = [c * spread * 0.5, k * spread * 0.5]
  return sheet([0, 0.55, 1].map((t) => [-1, 1].map((e) => [x + c * spread * t * t - k * e * wide * (1 - t) * 0.5, h * t, z + k * spread * t * t + c * e * wide * (1 - t) * 0.5] as const)), colours[i % colours.length]!)
})
/** Fronds that arch over and end in a point. */
export const fronds = (n: number, long: number, c: number, c2: number): Box[] => Array.from({ length: n }, (_, i) => {
  const a = i * 2.4
  const [u, v] = [Math.cos(a), Math.sin(a)]
  return sheet([0, 0.3, 0.6, 0.85, 1].map((t, k) => [-1, 0, 1].map((e) => {
    const wide = [0.01, 0.055, 0.06, 0.035, 0][k]! * e
    return [u * long * t - v * wide, 0.02 + Math.sin(t * 2.3) * long * 0.62 - Math.abs(e) * 0.02, v * long * t + u * wide] as const
  })), i % 2 ? c : c2)
})
export const mushroom = (x: number, z: number, h: number, w: number, c: number, glow = false): Box[] => [
  turned(x, 0, z, w * 0.36, h, w * 0.36, 0xd8d0b8, [[1, 0], [0.6, 0.4], [0.7, 1]]), turned(x, h * 0.8, z, w, w * 0.52, w, c, [[0.5, 0], [1, 0.14], [0.84, 0.6], [0, 1]], { glow }), ...(glow ? [] : [0, 2, 4].map((a) => ball(x + Math.cos(a) * w * 0.3, h * 0.8 + w * 0.32, z + Math.sin(a) * w * 0.3, w * 0.16, w * 0.12, w * 0.16, 0xf0e6d0))),
]
/** Skirts of drooping branches, each a little smaller and turned against the one below. */
export const pine = (leaf: number, leaf2: number, snow?: number): Box[] => [
  path([[0, -0.05, 0, 0.22], [0, 0.5, 0, 0.14], [0, 1.4, 0, 0.1]], 0x4a3426),
  ...[[0.45, 2.05, 0.85], [0.95, 1.75, 0.8], [1.45, 1.4, 0.76], [1.92, 1.05, 0.7], [2.36, 0.68, 0.72]].map(([y, w, h], i) => turned(0, y!, 0, w!, h!, w!, mixHex(leaf, leaf2, i * 0.14), [[0.62, 0.14], [1, 0], [0.62, 0.34], [i === 4 ? 0 : 0.14, 1]], { sides: 9, tilt: [0, i * 0.35, 0] })),
  // Snow lies on the upper half of every skirt.
  ...(snow === undefined ? [] : [[0.45, 2.05, 0.85], [0.95, 1.75, 0.8], [1.45, 1.4, 0.76], [1.92, 1.05, 0.7], [2.36, 0.68, 0.72]].map(([y, w, h], i) => turned(0, y! + h! * 0.16, 0, w! * 0.86, h! * 0.86, w! * 0.86, snow, [[0.96, 0], [0.7, 0.28], [i === 4 ? 0 : 0.16, 1]], { sides: 9, tilt: [0, i * 0.35 + 0.2, 0] }))),
]
export const bare = (leaf: number | null, bark = 0x584638): Box[] => {
  return [
    path([[0, -0.05, 0, 0.23], [0.05, 0.6, 0, 0.15], [-0.04, 1.3, 0.03, 0.11], [0.06, 2.1, 0, 0.02]], bark), path([[0.02, 0.9, 0, 0.09], [0.36, 1.2, 0.08, 0.06], [0.62, 1.65, 0.05, 0.015]], bark), path([[0.36, 1.2, 0.08, 0.04], [0.62, 1.24, 0.2, 0.012]], bark), path([[-0.03, 1.2, 0.03, 0.07], [-0.36, 1.45, 0.12, 0.045], [-0.52, 1.85, 0.1, 0.012]], bark), path([[-0.36, 1.45, 0.12, 0.03], [-0.62, 1.46, 0, 0.01]], bark), path([[-0.02, 1.5, 0.03, 0.05], [0.05, 1.8, -0.24, 0.03], [0.02, 2.05, -0.4, 0.008]], bark),
    ...[0.4, 2.5, 4.6].map((a) => path([[0, 0.2, 0, 0.1], [Math.cos(a) * 0.28, 0.02, Math.sin(a) * 0.28, 0.03]], bark)), ...(leaf === null ? [] : [clump(-0.52, 1.6, 0.1, 0.46, 0.4, leaf), clump(0.6, 1.5, 0.06, 0.34, 0.3, leaf, 1)]),
  ]
}
