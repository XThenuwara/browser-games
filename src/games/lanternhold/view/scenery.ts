import * as THREE from 'three'
import { HAZARD, SOLID, WATER } from '../rules/battle'
import type { DungeonId } from '../rules/types'
import { aurora, liquidMaterial, pool, sea, waves, type Hem } from './liquid'
import { bare, blades, fronds, mushroom, pine } from './plants'
import type { Lamp, Mood } from './stage'
import { banner, barrel, crate, crystal, DARK, flame, hipped, IRON, lamp, rock, stones, TIMBER } from './pieces'
import { clump, torchBoxes, treeBoxes } from './structures'
import { ball, blockMaterial, crest, glowMaterial, hash, hills, merge, mid, mixHex, path, rolling, sheet, sideways, slab, terrain, tilted, tube, turned, type Box, type Merged } from './voxels'
import { WILDS } from './wilds'

interface Theme { mood: Mood; /** Light that rises from the depth around the rooms. */ abyss: { color: number; power: number }; floor: [number, number, number]; wall: [number, number]; lamp: number; /** Colour of the pools in the rooms. */ pool: number; lava: boolean; /** Colours of the light above lava, from the bottom up. */ aurora?: [number, number]; deco: Box[][]; /** Hangs on walls: the model grows out of the wall along +x, and y 0 is its lower end. */ hang: Box[][] }

const candle = (x: number, y: number, z: number, h: number): Box[] => [turned(x, y, z, 0.1, h, 0.1, 0xe8dcc8, [[1, 0], [0.8, 0.2], [0.84, 1]]), turned(x, y + h, z, 0.05, 0.11, 0.05, 0xffb040, [[0.4, 0], [1, 0.35], [0, 1]], { glow: true })]
const skull: Box[] = [
  ball(0, 0.04, 0, 0.3, 0.26, 0.32, 0xd2cbb4), mid(0, 0, 0.1, 0.17, 0.09, 0.12, 0xc4bca4), ...[-0.07, 0.07].map((x) => ball(x, 0.1, 0.12, 0.085, 0.085, 0.06, 0x2a2622)), ball(0, 0.07, 0.15, 0.035, 0.05, 0.03, 0x2a2622),
  path([[0.18, 0.03, 0.22, 0.025], [0.42, 0.03, 0.05, 0.025]], 0xc8c0a8), ...[[0.18, 0.24], [0.2, 0.2], [0.41, 0.03], [0.43, 0.07]].map(([x, z]) => ball(x!, 0.01, z!, 0.07, 0.06, 0.07, 0xc8c0a8)),
]
/** Rods that hang from a hook or run up a wall. */
const vine = (z: number, low: number, high: number, c: number): Box[] => [
  path([[0.04, high, z, 0.025], [0.08, (low + high) / 2 + 0.2, z + 0.07, 0.022], [0.05, (low + high) / 2 - 0.2, z - 0.05, 0.018], [0.09, low, z + 0.03, 0.008]], mixHex(c, 0x3a2a1a, 0.4)),
  ...Array.from({ length: Math.round((high - low) * 6) }, (_, i) => { const [y, s] = [low + 0.04 + i / 6, i % 2 ? 1 : -1]; return sheet([0, 0.5, 1].map((t) => [-1, 1].map((e) => [0.08 + 0.05 * t, y - t * 0.12 + e * 0.045 * Math.sin(t * Math.PI), z + s * t * 0.16 + e * 0.03 * Math.sin(t * Math.PI)] as const)), i % 3 ? c : mixHex(c, 0xffffff, 0.12)) }),
]
const cloth = (c: number, trim: number): Box[] => sideways(banner(0, 0.35, 0.07, 0.72, 1.6, c, trim))
const chain = (z: number, low: number, high: number): Box[] => Array.from({ length: Math.round((high - low) / 0.13) }, (_, i) => (i % 2 ? mid(0.09, low + i * 0.13, z, 0.035, 0.17, 0.09, 0x5e5a68) : mid(0.09, low + i * 0.13, z, 0.09, 0.17, 0.035, 0x4a4650)))
/** What a wall carries sits on a stone shelf. */
const shelf = (y: number, z: number, d: number, c: number): Box[] => [slab(0.12, y, z, 0.24, 0.07, d, c), ...[-0.35, 0.35].map((k) => path([[0.01, y - 0.18, z + d * k, 0.03], [0.18, y, z + d * k, 0.025]], c))]

const THEMES: Record<DungeonId, Theme> = {
  mosscrypt: {
    mood: { sky: 0x1c3a26, fogNear: 6, fogFar: 40, ambient: 0x9cc8a0, ground: 0x34482c, ambientPower: 2.2, sun: 0xffe8b0, sunPower: 2.3, lamp: 3, air: {
      mist: 0x86b888, density: 0.36, drift: 0.5,
      specks: [{ color: 0x6affb0, count: 150, size: 0.08, rise: 0.22, wind: 0.1, sway: 0.7, flicker: 0.9, glow: true }, { color: 0x9fc4a0, count: 260, size: 0.045, rise: -0.12, wind: 0.15, sway: 0.4, flicker: 0.3 }],
    } },
    abyss: { color: 0x2f9a86, power: 0.7 },
    floor: [0x5c7440, 0x6e6a44, 0x4a6a34], wall: [0x6a5a42, 0x547a3a], lamp: 0xff8a2c, pool: 0x2fc8b0, lava: false,
    deco: [
      [ball(0, -0.08, 0, 0.5, 0.26, 0.44, 0x5f8a48), ball(0.2, -0.06, 0.12, 0.3, 0.2, 0.3, 0x6fa052), ...blades(7, 0.26, 0.05, [0x6fa052, 0x5f8a48])], [...mushroom(0, 0, 0.3, 0.4, 0xc8523a), ...mushroom(0.24, 0.1, 0.18, 0.22, 0xd8684a)],
      // A gravestone, grown over at its foot.
      [turned(0, 0.42, 0, 0.5, 0.5, 0.16, 0x7a8478, [[1, 0], [1, 1]], { lying: true }), slab(0, 0, 0, 0.52, 0.68, 0.17, 0x7a8478, 0.96, 0.96), slab(0, 0, 0, 0.66, 0.1, 0.3, 0x68726a), mid(0, 0.36, 0.085, 0.05, 0.34, 0.03, 0x545e58), mid(0, 0.54, 0.085, 0.22, 0.05, 0.03, 0x545e58), ball(-0.22, 0, 0.12, 0.26, 0.16, 0.2, 0x5f8a48)],
      [...mushroom(0, 0, 0.24, 0.3, 0x1f8a70, true), ...mushroom(0.2, 0.12, 0.14, 0.19, 0x1f8a70, true), ...mushroom(-0.16, 0.14, 0.1, 0.14, 0x1f8a70, true)], skull, fronds(8, 0.42, 0x5f8a48, 0x6fa052), fronds(10, 0.55, 0x4f7a3c, 0x7aa850),
    ],
    hang: [
      [...vine(-0.35, 0.4, 2, 0x4f8a48), ...vine(-0.08, 0.8, 2, 0x3f7440), ...vine(0.16, 0.2, 2, 0x5f9a50), ...vine(0.38, 1, 2, 0x4f8a48)],
      [[0.7, -0.2, 0.42], [1.15, 0.18, 0.34], [1.45, -0.12, 0.24]].flatMap(([y, z, w]) => [turned(0.06, y!, z!, w!, 0.09, w!, 0xb89a78, [[0.6, 0], [1, 1]]), turned(0.06, y! + 0.08, z!, w!, 0.08, w!, 0x1f8a70, [[1, 0], [0.8, 0.6], [0, 1]], { glow: true })]), cloth(0x2f5a52, 0xb8a050),
    ],
  },
  embermine: {
    mood: { sky: 0x6a3018, fogNear: 6, fogFar: 42, ambient: 0xd8c0a8, ground: 0x6a4a34, ambientPower: 1.7, sun: 0xffdcae, sunPower: 1.7, lamp: 3, air: {
      mist: 0xc89a70, density: 0.34, drift: 0.9,
      specks: [{ color: 0xff7a28, count: 190, size: 0.08, rise: 1.1, wind: 0.5, sway: 0.5, flicker: 0.8, glow: true }, { color: 0x8c8080, count: 320, size: 0.06, rise: -0.4, wind: 0.3, sway: 0.5, flicker: 0 }],
    } },
    abyss: { color: 0xff5a1c, power: 1.5 },
    floor: [0xb08c60, 0x9c7850, 0x86603f], wall: [0x94583a, 0xb8845a], lamp: 0xff7a24, pool: 0xff5212, lava: true, aurora: [0xff8a1c, 0xff4a3a],
    deco: [
      [rock(0, 0, 0, 0.48, 0.36, 0.44, 0x3a2e2c), rock(0.22, 0, 0.14, 0.26, 0.2, 0.24, 0x4a3a36, 1), crystal(0.05, 0.24, 0.02, 0.13, 0.26, 0xff8a30, { glow: true, tilt: [0.2, 0, -0.3] }), crystal(-0.08, 0.24, 0.06, 0.09, 0.18, 0xffb040, { glow: true, tilt: [0.1, 0, 0.3] })],
      // A mine cart full of embers.
      [slab(0, 0.13, 0, 0.62, 0.32, 0.42, 0x6b4a30, 1.14, 1.18, { boards: 4 }), mid(0, 0.42, 0, 0.74, 0.05, 0.53, IRON), ...[-0.18, 0.18].flatMap((x) => [-0.21, 0.21].map((z) => turned(x, 0, z, 0.22, 0.22, 0.05, IRON, [[1, 0], [1, 1]], { lying: true }))), ...[[-0.18, 0], [0.06, 0.08], [0.2, -0.08], [0, -0.12]].map(([x, z], i) => rock(x!, 0.38, z!, 0.24, 0.2, 0.22, i % 2 ? 0xff9a48 : 0x4a3430, i)), ball(0.02, 0.4, 0, 0.46, 0.12, 0.3, 0xff8a30, true)],
      [path([[0, 0, 0, 0.09], [0.02, 0.5, 0, 0.08], [0, 0.86, 0, 0.07]], 0x6b4a30), tube(0, 0.6, 0, 0.19, 0.06, 0.19, IRON), ...lamp(0.12, 0.44, 0.08, 0.13)], [path([[0, 0, 0, 0.13], [0, 0.5, 0, 0.14], [0, 0.82, 0, 0.08]], 0x5f7a3a), path([[0.05, 0.3, 0, 0.07], [0.26, 0.36, 0, 0.075], [0.28, 0.62, 0, 0.05]], 0x6a8a42), path([[-0.05, 0.42, 0, 0.065], [-0.22, 0.46, 0, 0.065], [-0.24, 0.66, 0, 0.045]], 0x6a8a42), ball(0, 0.84, 0, 0.13, 0.09, 0.13, 0xf06a5a)],
      [rock(0, 0, 0, 0.32, 0.2, 0.28, 0x4a4650), ...[[0.08, 0.14, 0], [-0.18, 0, 0.14], [0.2, 0, 0.12]].map(([x, y, z], i) => rock(x!, y!, z!, 0.16, 0.13, 0.15, 0xe0a030, i)), ball(0.09, 0.22, 0.02, 0.08, 0.06, 0.08, 0xffc040, true)],
      [[0, 0, 0], [0.2, 0, 0.03], [0.1, 0.17, 0]].flatMap(([x, y, z], i) => [tube(x!, y!, z!, 0.2, 0.2, 0.66, [0x7a5230, 0x6b4628, 0x84592f][i]!, { lying: true }), tube(x!, y! + 0.025, z! + 0.31, 0.15, 0.15, 0.05, 0xb88a58, { lying: true })]),
      [...[0, 0.32].map((x) => mid(x, 0.04, 0, 0.06, 0.07, 0.8, 0x6a6674)), ...[-0.28, 0, 0.28].map((z) => slab(0.16, 0, z, 0.56, 0.05, 0.13, 0x5a3e28)), ...[0, 0.32].flatMap((x) => [-0.28, 0.28].map((z) => ball(x + 0.05, 0.04, z, 0.05, 0.05, 0.05, 0x8a8694)))],
    ],
    hang: [
      // Props of the gallery, with a brace in each corner.
      [...[-0.45, 0.45].flatMap((z) => [path([[0.1, -0.7, z, 0.1], [0.1, 1.95, z, 0.09]], 0x6b4628), tube(0.1, 0.4, z, 0.22, 0.07, 0.22, IRON)]), path([[0.1, 1.98, -0.62, 0.11], [0.1, 1.98, 0.62, 0.11]], 0x7a5230), ...[-1, 1].map((s) => path([[0.1, 1.5, s * 0.42, 0.05], [0.1, 1.9, s * 0.12, 0.05]], 0x5a3a22))],
      [rock(0.02, 0.4, 0, 0.3, 0.5, 0.8, 0x4a3a3a), ...[[-0.2, 0.55, 0.5, 0.5], [0.02, 0.62, 0.62, 0], [0.22, 0.56, 0.4, -0.5]].map(([z, y, h, a], i) => crystal(0.1, y!, z!, 0.18, h!, i === 1 ? 0xffa030 : 0xd86a1c, { glow: true, tilt: [a!, 0, -0.35] }))], [...chain(-0.05, 0.6, 2), path([[0.09, 0.62, -0.05, 0.03], [0.09, 0.42, 0.02, 0.03], [0.09, 0.42, -0.16, 0.03], [0.09, 0.54, -0.2, 0.01]], 0x5e5a68), ...chain(0.3, 1, 2)],
    ],
  },
  rimevault: {
    mood: { sky: 0x5a7890, fogNear: 7, fogFar: 44, ambient: 0xa8c4dc, ground: 0x5c6c80, ambientPower: 1.4, sun: 0xffe0c0, sunPower: 1.2, lamp: 3, air: {
      mist: 0x9cc4e4, density: 0.4, drift: 1.1,
      specks: [{ color: 0xf2faff, count: 620, size: 0.08, rise: -1.0, wind: 0.8, sway: 0.4, flicker: 0 }, { color: 0x8adcff, count: 80, size: 0.06, rise: 0.1, wind: 0.3, sway: 0.3, flicker: 1, glow: true }],
    } },
    abyss: { color: 0x2a8cff, power: 0.9 },
    floor: [0x9aa8b2, 0x8c9ca8, 0xb4c0c8], wall: [0x64788a, 0xc4d2dc], lamp: 0xff9a3c, pool: 0x6ac8f0, lava: false, aurora: [0x4affb0, 0xc88aff],
    deco: [
      [crystal(0, 0, 0, 0.27, 0.86, 0x2ea8ff, { glow: true }), crystal(0.2, 0, 0.1, 0.18, 0.5, 0x5cc8ff, { glow: true, tilt: [0.1, 0, -0.35] }), crystal(-0.17, 0, 0.08, 0.15, 0.4, 0x5cc8ff, { glow: true, tilt: [0.15, 0, 0.35] }), ball(0, -0.06, 0.02, 0.6, 0.16, 0.5, 0xe4f4fc)],
      [ball(0, -0.14, 0, 0.74, 0.38, 0.66, 0xe4f4fc), ball(0.24, -0.08, 0.16, 0.4, 0.24, 0.36, 0xf4fbff)], [...crate(0, 0, 0, 0.46, 0x7a5636), ball(0, 0.4, 0, 0.44, 0.14, 0.44, 0xeaf6fc)],
      [[0, 0, 0.56, 0xbfe6ff, 0], [0.18, 0.08, 0.36, 0x9ad4f8, -0.4], [-0.16, 0.1, 0.42, 0xd8f2ff, 0.35], [0.03, -0.16, 0.3, 0xbfe6ff, 0.1]].map(([x, z, h, c, a]) => crystal(x!, 0, z!, 0.17, h!, c!, { tilt: [0, 0, a!] })), [ball(0, -0.12, 0, 1, 0.26, 0.6, 0xeaf6fc), ball(0.12, -0.02, 0.02, 0.56, 0.22, 0.4, 0xf6fcff), ball(-0.3, -0.05, 0.16, 0.34, 0.18, 0.28, 0xf6fcff)],
      [...barrel(0, 0, 0, 0.42, 0.5, 0x6a5a50), ball(0, 0.44, 0, 0.4, 0.14, 0.4, 0xeaf6fc)], 
      // Somebody was here before and had time to spare.
      [ball(0, -0.04, 0, 0.56, 0.48, 0.56, 0xeef4f8), ball(0, 0.36, 0, 0.4, 0.36, 0.4, 0xf4f8fc), ball(0, 0.66, 0, 0.29, 0.28, 0.29, 0xf8fcff), turned(0, 0.76, 0.18, 0.06, 0.06, 0.2, 0xe87a2a, [[1, 0], [0, 1]], { lying: true }), ...[-0.06, 0.06].map((x) => ball(x, 0.82, 0.12, 0.04, 0.04, 0.03, 0x2a2422)), ...[0.44, 0.56].map((y) => ball(0, y, 0.18, 0.05, 0.05, 0.04, 0x2a2422)), ...[-1, 1].map((e) => path([[e * 0.16, 0.52, 0, 0.02], [e * 0.42, 0.66, 0.05, 0.012]], DARK)), tube(0, 0.93, 0, 0.3, 0.03, 0.3, 0x4a3426), tube(0, 0.94, 0, 0.19, 0.15, 0.19, 0x4a3426)],
    ],
    hang: [
      [ball(0.02, 1.84, 0, 0.3, 0.3, 1.24, 0xf2faff), ...[[-0.45, 0.8], [-0.27, 1.2], [-0.08, 0.6], [0.1, 1], [0.27, 0.5], [0.44, 0.85]].map(([z, h], i) => turned(0.1, 1.98 - h!, z!, 0.15, h!, 0.15, i % 2 ? 0xe4f6ff : 0xb8dcf8, [[0, 0], [0.36, 0.35], [0.7, 0.75], [1, 1]], { sides: 6 }))], cloth(0x8a2f2a, 0xf0dcb0),
      [[-0.24, 0.45, 0.5, 0.5], [0, 0.6, 0.8, 0], [0.24, 0.5, 0.42, -0.5]].map(([z, y, h, a], i) => crystal(0.06, y!, z!, 0.22, h!, i === 1 ? 0x4a94c0 : 0x2a78b0, { glow: true, tilt: [a!, 0, -0.35] })),
    ],
  },
  umbralkeep: {
    mood: { sky: 0x2c1238, fogNear: 5, fogFar: 36, ambient: 0xa884c8, ground: 0x442850, ambientPower: 3.2, sun: 0xffa8d0, sunPower: 1.7, lamp: 3, air: {
      mist: 0x7a48b8, density: 0.46, drift: 0.6,
      specks: [{ color: 0xc46aff, count: 190, size: 0.08, rise: 0.45, wind: 0.0, sway: 1.1, flicker: 0.9, glow: true }, { color: 0x6a4a94, count: 160, size: 0.07, rise: 0.3, wind: 0.2, sway: 0.8, flicker: 0 }],
    } },
    abyss: { color: 0x9a34ff, power: 1.2 },
    floor: [0x5c5a54, 0x50584a, 0x6c5474], wall: [0x4c4250, 0x5e6a48], lamp: 0xff7426, pool: 0x9a3cff, lava: true, aurora: [0xa044ff, 0x2affc0],
    deco: [
      [turned(0, 0, 0, 0.32, 0.92, 0.32, 0x3c3450, [[1, 0], [0.9, 0.08], [0.4, 0.16], [0.32, 0.75], [0.7, 0.88], [0.8, 1]]), ...flame(0, 0.9, 0, 0.2, 0.32, 0xa848ff)], [slab(0, 0, 0, 0.7, 0.28, 0.44, 0x5a4a6c, 0.94, 0.92), ...skull.slice(0, 5).map((b) => ({ ...b, y: b.y + 0.27 }))], [turned(0, 0, 0, 0.5, 0.17, 0.5, 0x6a4a9a, [[0.8, 0], [1, 0.4], [0.7, 1]]), ...[-0.2, 0.2].map((x) => ball(x, 0.05, 0.16, 0.07, 0.08, 0.07, 0xb08a3a))],
      [...mushroom(0, 0, 0.42, 0.5, 0x8a3aa0, true), ...mushroom(0.26, 0.12, 0.24, 0.28, 0x8a3aa0, true), ...mushroom(-0.2, 0.18, 0.16, 0.2, 0xa04ab0, true)],
      [...candle(0, 0, 0, 0.26), ...candle(0.16, 0, 0.06, 0.16), ...candle(-0.1, 0, 0.13, 0.11), ball(0.04, -0.02, 0.04, 0.36, 0.05, 0.3, 0xd8ccb8)], [slab(0, 0, 0, 0.48, 0.14, 0.48, 0x5e5878), turned(0, 0.14, 0, 0.36, 0.58, 0.36, 0x746e90, [[1, 0], [0.86, 0.1], [0.84, 0.9], [0.8, 1]], { sides: 10 }), rock(0.03, 0.66, 0.02, 0.26, 0.13, 0.26, 0x5e5878), rock(0.32, 0, 0.18, 0.2, 0.14, 0.18, 0x746e90, 1)], [...[0, 1.3, 2.6, 3.9, 5.2].map((a) => path([[0, 0.3, 0, 0.09], [Math.cos(a) * 0.24, 0.26, Math.sin(a) * 0.24, 0.06], [Math.cos(a) * 0.46, -0.02, Math.sin(a) * 0.46, 0.03]], 0x4a3a40)), turned(0, 0.2, 0, 0.26, 0.4, 0.26, 0x54424a, [[1, 0], [0.8, 0.5], [0.9, 1]], { sides: 7 })],
    ],
    hang: [
      [...cloth(0x5a1f6a, 0xb08a3a), crystal(0.12, 1.1, 0, 0.13, 0.32, 0xe08cff, { glow: true })],
      // A tall window with a pointed arch.
      [sheet([[[0.03, 0.55, -0.24], [0.03, 0.55, 0.24]], [[0.03, 1.3, -0.24], [0.03, 1.3, 0.24]], [[0.03, 1.6, -0.15], [0.03, 1.6, 0.15]], [[0.03, 1.8, 0], [0.03, 1.8, 0]]], 0x9a54ff, true), path([[0.05, 0.5, -0.26, 0.05], [0.05, 1.3, -0.26, 0.05], [0.05, 1.62, -0.16, 0.05], [0.05, 1.84, 0, 0.05], [0.05, 1.62, 0.16, 0.05], [0.05, 1.3, 0.26, 0.05], [0.05, 0.5, 0.26, 0.05]], 0x84809c), path([[0.06, 0.55, 0, 0.022], [0.06, 1.75, 0, 0.022]], 0x3a3650), ...[0.85, 1.2].map((y) => path([[0.06, y, -0.24, 0.022], [0.06, y, 0.24, 0.022]], 0x3a3650)), slab(0.08, 0.42, 0, 0.18, 0.09, 0.7, 0x84809c)],
      [...shelf(0.7, 0, 0.8, TIMBER), ...candle(0.13, 0.77, -0.24, 0.24), ...candle(0.12, 0.77, 0.02, 0.15), ...skull.slice(0, 5).map((b) => ({ ...b, x: b.x + 0.13, y: b.y + 0.76, z: b.z * 0.9 + 0.26 }))],
    ],
  },
}

interface Spot { x: number; y: number; z: number; turn: number; size: number }

/** Soft noise from 0 to 1 in patches of about `scale` tiles, for meadows, moss and worn ground. */
function patches(x: number, z: number, scale: number, salt: number): number {
  const fx = x / scale
  const fz = z / scale
  const i = Math.floor(fx)
  const j = Math.floor(fz)
  const ease = (t: number) => t * t * (3 - 2 * t)
  const a = ease(fx - i)
  const b = ease(fz - j)
  const near = hash(i, j, salt) * (1 - a) + hash(i + 1, j, salt) * a
  const far = hash(i, j + 1, salt) * (1 - a) + hash(i + 1, j + 1, salt) * a
  return near * (1 - b) + far * b
}

/** Small things cast no shadow: nobody would see it, and it would be drawn twice. */
function scatter(root: THREE.Group, model: Merged, spots: Spot[], shadow = true) {
  if (!spots.length) return
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  for (const [geometry, material] of [[model.solid, blockMaterial()], [model.glow, glowMaterial()]] as const) {
    if (!geometry) continue
    const mesh = new THREE.InstancedMesh(geometry, material, spots.length)
    spots.forEach((s, i) => {
      m.compose(new THREE.Vector3(s.x, s.y, s.z), q.setFromAxisAngle(up, s.turn), new THREE.Vector3(s.size, s.size, s.size))
      mesh.setMatrixAt(i, m)
    })
    mesh.receiveShadow = material === blockMaterial()
    mesh.castShadow = shadow && mesh.receiveShadow
    mesh.computeBoundingSphere()
    root.add(mesh)
  }
}

/** The lake, the lava or the ice around the land. */
const DEEP = -2.2
export interface Scenery { root: THREE.Group; mood: Mood; lamps: Lamp[]; /** Main ground colour. */ ground: number; /** Where lava throws up sparks. */ vents: { x: number; y: number; z: number }[] }

export function dungeonScenery(id: DungeonId, w: number, h: number, solid: Uint8Array): Scenery {
  const theme = THEMES[id]
  const wild = WILDS[id]
  const root = new THREE.Group()
  const pooled = (x: number, z: number) => x >= 0 && z >= 0 && x < w && z < h && (solid[z * w + x] === HAZARD || solid[z * w + x] === WATER)
  const wall = (x: number, z: number) => x < 0 || z < 0 || x >= w || z >= h || solid[z * w + x] === SOLID
  /**
   * The camera looks along -x and -z, so a wall hides floor on those sides.
   * Such walls stay low; walls with nothing behind them rise.
   */
  /** One wall tile alone in a room is a broken column, not a cube. */
  const alone = (x: number, z: number) => wall(x, z) && x >= 0 && z >= 0 && x < w && z < h && ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => wall(x + i!, z + j!))
  const height = (x: number, z: number) => {
    if (alone(x, z)) return 0
    if (!wall(x, z)) return pooled(x, z) ? -1 : 0
    let near = 9
    let hidden = 9
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
      if (wall(x + i, z + j)) continue
      const d = Math.max(Math.abs(i), Math.abs(j))
      near = Math.min(near, d)
      if (i <= 0 && j <= 0) hidden = Math.min(hidden, d)
    }
    if (near > 4) return NaN
    if (hidden < 9) return Math.max(1, hidden - 1)
    // Cliffs and banks rise and fall in long waves.
    return wild.rise * (0.8 + patches(x, z, 4, 51) * 0.6)
  }
  root.add(terrain({
    w, h, pad: 3, height,
    color: (x, z, top, level) => {
      const n = hash(x, z, 3)
      if (level <= -1 && top) return mixHex(theme.pool, theme.floor[2], 0.5)
      if (level <= 0 && top) {
        const base = mixHex(theme.floor[0], theme.floor[1], Math.min(1, Math.max(0, patches(x, z, 5, 77) * 2.4 - 0.7)) * 0.8 + n * 0.2)
        // Grass, soot, snow or moss grows in patches, thicker along the edges.
        const grown = patches(x, z, 4, 23) + (wall(x - 1, z) || wall(x, z - 1) ? 0.16 : 0)
        return mixHex(base, theme.floor[2], Math.min(0.9, Math.max(0, grown - 0.5) * 3.2))
      }
      if (top) return mixHex(theme.wall[0], theme.wall[1], 0.35 + patches(x, z, 3, 67) * 0.65)
      // Layers of rock run through a whole cliff.
      const side = mixHex(theme.wall[0], theme.wall[1], hash(Math.round(level), 3, 5) * 0.5 + n * 0.15)
      // Below the floor the walls catch the light from the depth.
      return level <= 0 ? mixHex(side, theme.abyss.color, level <= -1 ? 0.75 : 0.4) : side
    },
  }))
  /** True where floor lies further back, up to the height of a tree. */
  const blocks = (x: number, z: number) => [1, 2, 3, 4, 5].some((d) => !wall(x - d, z - d) || !wall(x - d, z - d + 1) || !wall(x - d + 1, z - d))
  const torches: Spot[] = []
  const deco: Spot[][] = theme.deco.map(() => [])
  const hung: Spot[][] = theme.hang.map(() => [])
  const cover: Spot[][] = wild.cover.map(() => [])
  const tall: Spot[][] = wild.tall.map(() => [])
  const ground: Spot[][] = wild.ground.map(() => [])
  const wet: Spot[] = []
  const lone: Spot[] = []
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
    if (pooled(x, z)) wet.push({ x: x + 0.5, y: -1, z: z + 0.5, turn: 0, size: 1 })
    const n = hash(x, z, 11)
    if (alone(x, z)) {
      lone.push({ x: x + 0.5, y: 0, z: z + 0.5, turn: n * 6, size: 1 })
      continue
    }
    if (wall(x, z)) {
      // What grows on the edges makes them a hedge, a scree or a wood instead of a wall.
      const top = height(x, z)
      if (!(top > 0)) continue
      const pick = hash(x, z, 41)
      const inner = [0, 1].every((i) => [0, 1].every((j) => crest(height, x + i, z + j) >= wild.rise * 0.7))
      const y = (crest(height, x, z) + crest(height, x + 1, z) + crest(height, x, z + 1) + crest(height, x + 1, z + 1)) / 4 - 0.05
      // Trees only where nothing behind them could be hidden.
      const back = top >= wild.rise * 0.8 && inner && !blocks(x, z)
      const list = back && n < wild.woods ? tall : n < 0.9 ? cover : null
      const kind = list?.[Math.floor(pick * list.length)]
      kind?.push({ x: x + 0.5 + (list === tall ? pick - 0.5 : 0) * 0.5, y, z: z + 0.5, turn: n * 60, size: list === tall ? 0.8 + pick * 0.45 : top < 1.5 ? 0.85 + n * 0.2 : 0.9 + n * 0.5 })
      continue
    }
    const left = wall(x - 1, z) && !alone(x - 1, z)
    const back = wall(x, z - 1) && !alone(x, z - 1)
    const edge = left || back
    if (edge && (x * 3 + z * 5) % 13 === 0 && torches.every((t) => Math.abs(t.x - x) + Math.abs(t.z - z) > 6)) {
      torches.push({ x: x + (left ? 0.14 : 0.5), y: 0, z: z + (back ? 0.14 : 0.5), turn: 0, size: 1 })
      continue
    }
    // Only walls that stand high enough carry something, and only on the sides the camera sees.
    const high = left ? Math.min(crest(height, x, z), crest(height, x, z + 1)) : back ? Math.min(crest(height, x, z), crest(height, x + 1, z)) : 0
    if (left !== back && high >= Math.max(2.4, wild.rise * 0.8) && hash(x, z, 29) < 0.4 && hung.every((list) => list.every((o) => Math.abs(o.x - x) + Math.abs(o.z - z) > 3))) {
      hung[Math.floor(hash(x, z, 37) * hung.length)]!.push(left ? { x, y: 0.7, z: z + 0.5, turn: 0, size: 1 } : { x: x + 0.5, y: 0.7, z, turn: -Math.PI / 2, size: 1 })
    }
    if (solid[z * w + x] === 0 && !edge && hash(x, z, 53) < 0.3) ground[Math.floor(hash(x, z, 59) * ground.length)]!.push({ x: x + 0.2 + n * 0.6, y: 0, z: z + 0.2 + hash(x, z, 61) * 0.6, turn: n * 90, size: 0.75 + n * 0.5 })
    if (solid[z * w + x] === 0 && n < (edge ? 0.42 : 0.03)) {
      const kind = Math.floor(hash(x, z, 17) * deco.length)
      // Close to the wall, where nobody walks through it.
      deco[kind]!.push({ x: x + (left ? 0.26 : 0.3 + n), y: 0, z: z + (back ? 0.26 : 0.35 + n * 0.5), turn: edge ? Math.floor(n * 40) * (Math.PI / 2) : n * 160, size: 0.8 + n * 0.6 })
    }
  }
  scatter(root, merge(torchBoxes), torches)
  scatter(root, merge(wild.lone, true), lone)
  wild.cover.forEach((boxes, i) => scatter(root, merge(boxes), cover[i]!, false))
  wild.tall.forEach((boxes, i) => scatter(root, merge(boxes), tall[i]!))
  wild.ground.forEach((boxes, i) => scatter(root, merge(boxes), ground[i]!, false))
  theme.deco.forEach((boxes, i) => scatter(root, merge(boxes), deco[i]!))
  theme.hang.forEach((boxes, i) => scatter(root, merge(boxes), hung[i]!, false))
  if (wet.length) {
    const tiles = wet.map((s) => ({ x: s.x - 0.5, z: s.z - 0.5 }))
    const material = liquidMaterial({ lava: theme.lava, color: theme.pool, power: theme.lava ? 2.2 : 0.8, shine: theme.aurora?.[1], flow: [0.05, 0.03] }, { x0: 0, z0: 0, w, h, land: (x, z) => !pooled(x, z) })
    root.add(pool(tiles, theme.lava ? -0.2 : -0.14, material))
  }
  root.add(sea(w / 2, DEEP, h / 2, Math.max(w, h) + 90, liquidMaterial({ lava: theme.lava, color: theme.abyss.color, power: theme.abyss.power * (theme.lava ? 0.95 : 0.6), shine: theme.aurora?.[1], flow: [0.25, 0.12] })))
  if (theme.aurora) {
    // Around each pool, where it meets the floor, and in long waves over the sea below.
    const rims: Hem[] = wet.flatMap(({ x, z }) => {
      const [i, j] = [x - 0.5, z - 0.5]
      const sides: [boolean, Hem][] = [[pooled(i - 1, j), [i, j + 1, i, j]], [pooled(i + 1, j), [i + 1, j, i + 1, j + 1]], [pooled(i, j - 1), [i, j, i + 1, j]], [pooled(i, j + 1), [i + 1, j + 1, i, j + 1]]]
      return sides.filter(([open]) => !open).map(([, hem]) => hem)
    })
    if (rims.length && theme.lava) root.add(aurora(rims, -0.2, 2.3, theme.aurora, 1.5))
    root.add(aurora(waves(-26, -26, w + 26, h + 26, 7), DEEP, 3.2, theme.aurora, 0.9))
  }
  const lamps = torches.map((t): Lamp => ({ x: t.x, y: 1.5, z: t.z, color: theme.lamp, power: id === 'rimevault' ? 11 : id === 'embermine' ? 17 : 26, flame: true }))
  // One light for each pool of five tiles. Water only gives a faint shimmer.
  wet.filter((_, i) => i % 5 === 2).forEach((s) => lamps.push({ x: s.x, y: 1.1, z: s.z, color: theme.pool, power: theme.lava ? 40 : 9 }))
  return { root, mood: theme.mood, lamps, ground: theme.floor[0], vents: theme.lava ? wet.map((s) => ({ x: s.x, y: -0.1, z: s.z })) : [] }
}

/** Which field each camp of the campaign stands on, in keeping with its name. */
export const CAMP_LOOKS = [1, 0, 0, 3, 2, 1, 3, 1, 4, 2]
/** Green, autumn, burnt, snowed in, haunted. `bloom` colours flowers and glowing caps, `water` tints the river. */
const FIELDS = [
  { grass: [0x4c6a46, 0x466340, 0x5c7c48], leaf: 0x3f6a48, leaf2: 0x5c7a3c, rock: 0x5a5a56, soil: 0x6e5c42, bloom: [0xf0c04a, 0xe8e0f0, 0xd86a5a], cap: 0x5cf0c8, water: 0x2f9ad0 },
  { grass: [0x6a6248, 0x625a42, 0x7c7048], leaf: 0x8a5a30, leaf2: 0xa87a38, rock: 0x6a5e50, soil: 0x5a4632, bloom: [0xe87a3a, 0xf0d060, 0xc84a3a], cap: 0xffb040, water: 0x3a88a0 },
  { grass: [0x5c5048, 0x544842, 0x705a4c], leaf: 0x6a3a30, leaf2: 0x84503a, rock: 0x4c4440, soil: 0x40342e, bloom: [0xff7a3a, 0xc85a4a, 0xe0b070], cap: 0xff7a2a, water: 0xd8501c },
  { grass: [0x8a9aa6, 0x82929e, 0xa4b4be], leaf: 0x5a7c8a, leaf2: 0x8aa8b4, rock: 0x64707c, soil: 0x6c7680, bloom: [0xc8e8ff, 0x8ab8f0, 0xf4faff], cap: 0x6ad0ff, water: 0x4ab0f0 },
  { grass: [0x4a4254, 0x443c4e, 0x5c4e6c], leaf: 0x5a3a6a, leaf2: 0x7a4a86, rock: 0x3c3648, soil: 0x342c3c, bloom: [0xc87af0, 0x8a6af0, 0xf0a0d8], cap: 0xc070ff, water: 0x8a40e0 },
]
const NIGHT = { fogNear: 6, fogFar: 50, ambient: 0x9cacb0, ground: 0x3c3a34, ambientPower: 2.7, sun: 0xffe2b4, sunPower: 2.7, lamp: 4 }
/** Sky and air for each entry of FIELDS: fireflies, falling leaves, ash, snow, violet spores. */
const SKIES: Pick<Mood, 'sky' | 'air'>[] = [
  { sky: 0x1a2e26, air: {
    mist: 0x8aa88c, density: 0.3, drift: 0.6,
    specks: [{ color: 0xffc860, count: 150, size: 0.09, rise: 0.12, wind: 0.1, sway: 1.3, flicker: 1, glow: true }, { color: 0x7a9a50, count: 50, size: 0.12, rise: -0.5, wind: 0.7, sway: 0.9, flicker: 0 }],
  } },
  { sky: 0x2a2224, air: {
    mist: 0xa08c70, density: 0.36, drift: 0.8,
    specks: [{ color: 0xc8702c, count: 190, size: 0.13, rise: -0.7, wind: 1.0, sway: 0.9, flicker: 0 }, { color: 0xffb040, count: 60, size: 0.08, rise: 0.15, wind: 0.1, sway: 1.2, flicker: 1, glow: true }],
  } },
  { sky: 0x2a1210, air: {
    mist: 0x6c4a44, density: 0.36, drift: 0.9,
    specks: [{ color: 0xff6a20, count: 170, size: 0.08, rise: 0.9, wind: 0.7, sway: 0.6, flicker: 0.8, glow: true }, { color: 0x9a8c88, count: 380, size: 0.07, rise: -0.5, wind: 0.6, sway: 0.5, flicker: 0 }],
  } },
  { sky: 0x1c3454, air: {
    mist: 0xa8c4e4, density: 0.3, drift: 1.2,
    specks: [{ color: 0xf6fbff, count: 720, size: 0.09, rise: -1.2, wind: 1.1, sway: 0.5, flicker: 0 }],
  } },
  { sky: 0x1c1034, air: {
    mist: 0x7c58b0, density: 0.44, drift: 0.7,
    specks: [{ color: 0xc070ff, count: 190, size: 0.09, rise: 0.35, wind: 0.2, sway: 1.1, flicker: 0.9, glow: true }, { color: 0x5a3a6a, count: 120, size: 0.11, rise: -0.45, wind: 0.5, sway: 0.8, flicker: 0 }],
  } },
]

type Field = (typeof FIELDS)[number]
/** What grows and lies around, with its share of the tiles where it may stand. */
const growth = (f: Field): Record<'grass' | 'fern' | 'flower' | 'cap' | 'bush' | 'stump' | 'pebble', Box[]> => ({
  grass: blades(9, 0.3, 0.06, [f.leaf2, f.leaf, mixHex(f.leaf2, 0xffffff, 0.12)]),
  fern: fronds(9, 0.5, f.leaf, f.leaf2),
  flower: f.bloom.flatMap((c, i) => {
    const x = [0, 0.24, -0.18][i]!
    const z = [-0.12, 0.1, 0.2][i]!
    const tall = 0.2 + i * 0.05
    return [path([[x, 0, z, 0.014], [x + 0.02, tall * 0.6, z, 0.012], [x, tall, z, 0.01]], f.leaf), ...blades(2, 0.14, 0.05, [f.leaf2], 0.12).map((b) => ({ ...b, x: b.x + x, z: b.z + z })), ...[0, 1, 2, 3, 4].map((k) => ball(x + Math.cos(k * 1.257) * 0.055, tall - 0.02, z + Math.sin(k * 1.257) * 0.055, 0.085, 0.05, 0.085, c)), ball(x, tall - 0.01, z, 0.06, 0.06, 0.06, mixHex(c, 0x6a4a10, 0.55))]
  }),
  // Only a soft shine: bright spots belong to loot, shots and the lantern.
  cap: [...mushroom(0, 0, 0.26, 0.36, mixHex(f.cap, 0x0a0c14, 0.55), true), ...mushroom(0.24, 0.12, 0.15, 0.22, mixHex(f.cap, 0x0a0c14, 0.55), true), ...mushroom(-0.16, 0.16, 0.1, 0.15, mixHex(f.cap, 0x0a0c14, 0.55), true)],
  bush: [clump(0, -0.08, 0, 0.95, 0.7, f.leaf), clump(0.32, -0.06, 0.26, 0.62, 0.54, f.leaf2, 1), clump(-0.34, -0.06, 0.18, 0.58, 0.5, mixHex(f.leaf, f.leaf2, 0.5), 2), ...[0, 1, 2, 3, 4].map((i) => ball(Math.cos(i * 1.3) * 0.4, 0.22 + (i % 2) * 0.16, Math.sin(i * 1.3) * 0.36 + 0.1, 0.09, 0.09, 0.09, f.bloom[i % 3]!))],
  stump: [turned(0, 0, 0, 0.6, 0.36, 0.6, 0x5a4030, [[1, 0], [0.82, 0.3], [0.78, 1]], { sides: 11 }), tube(0, 0.355, 0, 0.42, 0.02, 0.42, 0xa88458), tube(0, 0.365, 0, 0.24, 0.02, 0.24, 0x94713f), ...[0.3, 2.2, 4.1].map((a) => path([[Math.cos(a) * 0.2, 0.12, Math.sin(a) * 0.2, 0.09], [Math.cos(a) * 0.4, 0.03, Math.sin(a) * 0.4, 0.05], [Math.cos(a) * 0.52, 0, Math.sin(a) * 0.52, 0.015]], 0x5a4030)), ...mushroom(0.3, 0.2, 0.12, 0.15, f.bloom[2]!)],
  pebble: [rock(0, 0, 0, 0.2, 0.1, 0.16, f.rock), rock(0.2, 0, 0.12, 0.12, 0.07, 0.13, mixHex(f.rock, 0xffffff, 0.15), 1), rock(-0.16, 0, 0.16, 0.13, 0.06, 0.11, f.rock, 2)],
})
/** Broken columns and an arch from before the border was dark. */
const ruin = (f: Field): Box[] => {
  const light = mixHex(f.rock, 0xffffff, 0.22)
  const upright = (x: number, h: number): Box[] => [slab(x, 0, 0, 0.76, 0.16, 0.76, f.rock), turned(x, 0.16, 0, 0.62, h, 0.62, light, [[1, 0], [0.84, 0.06], [0.82, 0.5], [0.76, 0.93], [1, 0.97], [1, 1]], { sides: 12 })]
  return [
    ...upright(-0.8, 2.04), ...upright(0.8, 2.04), ...stones(0, 2.2, 0, 2.4, 0.36, 0.64, f.rock, 1), rock(-0.6, 2.52, 0, 0.7, 0.3, 0.5, light), rock(0.4, 2.52, 0.04, 0.4, 0.18, 0.4, f.rock, 1),
    turned(0.8, 0.95, 0.24, 0.3, 0.3, 0.06, f.cap, [[1, 0], [0.7, 1]], { lying: true, glow: true }), tilted(turned(0.05, 0, 0.8, 0.56, 0.72, 0.56, light, [[1, 0], [1, 0.05], [0.94, 0.08], [0.94, 1]], { sides: 12 }), 1.45, 0.4), rock(-0.5, 0, 0.7, 0.36, 0.26, 0.32, f.rock, 2), ball(-0.9, 2.44, 0.1, 0.6, 0.2, 0.5, f.leaf), ball(-1, 0, 0.3, 0.5, 0.26, 0.4, f.leaf2),
  ]
}
const lantern: Box[] = [
  turned(0, 0, 0, 0.36, 0.16, 0.36, IRON, [[1, 0], [0.8, 0.5], [0.4, 1]]), path([[0, 0.1, 0, 0.06], [0, 1.2, 0, 0.05], [0.1, 1.42, 0, 0.045], [0.32, 1.4, 0, 0.035]], DARK), path([[0, 1, 0, 0.03], [0.2, 1.36, 0, 0.025]], DARK), path([[0.32, 1.4, 0, 0.015], [0.32, 1.28, 0, 0.015]], IRON), ...lamp(0.32, 0.87, 0, 0.28, 0xffb040), ...hipped(0.32, 1.17, 0, 0.36, 0.13, 0.36, IRON, 0.1, 0.1, 1),
]
const fence: Box[] = [...[-0.4, 0.4].map((x) => turned(x, 0, 0, 0.15, 0.62, 0.15, 0x5a4030, [[1, 0], [0.9, 0.8], [0, 1]], { sides: 7 })), path([[-0.52, 0.4, 0.05, 0.04], [0, 0.37, 0.06, 0.045], [0.52, 0.41, 0.05, 0.04]], 0x6e5038), path([[-0.52, 0.19, 0.05, 0.04], [0, 0.21, 0.06, 0.045], [0.52, 0.18, 0.05, 0.04]], 0x6e5038), ...[-0.4, 0.4].map((x) => tube(x, 0.36, 0.01, 0.17, 0.07, 0.17, 0xb8a078))]

/** Open ground of a hold: a flat build area with worn tiles, then hills, a river, ruins and woods. */
export function fieldScenery(size: number, margin: number, look: number): Scenery {
  const f = FIELDS[look % FIELDS.length]!
  const root = new THREE.Group()
  const pad = 14
  const rim = (x: number, z: number) => Math.max(-x, -z, x - size + 1, z - size + 1)
  const front = (x: number, z: number) => x >= size || z >= size
  // The river runs along the sides that face the camera, where hills would hide the hold.
  const river = (x: number, z: number) => {
    const r = rim(x, z) + Math.sin((x - z) * 0.23 + look) * 1.4
    return front(x, z) && r > 5.4 && r < 9.6
  }
  const height = (x: number, z: number) => {
    const r = rim(x, z)
    if (r <= 1) return 0
    if (river(x, z)) return -2
    const wave = Math.sin(x * 0.45 + look) + Math.cos(z * 0.38 - look)
    return !front(x, z) ? Math.max(0, Math.round(r * 0.35 + wave * 0.8)) : r > 3 ? -1 : 0
  }
  const inside = (x: number, z: number) => x >= margin && z >= margin && x < size - margin && z < size - margin
  // A trodden path leads from the build area out to the front corner.
  const trodden = (x: number, z: number) => !inside(x, z) && x >= margin && z >= margin && !river(x, z) && Math.abs(x - z + Math.sin((x + z) * 0.22) * 1.6) < 1.5
  root.add(hills({
    w: size, h: size, pad, height,
    color: (x, z, _top, level) => {
      const n = hash(x, z, 21 + look)
      if (level < -1) return mixHex(f.soil, f.water, 0.4)
      if (trodden(x, z)) return mixHex(f.soil, n < 0.3 ? f.rock : f.grass[0]!, 0.25)
      const lush = patches(x, z, 6, 43 + look)
      const worn = patches(x, z, 5, 57 + look)
      const base = inside(x, z) ? ((x + z) % 2 ? f.grass[0]! : f.grass[1]!) : n < 0.3 ? f.grass[2]! : f.grass[0]!
      const meadow = mixHex(base, f.grass[2]!, lush > 0.55 ? 0.7 : lush > 0.42 ? 0.35 : 0)
      return mixHex(meadow, f.soil, worn > 0.74 ? 0.75 : worn > 0.66 ? 0.4 : n < 0.04 ? 0.35 : 0)
    },
  }, mixHex(f.rock, f.soil, 0.35)))
  const level = rolling(height)
  const far = pad + 4
  const shore = { x0: -far, z0: -far, w: size + far * 2, h: size + far * 2, land: (x: number, z: number) => rim(x, z) < pad && !river(x, z) }
  root.add(sea(size / 2, -1.3, size / 2, size + 90, liquidMaterial({ lava: look === 2, color: f.water, power: look === 2 ? 1.6 : 0.75, shine: 0xff2f8a, flow: [0.35, -0.35] }, shore)))
  if (look === 2) root.add(aurora(waves(-pad, -pad, size + pad, size + pad, 3, river), -1.3, 2.6, [0xff7a1c, 0xff2f8a], 1.1))
  const vents: Scenery['vents'] = []
  if (look === 2) for (let z = -pad; z < size + pad; z++) for (let x = -pad; x < size + pad; x++) if (river(x, z)) vents.push({ x: x + 0.5, y: -1.2, z: z + 0.5 })

  const spots: Record<keyof ReturnType<typeof growth> | 'tree' | 'pine' | 'bare' | 'rock' | 'ruin' | 'lantern' | 'fence', Spot[]> = {
    grass: [], fern: [], flower: [], cap: [], bush: [], stump: [], pebble: [], tree: [], pine: [], bare: [], rock: [], ruin: [], lantern: [], fence: [],
  }
  for (let z = -pad; z < size + pad; z++) for (let x = -pad; x < size + pad; x++) {
    if (river(x, z)) continue
    const n = hash(x, z, 31 + look)
    const pick = hash(x, z, 61 + look)
    const r = rim(x, z)
    const spot: Spot = { x: x + 0.3 + pick * 0.4, y: height(x, z), z: z + 0.3 + n * 0.4, turn: Math.floor(n * 1000) * 0.5, size: 0.8 + hash(x, z, 7) * 0.5 }
    spot.y = level(spot.x, spot.z) - (height(x, z) ? 0.05 : 0)
    if (inside(x, z)) {
      // Buildings stand here, so only what is flat enough to vanish under a floor.
      if (n < 0.07) spots.pebble.push({ ...spot, size: 0.8 })
      else if (n > 0.93) spots.grass.push({ ...spot, size: 0.55 })
      continue
    }
    if (trodden(x, z)) {
      if (n < 0.2) spots.pebble.push(spot)
      continue
    }
    const wood = patches(x, z, 5, 71 + look)
    // Trees between the camera and the field would hide it.
    if (r > (front(x, z) ? 11 : 2) && n < 0.05 + wood * 0.16) spots[pick < 0.5 ? 'pine' : pick < 0.9 ? 'tree' : 'bare'].push({ ...spot, size: spot.size * 0.95 })
    else if (r > 1 && n > 0.965) spots.rock.push(spot)
    else if (r > 1 && !front(x, z) && n > 0.94) spots.bush.push(spot)
    else if (r > 1 && n > 0.925) spots.stump.push(spot)
    else if (r > 0 && n > 0.9 && wood > 0.45) spots.cap.push(spot)
    else if (n > 0.83) spots.fern.push(spot)
    else if (n > 0.7 && patches(x, z, 6, 43 + look) > 0.45) spots.flower.push(spot)
    else if (n > 0.42) spots.grass.push(spot)
  }
  // Two gate lanterns on the path, fences at its end and ruins on the hills behind.
  const gate = size - margin + 0.6
  spots.lantern.push({ x: gate + 2.6, y: 0, z: gate - 0.6, turn: 0, size: 1.2 }, { x: gate - 0.6, y: 0, z: gate + 2.6, turn: -Math.PI / 2, size: 1.2 }, { x: margin - 1.5, y: 0, z: margin - 1.5, turn: 0, size: 1.2 })
  for (let i = 0; i < 5; i++) {
    // Just outside the field, so nobody ever walks through them.
    spots.fence.push({ x: size - 4 - i * 1.05, y: 0, z: size + 0.6, turn: 0, size: 1 }, { x: size + 0.6, y: 0, z: size - 4 - i * 1.05, turn: Math.PI / 2, size: 1 })
  }
  for (const [x, z, turn] of [[-5, 12, Math.PI / 2], [18, -5, 0], [-6, -4, Math.PI / 4]] as const) spots.ruin.push({ x: x + 0.5, y: level(x + 0.5, z + 0.5) - 0.1, z: z + 0.5, turn, size: 1.2 })

  const grown = growth(f)
  for (const kind of Object.keys(grown) as (keyof typeof grown)[]) scatter(root, merge(grown[kind]), spots[kind], kind === 'bush' || kind === 'stump')
  scatter(root, merge(treeBoxes(1.2, f.leaf)), spots.tree)
  scatter(root, merge(pine(f.leaf, f.leaf2)), spots.pine)
  scatter(root, merge(bare(f.leaf2)), spots.bare)
  scatter(root, merge([rock(0, -0.04, 0, 1.05, 0.68, 0.95, f.rock), rock(0.24, 0.3, -0.06, 0.66, 0.52, 0.6, mixHex(f.rock, 0xffffff, 0.12), 1), rock(-0.46, -0.04, 0.42, 0.48, 0.34, 0.42, f.rock, 2), ball(-0.18, 0.46, 0.1, 0.5, 0.18, 0.46, f.leaf), ...blades(5, 0.26, 0.06, [f.leaf2]).map((b) => ({ ...b, x: b.x + 0.5, z: b.z + 0.42 }))]), spots.rock)
  scatter(root, merge(ruin(f)), spots.ruin)
  scatter(root, merge(lantern), spots.lantern)
  scatter(root, merge(fence), spots.fence)
  return { root, mood: { ...NIGHT, ...SKIES[look % SKIES.length]! }, lamps: spots.lantern.map((l): Lamp => ({ x: l.x, y: 1.4, z: l.z, color: 0xffa040, power: 16 })), ground: f.grass[0]!, vents }
}
