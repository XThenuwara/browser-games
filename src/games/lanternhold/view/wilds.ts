import type { DungeonId } from '../rules/types'
import { crystal, rock } from './pieces'
import { bare, blades, fronds, mushroom, pine } from './plants'
import { clump, treeBoxes } from './structures'
import { ball, mixHex, moved, path, tube, turned, type Box } from './voxels'

/** What makes each of the wilds a country of its own: the edges of the paths, what stands behind them and what grows between. */
interface Wild {
  /** Height of the edges with nothing behind them. */
  rise: number
  /** Share of those edges that carry something tall. */
  woods: number
  /** On every low edge, so it has to stay low: whoever stands behind must be seen. */
  cover: Box[][]
  tall: Box[][]
  /** Fills one tile alone in the open, no higher than the hero. */
  lone: Box[]
  /** Flat things to walk through. */
  ground: Box[][]
}

const hedge = (c: number, c2: number, berry: number): Box[] => [clump(-0.2, -0.12, -0.14, 0.86, 0.6, c), clump(0.24, -0.12, 0.18, 0.8, 0.56, c2, 1), clump(0.2, -0.1, -0.28, 0.6, 0.48, mixHex(c, c2, 0.5), 2), ...[0, 1, 2, 3].map((i) => ball(Math.cos(i * 1.7) * 0.36, 0.2 + (i % 2) * 0.1, Math.sin(i * 1.7) * 0.34, 0.08, 0.08, 0.08, berry))]
const log = (bark: number, moss: number): Box[] => [
  path([[-0.56, 0.14, -0.1, 0.19], [0, 0.16, 0, 0.18], [0.54, 0.13, 0.1, 0.16]], bark), ...[[-0.57, -0.1], [0.55, 0.1]].map(([x, z]) => ball(x! - 0.05, 0.02, z! - 0.13, 0.1, 0.25, 0.26, 0xb08a58)),
  path([[0.1, 0.24, 0, 0.06], [0.2, 0.46, -0.1, 0.03]], bark), ball(-0.24, 0.22, -0.03, 0.46, 0.16, 0.3, moss), ...mushroom(0.3, 0.2, 0.2, 0.18, 0xd8684a),
]
const boulders = (c: number, c2: number): Box[] => [rock(-0.14, -0.08, -0.08, 0.8, 0.5, 0.72, c), rock(0.3, -0.06, 0.24, 0.48, 0.34, 0.44, c2, 1), rock(0.28, -0.06, -0.3, 0.36, 0.26, 0.34, c, 2)]
/** A tower of stone worn thin in the middle, in bands of colour. */
const pinnacle = (tall: number, bands: readonly number[]): Box[] => bands.map((c, i) => {
  const at = i / bands.length
  const wide = [1.5, 1.24, 0.98, 0.9, 1.05, 1.2, 0.86][i]!
  return turned(Math.sin(i * 1.3) * 0.05, at * tall - 0.1, Math.cos(i * 1.7) * 0.05, wide, tall / bands.length + 0.12, wide * 0.92, c, [[0.95, 0], [1, 0.3], [0.94, 0.75], [0.84, 1]], { sides: 9, tilt: [0, i * 0.5, 0] })
})
const thorns = (c: number): Box[] => Array.from({ length: 9 }, (_, i) => {
  const a = i * 2.4
  const out = 0.22 + (i % 3) * 0.1
  return path([[0, 0, 0, 0.03], [Math.cos(a) * out * 0.7, 0.26, Math.sin(a) * out * 0.7, 0.02], [Math.cos(a + 0.5) * out * 1.4, 0.36 + (i % 2) * 0.12, Math.sin(a + 0.5) * out * 1.4, 0.004]], c)
})
const cactus = (c: number): Box[] => [path([[0, -0.1, 0, 0.2], [0, 1, 0, 0.21], [0, 1.9, 0, 0.13]], c), path([[0.1, 0.8, 0, 0.11], [0.5, 0.9, 0, 0.12], [0.54, 1.5, 0, 0.08]], mixHex(c, 0xffffff, 0.08)), path([[-0.1, 1.05, 0, 0.1], [-0.42, 1.12, 0.05, 0.1], [-0.45, 1.56, 0.05, 0.07]], mixHex(c, 0xffffff, 0.08)), ...[[0, 1.94, 0], [0.54, 1.54, 0], [-0.45, 1.6, 0.05]].map(([x, y, z]) => ball(x!, y!, z!, 0.16, 0.12, 0.16, 0xf0705a))]
const drift = (c: number): Box[] => [ball(-0.1, -0.2, 0, 1.06, 0.56, 0.9, c), ball(0.3, -0.16, 0.24, 0.6, 0.42, 0.54, mixHex(c, 0xffffff, 0.4)), rock(0.32, 0.02, -0.28, 0.36, 0.3, 0.34, 0x74848e, 1)]
/** A cap as wide as a tree, with gills that shine. */
const giantCap = (tall: number, wide: number, c: number, shine: number): Box[] => [
  path([[0, -0.1, 0, wide * 0.17], [0.08, tall * 0.4, 0.03, wide * 0.1], [0, tall, 0, wide * 0.09]], 0xb8a8a4), turned(0, tall * 0.68, 0, wide * 0.4, 0.1, wide * 0.4, 0xd0c0bc, [[0.6, 1], [1, 0]]),
  turned(0, tall - 0.04, 0, wide * 0.94, 0.14, wide * 0.94, shine, [[0.3, 0], [1, 1]], { glow: true, sides: 16 }), turned(0, tall + 0.08, 0, wide, wide * 0.42, wide, c, [[0.96, 0], [1, 0.12], [0.82, 0.55], [0.46, 0.88], [0, 1]], { sides: 16 }),
  ...[[0.3, 0.5, 0.2], [2, 0.7, 0.16], [3.4, 0.45, 0.2], [4.9, 0.66, 0.15]].map(([a, r, s]) => ball(Math.cos(a!) * wide * r! * 0.5, tall + 0.02 + wide * 0.42 * (1 - r! * 0.62), Math.sin(a!) * wide * r! * 0.5, s! * wide * 0.7, s! * wide * 0.32, s! * wide * 0.7, 0xf0d8e8)),
]
const reeds = (c: number): Box[] => [...blades(8, 0.62, 0.05, [c, mixHex(c, 0xffffff, 0.15)], 0.2), ...[[0.08, 0.04, 0.6], [-0.1, 0.08, 0.5]].flatMap(([x, z, h]) => [path([[x!, 0, z!, 0.012], [x!, h!, z!, 0.01]], c), tube(x!, h! - 0.06, z!, 0.06, 0.18, 0.06, 0x6a4030)])]
const roots = (c: number): Box[] => [0.2, 1.5, 2.9, 4.3].map((a, i) => path([[Math.cos(a) * 0.56, -0.08, Math.sin(a) * 0.56, 0.05], [Math.cos(a) * 0.28, 0.3 + (i % 2) * 0.12, Math.sin(a) * 0.28, 0.09], [Math.cos(a + 2.6) * 0.3, 0.2, Math.sin(a + 2.6) * 0.3, 0.07], [Math.cos(a + 2.8) * 0.56, -0.08, Math.sin(a + 2.8) * 0.56, 0.03]], c))

const SNOW = 0xe4ecf2
export const WILDS: Record<DungeonId, Wild> = {
  mosscrypt: {
    rise: 1.9, woods: 0.34,
    cover: [hedge(0x3f6a34, 0x54803c, 0xd8544a), hedge(0x4a7638, 0x3c6432, 0xf0d060), hedge(0x4a7638, 0x5f8a40, 0xe8806a), hedge(0x3f6a34, 0x4a7638, 0xd8544a), log(0x5c4430, 0x5f8a48), [...hedge(0x54803c, 0x6a9444, 0xf0e8e0), ...fronds(7, 0.6, 0x4f7a3c, 0x6fa052)]],
    tall: [treeBoxes(1.7, 0x4a7a3a), treeBoxes(1.3, 0x6a8a3c), pine(0x2f5a3a, 0x4a7a40)],
    lone: [
      turned(0, 0, 0, 0.96, 1.02, 0.96, 0x5e4632, [[1, 0], [0.86, 0.12], [0.76, 0.5], [0.8, 1]], { sides: 12 }), tube(0, 1, 0, 0.68, 0.03, 0.68, 0xb08a58), tube(0, 1.02, 0, 0.42, 0.02, 0.42, 0x94703f), ball(-0.12, 0.9, 0.14, 0.6, 0.24, 0.44, 0x5f8a48),
      ...moved(mushroom(0, 0, 0.16, 0.24, 0xc8523a), 0.16, 1.02, -0.1), ...moved(mushroom(0, 0, 0.1, 0.16, 0xd8684a), -0.02, 1.02, -0.24),
    ],
    ground: [blades(9, 0.26, 0.05, [0x7aa04a, 0x5f8a48, 0x8ab458]), blades(7, 0.2, 0.05, [0x6a9444, 0x54803c]), [...blades(5, 0.18, 0.04, [0x6a9444]), ...[[0.05, 0.06, 0xf0c85a], [-0.1, 0.02, 0xf0ece0], [0.02, -0.12, 0xe8806a]].flatMap(([x, z, c]) => [path([[x!, 0, z!, 0.01], [x!, 0.17, z!, 0.008]], 0x5f8a48), ball(x!, 0.15, z!, 0.09, 0.06, 0.09, c!)])]],
  },
  embermine: {
    rise: 3.4, woods: 0.2,
    cover: [boulders(0xa8603a, 0x8a4a2e), boulders(0xb8704a, 0x9a5636), [...boulders(0x8a4a2e, 0xb8704a), ...moved(thorns(0x6a4a30), 0.1, 0.24, 0.1)], [...thorns(0x7a5434), rock(-0.2, -0.05, 0.1, 0.5, 0.26, 0.46, 0xa8603a)]],
    tall: [pinnacle(2.7, [0x8a4028, 0xb0603a, 0xc87a4a, 0xa04e30, 0xd08a58, 0xb0603a]), pinnacle(1.7, [0xa04e30, 0xc87a4a, 0x8a4028, 0xb0603a]), cactus(0x5f7a3a), bare(null, 0x6a4a34)],
    lone: [...[0x8a4028, 0xb0603a, 0xc87a4a, 0xa04e30].map((c, i) => turned(0, i * 0.3, 0, [0.98, 0.8, 0.72, 0.9][i]!, 0.34, [0.94, 0.8, 0.74, 0.9][i]!, c, [[0.95, 0], [1, 0.4], [0.9, 1]], { sides: 10, tilt: [0, i * 0.4, 0] }))],
    ground: [[rock(0, -0.02, 0, 0.18, 0.1, 0.16, 0x8a4a2e), rock(0.18, -0.02, 0.1, 0.12, 0.07, 0.11, 0xc88a5a, 1)], blades(8, 0.24, 0.035, [0xc8a058, 0xa88040]), blades(5, 0.16, 0.03, [0xb89050]), [0, 1, 2].map((i) => ball(-0.1 + i * 0.12, -0.05, (i % 2) * 0.1, 0.6 - i * 0.12, 0.08, 0.2, 0xb8804c))],
  },
  rimevault: {
    rise: 2.5, woods: 0.3,
    cover: [drift(SNOW), [...drift(0xd8e2ea), ...moved([crystal(0, 0, 0, 0.18, 0.5, 0x9ad4f0, { tilt: [0.1, 0, 0.3] }), crystal(0.16, 0, 0.06, 0.13, 0.34, 0xc4ecff, { tilt: [0.1, 0, -0.4] })], -0.2, 0.16, 0.2)], [...hedge(0x4a6a58, 0x5a7a64, 0xd8544a), ball(-0.18, 0.28, -0.12, 0.6, 0.22, 0.5, SNOW), ball(0.24, 0.26, 0.2, 0.5, 0.18, 0.46, 0xf4f8fc)]],
    tall: [pine(0x34584a, 0x4a7260, SNOW), pine(0x2c4c44, 0x44685a, 0xd4e0e8), [crystal(0, -0.1, 0, 0.62, 2.2, 0x8ac4e0), crystal(0.4, -0.1, 0.14, 0.4, 1.3, 0xb4e0f4, { tilt: [0.1, 0, -0.26] }), crystal(-0.36, -0.1, 0.12, 0.36, 1.05, 0x9ad4f0, { tilt: [0.1, 0, 0.3] }), ball(0, -0.16, 0, 1.2, 0.4, 1.1, SNOW)], [...bare(null, 0x5a4c48), ball(0.36, 1.18, 0.08, 0.34, 0.1, 0.18, SNOW), ball(-0.34, 1.44, 0.12, 0.3, 0.1, 0.18, SNOW)]],
    lone: [rock(0, -0.02, 0, 0.96, 0.92, 0.94, 0x74848e), rock(0.1, 0.5, -0.08, 0.6, 0.5, 0.56, 0x8a9aa4, 1), ball(0.02, 0.84, -0.06, 0.62, 0.34, 0.58, SNOW), ball(-0.28, 0.5, 0.24, 0.36, 0.18, 0.32, SNOW), ball(0, -0.1, 0, 1, 0.26, 0.98, 0xf0f6fa)],
    ground: [[ball(0, -0.09, 0, 0.7, 0.16, 0.44, 0xd4dee6)], [ball(0, -0.07, 0, 0.44, 0.13, 0.36, 0xe0e8ee), ball(0.24, -0.06, 0.12, 0.26, 0.1, 0.22, 0xe8f0f4)], blades(6, 0.2, 0.035, [0xa8a890, 0x8a9484])],
  },
  umbralkeep: {
    rise: 1.7, woods: 0.3,
    cover: [roots(0x54424a), [...hedge(0x4a4a3c, 0x5a4a5e, 0xc46aff), ...reeds(0x6a7a4a)], [...mushroom(0, 0, 0.36, 0.62, 0x8a3a90, true), ...mushroom(0.32, 0.2, 0.24, 0.36, 0xa04a9a, true), ...mushroom(-0.3, 0.16, 0.18, 0.28, 0x7a3a98, true), ball(0, -0.14, 0, 0.9, 0.3, 0.8, 0x5a6a44)], [ball(0, -0.2, 0, 1, 0.5, 0.9, 0x55643f), ...reeds(0x7a8a54)]],
    tall: [giantCap(2.1, 2, 0x9a3f7e, 0xff8ad8), giantCap(1.4, 1.35, 0x7a4a9a, 0xc88aff), bare(null, 0x4a3a40), bare(0x6a4a70, 0x4a3a40)],
    lone: [path([[0, -0.05, 0, 0.3], [0.03, 0.4, 0, 0.21], [0, 0.8, 0, 0.17]], 0xb8a8a4), turned(0, 0.66, 0, 0.9, 0.1, 0.9, 0xff8ad8, [[0.4, 0], [1, 1]], { glow: true }), turned(0, 0.74, 0, 1, 0.5, 1, 0x9a3f7e, [[0.96, 0], [1, 0.14], [0.8, 0.6], [0, 1]], { sides: 16 }), ...[0.4, 2.3, 4.4].map((a) => ball(Math.cos(a) * 0.28, 1.02, Math.sin(a) * 0.28, 0.17, 0.09, 0.17, 0xf0d8e8))],
    ground: [reeds(0x6a7a4a).slice(0, 8), [...mushroom(0, 0, 0.13, 0.14, 0xa04ab0, true), ...mushroom(0.12, 0.06, 0.08, 0.1, 0x8a3a90, true)], blades(6, 0.22, 0.05, [0x7a5a86, 0x5e6a48]), [ball(0, -0.1, 0, 0.6, 0.16, 0.46, 0x5a6a44)]],
  },
}
