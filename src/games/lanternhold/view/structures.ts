import { GEAR_TIERS } from '../rules/tiers'
import type { BuildingKind } from '../rules/types'
import { banner, barrel, bolt, crate, crystal, DARK, door, flag, flame, framed, gabled, hipped, IRON, ivy, lamp, pane, plinth, rock, spire, stones, TIMBER, torch, tower, yard } from './pieces'
import type { Lamp } from './stage'
import { ball, hash, hexOf, mid, mixHex, path, sheet, sideways, slab, soft, tilted, tube, turned, type Box } from './voxels'

const PLASTER = 0xc0a57c
const STONE = [0x8c8478, 0x968c7c, 0xa49a88, 0xa89c86, 0xb0a48c]
const TRIM = [0x9a6a3a, 0xb0803c, 0xc89a40, 0xdab04a, 0xffc860]
const ROOF = [0x9a5a36, 0xa44c30, 0x8a3428, 0x3f6440, 0x7a2430]
/** Moss green, the colour of the hold: tents, flags and the coats of its troops. */
export const OURS = 0x4f7a3c

/** The turning top of a tower stands this far from the corner, both ways. */
export const topAt = (kind: BuildingKind) => (kind === 'bombard' ? 1.5 : 1)

/** Pieces of a building with its low corner at 0,0. `top` turns towards the target. */
export function structureBoxes(kind: BuildingKind, level: number): { base: Box[]; top?: Box[] } {
  const l = Math.min(5, Math.max(1, level)) - 1
  const stone = STONE[l]!
  const trim = TRIM[l]!
  const roof = ROOF[l]!
  const pale = mixHex(stone, 0xffffff, 0.18)
  switch (kind) {
    case 'hall': {
      const h = 1.25 + l * 0.16
      const y = 0.4 + h
      const top = y + 0.95
      const glass = 0.62 + l * 0.13
      return {
        base: [
          ...plinth(2, 3.7, 0.3, stone), ...stones(2, 0.28, 2, 3.2, 0.36, 3.2, pale, 2),
          ...framed(2, 0.4, 2, 2.9, h, 2.9, PLASTER), ...hipped(2, y, 2, 3.4, 0.9, 3.4, roof, 0.42, 0.42, 5), mid(2, y - 0.06, 2, 3.3, 0.08, 3.3, TIMBER),
          // The lantern itself, larger with every level.
          tube(2, y + 0.85, 2, 1.5, 0.14, 1.5, trim), turned(2, top, 2, 1.02, glass, 1.02, 0xffa836, [[0.78, 0], [1, 0.3], [1, 0.62], [0.72, 1]], { glow: true }),
          ...[0, 1, 2, 3, 4, 5].map((i) => {
            const [c, s] = [Math.cos((i * Math.PI) / 3), Math.sin((i * Math.PI) / 3)]
            return path([[2 + c * 0.5, top, 2 + s * 0.5, 0.045], [2 + c * 0.58, top + glass * 0.45, 2 + s * 0.58, 0.04], [2 + c * 0.44, top + glass, 2 + s * 0.44, 0.045]], DARK)
          }),
          ...spire(2, top + glass, 2, 1.3, 0.62, mixHex(roof, DARK, 0.25), trim),
          ...door(2, 0.4, 3.47, 0.72, 1.02, pale, 0x7a4a2a), ...[0, 1].map((i) => slab(2, i * 0.2, 3.62 + (1 - i) * 0.14, 1.1 - i * 0.2, 0.2, 0.42, pale)),
          ...[1.02, 2.98].flatMap((x) => pane(x, 0.78, 3.44, 0.34, 0.52, TIMBER)), ...sideways([1.02, 2, 2.98].flatMap((z) => pane(z, 0.78, 3.44, 0.34, 0.52, TIMBER))),
          ...[1.35, 2.65].flatMap((x) => torch(x, 0.5, 3.6, 0.5)),
          ...(l < 2 ? [...barrel(0.55, 0.28, 3.55), ...ivy([3.5, 0.3, 1.3], [3.48, 1.5, 1.4], 12)] : []),
          // A porch on two posts, dormers in the roof, green beside the steps.
          ...[1.42, 2.58].map((x) => turned(x, 0.3, 3.9, 0.15, 1.16, 0.15, TIMBER, [[1, 0], [0.7, 0.12], [0.7, 0.86], [1, 1]])), ...sideways(gabled(3.66, 1.44, 2, 0.62, 0.46, 1.5, roof, PLASTER, { rows: 2 })), ...lamp(2, 1.2, 3.84, 0.16),
          ...dormer(2, y + 0.16, 3.2, roof), ...sideways(dormer(2, y + 0.16, 3.2, roof)),
          clump(0.98, 0.26, 3.72, 0.46, 0.36, 0x54803c), clump(3, 0.26, 3.72, 0.46, 0.36, 0x4a7638, 1), ...[0.9, 1.08, 2.94, 3.1].map((x, i) => ball(x, 0.46, 3.86 - (i % 2) * 0.06, 0.09, 0.08, 0.09, i % 2 ? 0xf0c85a : 0xe8604a)),
          ...(l >= 2 ? [0.5, 3.5].flatMap((x) => banner(x, y - 0.95, 3.9, 0.32, 0.8, OURS, trim)) : []),
          // Towers at the corners from the third level on.
          ...(l >= 2 ? [[0.5, 0.5], [3.5, 0.5], [0.5, 3.5], [3.5, 3.5]].flatMap(([x, z]) => [tower(x!, 0.1, z!, 0.76, y + 0.1, stone), tube(x!, y + 0.12, z!, 0.84, 0.14, 0.84, trim), ...spire(x!, y + 0.26, z!, 0.84, 0.8 + (l - 2) * 0.12, roof, trim)]) : [crate(3.45, 0.28, 3.45, 0.36), barrel(3.5, 0.28, 0.6)].flat()),
          ...(l >= 4 ? [0.5, 3.5].map((x) => ball(x, 0.95, 3.74, 0.18, 0.24, 0.14, 0xffc860, true)) : []),
        ],
      }
    }
    case 'quarry':
      return {
        base: [
          ...yard(1.5, 2.85, 0.14, 0x6e6558, 12),
          rock(0.85, 0.08, 0.85, 1.4, 0.8, 1.3, 0x9a948a, 0.3), rock(0.72, 0.6, 0.68, 0.95, 0.72, 0.85, 0xaaa49a, 1), rock(1.6, 0.08, 0.55, 0.8, 0.6, 0.7, 0x8a847a, 0.8), rock(0.45, 0.08, 1.45, 0.5, 0.42, 0.5, 0xa09a90, 0.4),
          ...(l >= 1 ? [crystal(1.25, 0.5, 0.95, 0.16, 0.46, 0xc8d8e8, { tilt: [0.4, 0, -0.4] }), crystal(1.05, 0.62, 1.12, 0.12, 0.34, 0xe0ecf8, { tilt: [0.6, 0, -0.1] })] : []),
          // Crane with a wheel, a rope and the stone it lifts.
          ...[0.45, 2.45].map((z) => path([[2.62, 0.1, z - 0.1, 0.07], [2.4, 2, z + (z < 1 ? 0.35 : -0.35), 0.055]], TIMBER)), ...[0.45, 2.45].map((z) => path([[2.12, 0.1, z - 0.1, 0.07], [2.4, 2, z + (z < 1 ? 0.35 : -0.35), 0.055]], TIMBER)),
          tube(2.4, 1.93, 1.5, 0.17, 0.17, 1.9, trim, { lying: true }), turned(2.4, 1.72, 2.36, 0.56, 0.56, 0.1, DARK, [[1, 0], [0.8, 0.3], [0.8, 0.7], [1, 1]], { lying: true }), ball(2.4, 1.92, 2.45, 0.14, 0.14, 0.1, trim),
          path([[2.4, 1.95, 1.4, 0.022], [2.4, 1.15, 1.4, 0.022]], 0xc8b48a), rock(2.4, 0.72, 1.4, 0.5, 0.42, 0.46, 0xb4aea4, 0.5), path([[2.15, 0.9, 1.4, 0.02], [2.4, 1.18, 1.4, 0.02], [2.65, 0.9, 1.4, 0.02]], 0xc8b48a),
          // A cart that fills up with the level.
          slab(1.05, 0.34, 2.2, 0.95, 0.36, 0.62, TIMBER, 1.12, 1.15, { boards: 5 }), ...[0.75, 1.35].flatMap((x) => [2.6, 1.8].map((z) => turned(x, 0.12, z, 0.38, 0.38, 0.08, DARK, [[1, 0], [1, 1]], { lying: true }))), ...[0.75, 1.35].map((x) => ball(x, 0.26, 2.66, 0.1, 0.1, 0.06, trim)),
          ...Array.from({ length: 3 + l }, (_, i) => rock(0.74 + (i % 4) * 0.2, 0.6 + (i > 3 ? 0.15 : 0), 2.1 + (i % 2) * 0.2, 0.3, 0.26, 0.28, i % 2 ? 0xb8b2a8 : 0x9c968c, i)),
          path([[1.75, 0.12, 2.55, 0.03], [1.5, 0.8, 2.5, 0.025]], DARK), path([[1.32, 0.74, 2.42, 0.015], [1.5, 0.82, 2.5, 0.045], [1.72, 0.76, 2.58, 0.015]], IRON), ...torch(2.65, 0.1, 2.7, 0.6),
        ],
      }
    case 'emberwell':
      return {
        base: [
          turned(1.5, 0, 1.5, 2.8, 0.2, 2.8, stone, [[1, 0], [0.96, 1]], { sides: 14 }), tower(1.5, 0.18, 1.5, 1.9, 0.56, pale, 0.96),
          turned(1.5, 0.7, 1.5, 2, 0.12, 2, stone, [[0.94, 0], [1, 0.4], [0.94, 1], [0.7, 1]]), turned(1.5, 0.74, 1.5, 1.4, 0.12, 1.4, 0xff7a2a, [[1, 0], [0.9, 0.7], [0, 1]], { glow: true }),
          ...[0, 1, 2].map((i) => ball(1.2 + i * 0.28, 0.8, 1.75 - (i % 2) * 0.35, 0.16, 0.12, 0.16, 0xffc060, true)),
          ...[0.55, 2.45].flatMap((x) => [0.55, 2.45].flatMap((z) => [path([[x, 0.15, z, 0.09], [x, 1.85, z, 0.07]], TIMBER), tilted(mid(x + (x < 1 ? 0.18 : -0.18), 1.5, z, 0.06, 0.5, 0.06, TIMBER), 0, 0, x < 1 ? -0.8 : 0.8)])),
          ...[0.55, 2.45].flatMap((e) => [mid(1.5, 1.78, e, 2.2, 0.11, 0.12, TIMBER), mid(e, 1.78, 1.5, 0.12, 0.11, 2.2, TIMBER)]),
          ...hipped(1.5, 1.88, 1.5, 2.6, 0.62, 2.6, roof, 0.24, 0.24, 4), tube(1.5, 2.5, 1.5, 0.6, 0.1, 0.6, trim), ...flame(1.5, 2.58, 1.5, 0.36, 0.5 + l * 0.08, 0xffa040),
          path([[1.5, 1.8, 1.5, 0.02], [1.5, 1.35, 1.5, 0.02]], 0xc8b48a), turned(1.5, 1.08, 1.5, 0.32, 0.28, 0.32, IRON, [[0.7, 0], [1, 1]]), tube(1.5, 1.33, 1.5, 0.27, 0.04, 0.27, 0xffa040, { glow: true }),
          ...(l >= 2 ? [0.55, 2.45].flatMap((x) => lamp(x, 1.32, 2.62, 0.17)) : []),
        ],
      }
    case 'stonevault':
    case 'embervault': {
      const ember = kind === 'embervault'
      const h = 0.95 + l * 0.12
      const wall = ember ? 0x8a5240 : 0x948a7c
      const bands = [0.55, 2.45]
      return {
        base: [
          ...plinth(1.5, 2.75, 0.22, stone), ...stones(1.5, 0.2, 1.5, 2.3, h, 2.3, wall, 4 + Math.floor(l / 2)),
          ...bands.flatMap((x) => bands.flatMap((z) => [tower(x, 0.18, z, 0.52, h + 0.16, pale, 0.9), turned(x, h + 0.32, z, 0.58, 0.18, 0.58, trim, [[0.9, 0], [1, 0.4], [0.5, 1]])])),
          slab(1.5, h + 0.16, 1.5, 2.46, 0.14, 2.46, trim, 0.97), slab(1.5, h + 0.2, 1.5, 2.2, 0.13, 2.2, mixHex(wall, 0x1a1420, 0.35), 0.98),
          // What lies inside shows through the open top.
          ...(ember
            ? [turned(1.5, h + 0.3, 1.5, 1.6, 0.62, 1.6, 0xff8a36, [[1, 0], [0.96, 0.35], [0.7, 0.75], [0, 1]], { glow: true }), ...[0, 1, 2, 3].map((i) => path([[1.5 + Math.cos(i * 0.785) * 0.8, h + 0.3, 1.5 + Math.sin(i * 0.785) * 0.8, 0.045], [1.5 + Math.cos(i * 0.785) * 0.56, h + 0.78, 1.5 + Math.sin(i * 0.785) * 0.56, 0.04], [1.5, h + 0.96, 1.5, 0.05], [1.5 - Math.cos(i * 0.785) * 0.56, h + 0.78, 1.5 - Math.sin(i * 0.785) * 0.56, 0.04], [1.5 - Math.cos(i * 0.785) * 0.8, h + 0.3, 1.5 - Math.sin(i * 0.785) * 0.8, 0.045]], IRON)), ball(1.5, h + 0.9, 1.5, 0.22, 0.22, 0.22, trim)]
            : [[1.1, 1.1, 0.72], [1.85, 1.15, 0.66], [1.2, 1.85, 0.68], [1.9, 1.9, 0.7], [1.5, 1.5, 0.8]].map(([x, z, w], i) => rock(x!, h + (i === 4 ? 0.52 : 0.24), z!, w!, w! * 0.72, w!, i % 2 ? 0xb8bfc8 : 0xa8b0ba, i))),
          ...door(1.5, 0.2, 2.66, 0.72, 0.86, trim, 0x5a3e2c), ...[1.2, 1.5, 1.8].map((x) => bolt(x, 0.62, 2.72)), turned(1.5, 0.52, 2.7, 0.24, 0.24, 0.08, trim, [[1, 0], [0.7, 1]], { lying: true }),
          ...sideways([...pane(1.5, 0.62, 2.63, 0.28, 0.34, IRON, ember ? 0xff7a2a : 0xffb860)]),
        ],
      }
    }
    case 'hut':
      return {
        base: [
          ...plinth(1, 1.7, 0.16, stone), ...framed(1, 0.14, 1, 1.24, 0.72, 1.24, PLASTER), ...gabled(1, 0.84, 1, 1.72, 0.72, 1.62, 0xc89a48, PLASTER, { rows: 5 }),
          ...door(1, 0.14, 1.63, 0.36, 0.58, TIMBER, 0x7a4a2a), ...sideways(pane(1, 0.36, 1.62, 0.26, 0.32, TIMBER)),
          ...stones(0.62, 1.1, 0.62, 0.26, 0.72, 0.26, stone, 3), ...ivy([1.66, 0.14, 0.44], [1.66, 0.86, 0.5], 8),
          // Firewood under the eaves and a little roof over the door.
          ...[[0.22, 0], [0.22, 0.13], [0.22, 0.26], [0.34, 0.065], [0.34, 0.195]].map(([x, h], i) => tube(x!, 0.1 + h!, 0.95, 0.14, 0.14, 0.62, i % 2 ? 0x8a6238 : 0x74502e, { lying: true })), tilted(slab(1, 0.8, 1.74, 0.62, 0.05, 0.3, 0xa87a3c, 1, 1, { boards: 4 }), 0.4), ...[0.74, 1.26].map((x) => path([[x, 0.6, 1.64, 0.02], [x, 0.78, 1.82, 0.018]], TIMBER)),
          // A box of flowers under the window.
          ...sideways([mid(1, 0.25, 1.72, 0.36, 0.1, 0.12, TIMBER), ...[-0.12, -0.04, 0.05, 0.13].map((x, i) => ball(1 + x, 0.33, 1.73, 0.1, 0.09, 0.1, i % 2 ? 0xe86a5a : 0xf0c85a))]), ...barrel(1.72, 0.05, 1.7, 0.24, 0.3), path([[0.3, 0.1, 1.72, 0.022], [0.34, 0.7, 1.64, 0.02]], TIMBER), mid(0.34, 0.66, 1.66, 0.2, 0.1, 0.09, IRON),
        ],
      }
    case 'camp':
      return {
        base: [
          ...yard(2, 3.7, 0.1, 0x6e5a40, 16),
          ...Array.from({ length: 9 }, (_, i) => rock(2 + Math.cos(i * 0.698) * 0.46, 0.08, 2 + Math.sin(i * 0.698) * 0.46, 0.24, 0.16, 0.22, i % 2 ? 0x6a665e : 0x5a5652, i)),
          ...[0.3, 1.35, 2.4].map((a) => path([[2 - Math.cos(a) * 0.36, 0.14, 2 - Math.sin(a) * 0.36, 0.055], [2 + Math.cos(a) * 0.36, 0.2, 2 + Math.sin(a) * 0.36, 0.055]], DARK)), ...flame(2, 0.2, 2, 0.46, 0.66, 0xff9030),
          // One tent more in our colours with every level.
          ...[[0.98, 0.98], [3.02, 0.98], [0.98, 3.02]].flatMap(([x, z], i) => {
            const cloth = i <= l ? OURS : 0x9a8a68
            return [
              slab(x!, 0.08, z!, 1.24, 1, 1.24, cloth, 0.03, 1, { boards: 1 }), sheet([0, 0.25, 0.5, 0.75, 1].map((t) => [-0.02, 1.02].map((v) => [x! + 0.02 + 0.64 * t + Math.sin(t * Math.PI) * -0.03, 1.12 - t * 1.02, z! - 0.66 + v * 1.32] as const)), mixHex(cloth, 0xffffff, 0.14)),
              path([[x!, 1.08, z! - 0.7, 0.03], [x!, 1.08, z! + 0.7, 0.03]], TIMBER), slab(x!, 0.08, z! + 0.61, 0.5, 0.66, 0.05, 0x2c2430, 0.05, 1), ...[-1, 1].map((s) => path([[x! + s * 0.66, 0.06, z! + 0.62, 0.022], [x!, 1.14, z! + 0.64, 0.028], [x! - s * 0.08, 1.26, z! + 0.64, 0.02]], TIMBER)),
              ...(i <= l ? [path([[x! + 0.5, 0.42, z! - 0.6, 0.025], [x! + 0.5, 0.42, z! + 0.62, 0.025]], trim)] : []),
            ]
          }),
          path([[3.3, 0.05, 3.3, 0.05], [3.3, 1.9 + l * 0.15, 3.3, 0.035]], TIMBER), flag(3.3, 1.35 + l * 0.15, 3.3, 0.5, 0.42, OURS), ball(3.3, 1.88 + l * 0.15, 3.3, 0.12, 0.12, 0.12, trim),
          ...[2.5, 2.75, 3].map((x) => path([[x, 0.08, 3.4, 0.022], [2.75, 0.95, 3.2, 0.018]], TIMBER)), ...crate(3.45, 0.08, 2.5, 0.32), ...barrel(2.35, 0.08, 3.3, 0.28, 0.36),
        ],
      }
    case 'barracks':
      return {
        base: [
          ...plinth(1.5, 2.75, 0.24, stone), ...stones(1.5, 0.22, 1.5, 2.2, 0.5, 2.2, pale, 2), ...framed(1.5, 0.7, 1.5, 2.2, 0.66, 2.2, 0xa88a62), ...gabled(1.5, 1.34, 1.5, 2.72, 0.95, 2.7, roof, 0xa88a62, { rows: 5, trim: l >= 2 ? trim : TIMBER }),
          ...door(1.5, 0.22, 2.61, 0.74, 0.96, trim, 0x6a4228), ...[0.72, 2.28].flatMap((x) => [turned(x, 0.62, 2.66, 0.5, 0.5, 0.1, OURS, [[1, 0], [0.92, 0.5], [0.3, 1]], { lying: true }), turned(x, 0.6, 2.64, 0.55, 0.55, 0.06, trim, [[1, 0], [1, 1]], { lying: true }), ball(x, 0.79, 2.74, 0.16, 0.16, 0.1, trim)]),
          ...sideways([0.85, 2.1].flatMap((z) => pane(z, 0.8, 2.62, 0.3, 0.44, TIMBER))),
          // Two blades cross in the gable.
          ...sideways([-0.7, 0.7].map((a) => turned(1.5, 1.42, 2.76, 0.09, 0.66, 0.03, 0xb8c2d0, [[0.5, 0], [0.5, 0.2], [1, 0.24], [0.9, 0.8], [0, 1]], { sides: 4, tilt: [0, 0, a] }))),
          ...[2.35, 2.5, 2.65].map((x) => path([[x, 0.22, 2.74, 0.02], [x + 0.04, 1.16, 2.62, 0.016]], TIMBER)), ...torch(0.36, 0.2, 2.68, 0.5), ...ivy([2.64, 0.24, 0.42], [2.62, 1.2, 0.5], 11),
          ...(l >= 1 ? sideways(banner(1.48, 0.62, 2.66, 0.32, 0.62, OURS, trim)) : []), ...(l >= 3 ? [0.16, 2.84].map((x) => ball(x, 2.16, 1.5, 0.22, 0.22, 0.22, trim)) : []),
        ],
      }
    case 'forge':
      return {
        base: [
          ...plinth(1.5, 2.75, 0.22, stone), ...stones(1.05, 0.2, 1.05, 1.55, 1.15, 1.55, 0x64585e, 5), ...hipped(1.05, 1.34, 1.05, 1.8, 0.42, 1.8, roof, 0.56, 0.56, 3),
          ...stones(1, 1.6, 1, 0.8, 0.9 + l * 0.12, 0.8, 0x54484e, 4, 0.2), turned(1, 2.48 + l * 0.12, 1, 0.8, 0.12, 0.8, stone, [[0.9, 0], [1, 0.5], [0.8, 1]], { sides: 8 }), ...flame(1, 2.56 + l * 0.12, 1, 0.34, 0.3, 0xff7a2a),
          ...door(1.05, 0.26, 1.84, 0.7, 0.74, pale, 0xff9030, true), ...[0.85, 1.05, 1.25].map((x) => path([[x - 0.06, 0.28, 1.92, 0.04], [x + 0.05, 0.36, 1.92, 0.04]], DARK)), path([[0.7, 0.3, 1.94, 0.02], [1.4, 0.3, 1.94, 0.02]], IRON),
          // The anvil on its block.
          turned(2.2, 0.2, 2.1, 0.5, 0.34, 0.5, 0x6e4e34, [[1, 0], [0.92, 1]]), slab(2.2, 0.52, 2.1, 0.36, 0.14, 0.26, 0x3c3e48, 0.62, 0.7), slab(2.16, 0.64, 2.1, 0.52, 0.16, 0.28, 0x7a828e, 1.1, 1.06), path([[2.42, 0.74, 2.1, 0.08], [2.68, 0.77, 2.1, 0.015]], 0x7a828e),
          mid(2.1, 0.8, 2.1, 0.36, 0.035, 0.06, 0xff9a40, true), path([[1.85, 0.86, 2.28, 0.02], [2.2, 0.86, 2.16, 0.02]], TIMBER), mid(2.22, 0.8, 2.15, 0.12, 0.12, 0.2, IRON),
          slab(2.3, 0.2, 0.85, 0.6, 0.4, 0.95, TIMBER, 1.08, 1.05, { boards: 4 }), slab(2.3, 0.56, 0.85, 0.52, 0.06, 0.86, 0x3a5a70), ...barrel(2.5, 0.2, 1.52, 0.3, 0.4),
          ...[0.55, 0.8, 1.05].map((z, i) => path([[1.92, 0.2, z, 0.022], [1.86, 1, z, 0.018]], i === 1 ? trim : IRON)), ...torch(2.65, 0.2, 2.65, 0.55),
        ],
      }
    case 'workbench': {
      const ore = hexOf(GEAR_TIERS[l]!.color)
      return {
        base: [
          ...plinth(1, 1.76, 0.14, stone),
          // The bench itself, with a half-made blade, an anvil and the best ore it can work.
          ...[0.34, 1.66].flatMap((x) => [0.84, 1.54].map((z) => turned(x, 0.12, z, 0.16, 0.54, 0.16, DARK, [[0.8, 0], [0.6, 0.2], [1, 0.55], [0.7, 0.8], [1, 1]]))), slab(1, 0.64, 1.19, 1.6, 0.13, 1.08, 0x80583a, 1, 1, { boards: 5 }), mid(1, 0.62, 1.74, 1.6, 0.07, 0.05, trim),
          { ...turned(0.8, 0.79, 1.38, 0.2, 0.05, 0.86, ore, [[0.8, 0], [1, 0.12], [0.85, 0.75], [0, 1]], { sides: 4, lying: true }), tilt: [0, Math.PI / 2, 0] }, path([[0.34, 0.81, 1.24, 0.02], [0.36, 0.81, 1.38, 0.032], [0.34, 0.81, 1.52, 0.02]], 0xc99a3f), path([[0.2, 0.81, 1.38, 0.03], [0.36, 0.81, 1.38, 0.03]], DARK),
          slab(1.44, 0.76, 1.12, 0.26, 0.12, 0.22, 0x3c3e48, 0.65), slab(1.42, 0.86, 1.12, 0.4, 0.13, 0.24, 0x7a828e, 1.1), path([[1.6, 0.94, 1.12, 0.06], [1.8, 0.97, 1.12, 0.012]], 0x7a828e),
          rock(0.48, 0.75, 0.94, 0.36, 0.26, 0.32, ore), rock(0.76, 0.75, 0.9, 0.22, 0.17, 0.2, mixHex(ore, 0xffffff, 0.2), 1), crystal(0.5, 0.92, 0.92, 0.12, 0.26, ore, { glow: l >= 3, tilt: [0.1, 0, 0.25] }),
          // Tool wall and roof grow with the level.
          ...[0.26, 1.74].map((x) => path([[x, 0.12, 0.28, 0.075], [x, 1.9, 0.28, 0.065]], DARK)), slab(1, 0.86, 0.26, 1.36, 0.88, 0.07, TIMBER, 1, 1, { boards: 6 }),
          path([[0.55, 1.02, 0.34, 0.025], [0.55, 1.5, 0.34, 0.022]], 0x8a6238), mid(0.55, 1.44, 0.35, 0.26, 0.13, 0.11, 0x7a828e), turned(1, 0.98, 0.35, 0.1, 0.66, 0.03, ore, [[0.4, 0], [0.4, 0.2], [1, 0.24], [0.9, 0.8], [0, 1]], { sides: 4 }), turned(1.4, 1.14, 0.35, 0.34, 0.34, 0.05, trim, [[1, 0], [0.9, 1]], { lying: true, sides: 12 }), turned(1.4, 1.22, 0.4, 0.18, 0.18, 0.02, DARK, [[1, 0], [1, 1]], { lying: true }),
          ...Array.from({ length: 3 }, (_, i) => tilted(slab(1, 1.96 - i * 0.075, 0.22 + i * (0.24 + l * 0.02), 1.86, 0.05, 0.3 + l * 0.02, roof, 1, 1, { boards: 6 + (i % 2) }), 0.26)),
          ...lamp(1.74, 1.32, 0.5, 0.17), path([[1.74, 1.72, 0.3, 0.02], [1.74, 1.66, 0.5, 0.02], [1.74, 1.55, 0.5, 0.015]], IRON),
        ],
      }
    }
    case 'arrow': {
      const h = 1.8 + l * 0.16
      const y = h + 0.3
      return {
        base: [
          ...plinth(1, 1.66, 0.22, stone), tower(1, 0.2, 1, 1.4, h - 0.1, pale, 0.8), tube(1, 0.98, 1, 1.22, 0.1, 1.22, TIMBER),
          // Brackets carry the platform.
          ...Array.from({ length: 8 }, (_, i) => [Math.cos(i * 0.785), Math.sin(i * 0.785)] as const).map(([c, s]) => path([[1 + c * 0.52, y - 0.42, 1 + s * 0.52, 0.045], [1 + c * 0.76, y - 0.02, 1 + s * 0.76, 0.045]], TIMBER)),
          turned(1, y - 0.02, 1, 1.74, 0.18, 1.74, 0x80583a, [[0.94, 0], [1, 0.3], [1, 1]], { sides: 16 }),
          ...Array.from({ length: 8 }, (_, i) => [Math.cos(i * 0.785 + 0.39), Math.sin(i * 0.785 + 0.39)] as const).map(([c, s]) => tilted(slab(1 + c * 0.73, y + 0.12, 1 + s * 0.73, 0.18, 0.34, 0.34, merlon(l, trim, stone), 0.9), 0, -Math.atan2(s, c))),
          ...pane(1, 1.18, 1.58, 0.17, 0.42, TIMBER), ...sideways(pane(1, 1.18, 1.58, 0.17, 0.42, TIMBER)), ...door(1, 0.2, 1.66, 0.34, 0.56, TIMBER, 0x6a4228),
          ...(l >= 2 ? banner(1.42, y - 0.8, 1.7, 0.24, 0.6, OURS, trim) : []),
        ],
        top: [
          turned(0, y + 0.14, 0, 0.34, 0.42, 0.34, DARK, [[1, 0], [0.5, 0.3], [0.5, 0.8], [0.8, 1]]), slab(0, y + 0.52, 0.1, 0.16, 0.13, 1, TIMBER, 0.7, 1), mid(0, y + 0.64, 0.12, 0.05, 0.03, 0.96, trim),
          path([[-0.56, y + 0.6, 0.2, 0.02], [-0.32, y + 0.6, 0.42, 0.036], [0, y + 0.6, 0.52, 0.05], [0.32, y + 0.6, 0.42, 0.036], [0.56, y + 0.6, 0.2, 0.02]], trim), path([[-0.55, y + 0.61, 0.2, 0.01], [0, y + 0.66, -0.24, 0.01]], 0xe8dcc0), path([[0.55, y + 0.61, 0.2, 0.01], [0, y + 0.66, -0.24, 0.01]], 0xe8dcc0),
          path([[0, y + 0.69, -0.24, 0.016], [0, y + 0.69, 0.66, 0.016]], 0xd8b98a), turned(0, y + 0.65, 0.62, 0.09, 0.09, 0.2, 0xc8d4e0, [[1, 0], [0, 1]], { lying: true, sides: 4 }),
        ],
      }
    }
    case 'cannon': {
      const w = 0.56 + l * 0.03
      return {
        base: [...plinth(1, 1.72, 0.3, stone), turned(1, 0.28, 1, 1.46, 0.26, 1.46, pale, [[1, 0], [0.94, 1]], { sides: 14 }), turned(1, 0.5, 1, 1.26, 0.1, 1.26, trim, [[1, 0], [1, 0.5], [0.9, 1]]), ...[0, 1, 2, 3].map((i) => ball(0.3 + (i % 2) * 0.22 + (i === 3 ? -0.11 : 0), 0.28 + (i === 3 ? 0.15 : 0), 1.74 - (i === 2 ? 0.18 : 0), 0.21, 0.21, 0.21, 0x32343e))],
        top: [
          ...[-0.34, 0.34].flatMap((x) => [slab(x, 0.58, -0.05, 0.12, 0.44, 0.86, TIMBER, 1, 0.5, { boards: 2 }), tilted(turned(x * 1.24, 0.6, -0.22, 0.4, 0.07, 0.4, DARK, [[1, 0], [0.8, 0.3], [0.8, 0.7], [1, 1]]), 0, 0, Math.PI / 2), ball(x * 1.36, 0.58, -0.22, 0.1, 0.1, 0.1, trim)]),
          turned(0, 0.72, 0.35, w, w, 1.36, 0x3f434f, [[0.5, 0], [0.92, 0.06], [1, 0.2], [0.86, 0.5], [0.74, 0.86], [0.92, 0.92], [0.92, 1], [0.6, 1]], { lying: true }), turned(0, 0.72 + w * 0.24, 1.02, w * 0.52, w * 0.52, 0.036, 0x14141a, [[1, 0], [1, 1]], { lying: true }),
          ...[0.0, 0.5].map((z) => turned(0, 0.72 + w * 0.01, z, w * 0.98, w * 0.98, 0.07, trim, [[1, 0], [1, 1]], { lying: true })), ball(0, 0.72 + w / 2 - 0.09, -0.4, 0.18, 0.18, 0.18, trim), path([[0, 0.7 + w, -0.12, 0.015], [0.03, 0.8 + w, -0.18, 0.012]], 0xffb040, true),
        ],
      }
    }
    case 'bombard': {
      const h = 0.95 + l * 0.08
      return {
        base: [
          ...plinth(1.5, 2.72, 0.28, stone), turned(1.5, 0.26, 1.5, 2.1, 0.4, 2.1, pale, [[1, 0], [0.92, 1]], { sides: 16 }),
          turned(1.5, 0.6, 1.5, 1.66, h + 0.22, 1.66, 0x3f434f, [[0.72, 0], [0.96, 0.16], [1, 0.4], [0.86, 0.78], [0.98, 0.88], [1, 0.95], [0.94, 1], [0.7, 1]]), ...[0.26, 0.62].map((t) => tube(1.5, 0.6 + h * t, 1.5, 1.68 - t * 0.12, 0.1, 1.68 - t * 0.12, trim)),
          turned(1.5, 0.76 + h, 1.5, 1.14, 0.09, 1.14, 0xff7a2a, [[1, 0], [0.8, 0.8], [0, 1]], { glow: true }),
          ...[0, 1, 2, 3].map((i) => { const [c, s] = [Math.cos(i * 1.571 + 0.785), Math.sin(i * 1.571 + 0.785)]; return path([[1.5 + c * 1.2, 0.26, 1.5 + s * 1.2, 0.09], [1.5 + c * 1.02, 0.85, 1.5 + s * 1.02, 0.075], [1.5 + c * 0.78, 1.1, 1.5 + s * 0.78, 0.06]], TIMBER) }),
          ...Array.from({ length: 10 }, (_, i) => bolt(1.5 + Math.cos(i * 0.628) * 0.82, 0.65 + h * 0.26, 1.5 + Math.sin(i * 0.628) * 0.82, 0.08, mixHex(trim, 0xffffff, 0.2))),
          ...[[0.36, 2.6, 0.27], [0.68, 2.62, 0.27], [0.52, 2.36, 0.27], [0.52, 2.55, 0.48]].map(([x, z, y]) => ball(x!, y!, z!, 0.31, 0.31, 0.31, 0x32343e)), ...barrel(2.6, 0.26, 0.5, 0.36, 0.46, 0x7a2f22),
        ],
      }
    }
    case 'frost':
      return {
        base: [
          ...plinth(1, 1.66, 0.24, stone), tower(1, 0.22, 1, 1.3, 0.42, 0x5c7c98, 0.92), turned(1, 0.6, 1, 1.24, 0.14, 1.24, trim, [[0.9, 0], [1, 0.5], [0.8, 1]]),
          ...[0, 1, 2, 3].map((i) => { const [c, s] = [Math.cos(i * 1.571 + 0.785), Math.sin(i * 1.571 + 0.785)]; return path([[1 + c * 0.5, 0.66, 1 + s * 0.5, 0.07], [1 + c * 0.66, 1.05, 1 + s * 0.66, 0.05], [1 + c * 0.44, 1.45, 1 + s * 0.44, 0.015]], mixHex(stone, 0x9ad4f4, 0.35)) }),
          crystal(1, 0.72, 1, 0.74, 1.7 + l * 0.12, 0x3f86b4, { glow: true }), crystal(0.78, 0.7, 1.24, 0.3, 0.86, 0x5aa2cc, { glow: true, tilt: [0.24, 0, 0.2] }), crystal(1.28, 0.7, 0.86, 0.28, 0.76, 0x5aa2cc, { glow: true, tilt: [-0.1, 0, -0.26] }),
          ...[[0.36, 1.6, 0.6], [1.62, 0.4, 0.7], [1.62, 1.6, 0.44], [0.36, 0.4, 0.5]].flatMap(([x, z, h]) => [crystal(x!, 0.22, z!, 0.24, h!, 0x9ad4f4), crystal(x! + 0.1, 0.2, z! + 0.06, 0.14, h! * 0.55, 0xc4ecff, { tilt: [0.2, 0, -0.3] })]),
        ],
      }
    case 'wall':
      // Stakes first, then stone, then stone with metal and at last with light.
      if (l === 0) return { base: [0.17, 0.5, 0.83].flatMap((x, i) => [0.24, 0.76].map((z, k) => turned(x, 0, z, 0.32, 0.98 + ((i + k) % 2) * 0.1, 0.44, i % 2 ? 0x7d5838 : TIMBER, [[1, 0], [0.94, 0.76], [0, 1]], { sides: 8 }))).concat(mid(0.5, 0.5, 0.985, 0.98, 0.09, 0.03, DARK), mid(0.985, 0.5, 0.5, 0.03, 0.09, 0.98, DARK)) }
      return {
        base: [
          ...stones(0.5, 0, 0.5, 0.98, 0.84, 0.98, [0, 0x8c8478, 0x9a9080, 0xaa9e88, 0xbcae90][l]!, 3, 0.08), slab(0.5, 0.82, 0.5, 0.98, 0.1, 0.98, [0, 0xa09888, 0xaca290, 0xbcb098, 0xd0c2a0][l]!, 0.94),
          // One merlon with a pointed cap on each piece, so that a row reads as a battlement from both sides.
          slab(0.5, 0.9, 0.5, 0.62, 0.2, 0.62, [0, 0x9a9284, 0xa49a88, 0xb4a890, 0xc6b896][l]!, 0.94), slab(0.5, 1.08, 0.5, 0.72, 0.16, 0.72, [0, 0x7e7668, 0x8a3428, 0xc89a40, 0xd8a848][l]!, 0.28),
          ...(l >= 3 ? [ball(0.5, 0.33, 0.93, 0.24, 0.24, 0.13, 0xc89a40), ball(0.93, 0.33, 0.5, 0.13, 0.24, 0.24, 0xc89a40)] : []),
          ...(l === 4 ? [crystal(0.5, 1.18, 0.5, 0.17, 0.32, 0xffc860, { glow: true })] : []),
        ],
      }
  }
}
/** A window with a roof of its own, set into the slope that faces +z. */
const dormer = (x: number, y: number, z: number, roof: number): Box[] => [mid(x, y - 0.1, z - 0.28, 0.5, 0.42, 0.56, PLASTER), ...pane(x, y - 0.02, z + 0.01, 0.26, 0.28, TIMBER), ...sideways(gabled(z - 0.24, y + 0.3, x, 0.74, 0.28, 0.66, roof, PLASTER, { rows: 2 }))]
/** Battlements of plain stone until there is metal to spare. */
const merlon = (l: number, trim: number, stone: number) => (l >= 2 ? trim : mixHex(stone, 0xffffff, 0.1))

export const rubble = (size: number): Box[] => {
  const out: Box[] = [turned(size / 2, 0, size / 2, size - 0.1, 0.06, size - 0.1, 0x3a332e, [[1, 0], [0.94, 1]], { sides: 11 })]
  for (let i = 0; i < size * 6; i++) {
    const s = 0.26 + hash(i, size, 3) * 0.42
    const at = (salt: number) => s * 0.6 + hash(i, size, salt) * (size - s * 1.2)
    out.push(rock(at(1), 0.03, at(2), s, s * 0.7, s * 0.9, i % 3 ? 0x5c544c : 0x443c38, i))
  }
  for (let i = 0; i < size; i++) {
    const [x, z] = [0.35 + hash(i, size, 5) * (size - 0.9), 0.4 + hash(i, size, 6) * (size - 0.9)]
    out.push(path([[x - 0.2, 0.06, z - 0.15, 0.05], [x + 0.3, 0.42, z + 0.2, 0.04]], 0x2c2420))
  }
  return out
}

export const scaffold = (size: number): Box[] => {
  const [h, e, c] = [1.4, size - 0.06, 0xc09a5c]
  const side = (z: number): Box[] => [
    ...[0.5, 1].map((t) => path([[0.02, h * t, z, 0.045], [size - 0.02, h * t, z, 0.045]], c)), path([[0.06, 0.05, z, 0.035], [e, h * 0.96, z, 0.035]], mixHex(c, 0, 0.12)),
  ]
  return [
    ...[0.06, e].flatMap((x) => [0.06, e].flatMap((z) => [path([[x, 0, z, 0.06], [x, h + 0.14, z, 0.05]], c), tube(x, h - 0.05, z, 0.12, 0.1, 0.12, 0xe8dcc0)])), ...[0.06, e].flatMap((z) => [...side(z), ...sideways(side(z))]),
    slab(size / 2, h + 0.03, 0.22, size - 0.1, 0.05, 0.36, 0xa88048, 1, 1, { boards: 5 }), ...[-0.12, 0.12].map((i) => path([[size - 0.4 + i, 0.02, e - 0.02, 0.025], [size - 0.4 + i, h + 0.1, e - 0.08, 0.025]], 0xa88048)), ...[0.25, 0.5, 0.75].map((t) => path([[size - 0.52, h * t, e - 0.04, 0.02], [size - 0.28, h * t, e - 0.04, 0.02]], 0xa88048)),
  ]
}

const CHEST = 0x86542c
/** A half barrel along x as the lid. */
const lid = (y: number): Box[] => [-0.3, -0.1, 0.1, 0.3].flatMap((a, i): Box[] => [tilted(mid(0, y + 0.1 - Math.abs(a) * 0.36, a * 0.86, 0.86, 0.09, 0.22, i % 2 ? 0x96603a : CHEST), a * 1.7)]).concat([-0.32, 0.32].flatMap((x) => [-0.3, -0.1, 0.1, 0.3].map((a) => tilted(mid(x, y + 0.105 - Math.abs(a) * 0.36, a * 0.86, 0.09, 0.105, 0.23, 0xd8a83a), a * 1.7))))
/** Turns pieces around an axis along x. */
const hinged = (boxes: Box[], y: number, z: number, turn: number) => boxes.map((b) => {
  const [u, v] = [b.y + b.h / 2 - y, b.z + b.d / 2 - z]
  const [c, s] = [Math.cos(turn), Math.sin(turn)]
  return { ...b, y: y + u * c - v * s - b.h / 2, z: z + u * s + v * c - b.d / 2, tilt: [(b.tilt?.[0] ?? 0) + turn, 0, 0] as const }
})
export const chestBoxes = (open: boolean): Box[] => [
  slab(0, 0.04, 0, 0.84, 0.4, 0.56, CHEST, 1.06, 1.08, { boards: 5 }), ...[-0.36, 0.36].flatMap((x) => [-0.23, 0.23].map((z) => ball(x, 0, z, 0.14, 0.14, 0.14, 0xd8a83a))), ...[-0.32, 0.32].map((x) => slab(x, 0.05, 0, 0.09, 0.4, 0.59, 0xd8a83a, 1, 1.08)), mid(0, 0.4, 0, 0.93, 0.06, 0.65, 0xd8a83a),
  ...(open
    ? [turned(0, 0.42, 0, 0.76, 0.14, 0.48, 0xffd870, [[1, 0], [0.7, 0.6], [0, 1]], { glow: true }), ...[-0.2, 0.02, 0.22].map((x, i) => tilted(tube(x, 0.5, 0.06 - i * 0.07, 0.15, 0.035, 0.15, 0xffe9a0, { glow: true }), 0.4, 0, i * 0.4 - 0.3)), ...hinged(lid(0.5), 0.46, -0.3, -1.75)]
    : [mid(0, 0.44, 0, 0.84, 0.12, 0.5, CHEST), ...lid(0.5), soft(0, 0.36, 0.33, 0.18, 0.22, 0.07, 0xffe080, true)]),
]
/** What a building lights around it; x and z are its low corner. */
export function structureLamps(kind: BuildingKind, size: number, x: number, z: number): Lamp[] {
  const c = size / 2
  if (kind === 'hall') return [{ x: x + c + 1.6, y: 3.2, z: z + c + 1.6, color: 0xffa648, power: 26 }]
  if (kind === 'emberwell' || kind === 'forge' || kind === 'workbench' || kind === 'camp') return [{ x: x + c + 0.8, y: 1.8, z: z + c + 0.8, color: 0xff7a2c, power: 14 }]
  if (kind === 'frost') return [{ x: x + c + 0.7, y: 2.2, z: z + c + 0.7, color: 0x4ab8ff, power: 30 }]
  return []
}
export const torchBoxes: Box[] = [
  path([[0, 0, 0, 0.055], [0, 1.08, 0, 0.065]], DARK), turned(0, 0, 0, 0.32, 0.12, 0.32, IRON, [[1, 0], [0.5, 1]]), ...[0.45, 0.8].map((y) => tube(0, y, 0, 0.17, 0.06, 0.17, IRON)), turned(0, 1.04, 0, 0.34, 0.17, 0.34, IRON, [[0.4, 0], [0.75, 0.35], [1, 1]]), ...flame(0, 1.17, 0, 0.27, 0.42),
]
/** Leaves in flat faces of slightly different green. */
export const clump = (x: number, y: number, z: number, w: number, h: number, c: number, turn = 0): Box => turned(x, y, z, w, h, w, c, [[0.3, 0], [0.86, 0.2], [1, 0.48], [0.78, 0.78], [0.3, 1]], { sides: 9, tilt: [0.1, turn, 0.12] })
export const treeBoxes = (tall: number, leaf: number): Box[] => [
  path([[0, -0.05, 0, 0.24], [0.03, tall * 0.4, 0.02, 0.15], [0, tall + 0.4, 0, 0.11]], 0x5a4232), ...[0, 2.1, 4.2].map((a) => path([[0, 0.2, 0, 0.1], [Math.cos(a) * 0.2, 0.06, Math.sin(a) * 0.2, 0.07], [Math.cos(a) * 0.38, -0.02, Math.sin(a) * 0.38, 0.03]], 0x5a4232)),
  path([[0, tall * 0.65, 0, 0.08], [0.3, tall, 0.2, 0.06], [0.56, tall + 0.4, 0.4, 0.04]], 0x5a4232), path([[0, tall * 0.7, 0, 0.07], [-0.3, tall + 0.1, -0.2, 0.05], [-0.5, tall + 0.4, -0.36, 0.04]], 0x5a4232),
  clump(0, tall - 0.05, 0, 1.6, 1.1, leaf), clump(0.58, tall + 0.1, 0.42, 1.1, 0.9, mixHex(leaf, 0xffffff, 0.06), 1), clump(-0.55, tall + 0.2, -0.38, 1.15, 0.95, mixHex(leaf, 0, 0.08), 2), clump(-0.42, tall + 0.05, 0.56, 0.95, 0.8, leaf, 3), clump(0.46, tall + 0.3, -0.5, 0.95, 0.85, mixHex(leaf, 0, 0.1), 4), clump(0, tall + 0.72, 0.02, 1.2, 1, mixHex(leaf, 0xffffff, 0.1), 5),
]
