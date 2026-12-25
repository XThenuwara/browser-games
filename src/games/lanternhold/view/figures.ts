import { gearTier } from '../rules/tiers'
import type { DungeonId, UnitKind } from '../rules/types'
import { crystal, flame, IRON, lamp, rock } from './pieces'
import { OURS } from './structures'
import { ball, hexOf, mid, mixHex, moved, path, scaled, sheet, slab, soft, tilted, tube, turned, type Box, type Profile } from './voxels'

/** A figure is a set of rigid parts turning around a pivot. It looks along +z. */
export type PartName = 'body' | 'head' | 'armL' | 'armR' | 'legL' | 'legR' | 'wingL' | 'wingR' | 'foreL' | 'foreR' | 'shinL' | 'shinR'
/** `on` names the part it hangs from; its pivot is then measured from the pivot of that one. */
export interface Part { name: PartName; pivot: [number, number, number]; boxes: Box[]; on?: PartName }
export interface Figure { parts: Part[]; height: number; scale: number }

interface Look {
  skin: number
  cloth: number
  trim: number
  legs: number
  boots?: number
  eyes?: number
  scale?: number
  wide?: number
  /** Hair colour, or null for heads that a hood or helmet covers. */
  hair?: number | null
  /** Bare arms instead of sleeves. */
  bare?: boolean
  head?: Box[]
  body?: Box[]
  right?: Box[]
  left?: Box[]
  /** On both arms, from the shoulder down. */
  shoulders?: Box[]
}

const TORSO: Profile = [[0.8, 0], [0.76, 0.16], [0.8, 0.34], [0.94, 0.6], [1, 0.78], [0.86, 0.92], [0.4, 1]]
/** Chest with belt, buckle and a pouch; items show it without a body around it. */
export const torso = (cloth: number, trim: number, w = 1, pouch = true): Box[] => {
  const [belt, edge] = [mixHex(trim, 0x20160e, 0.62), mixHex(cloth, 0, 0.3)]
  return [
    turned(0, -0.04, 0, 0.58 * w, 0.62, 0.38 * w, cloth, TORSO), turned(0, -0.1, 0, 0.5 * w, 0.13, 0.35 * w, mixHex(cloth, 0, 0.12), [[1, 0], [0.92, 0.6], [0.88, 1]]), turned(0, -0.105, 0, 0.51 * w, 0.035, 0.36 * w, mixHex(cloth, trim, 0.5), [[1, 0], [0.98, 1]]),
    turned(0, 0.015, 0, 0.48 * w, 0.1, 0.33 * w, belt, [[0.96, 0], [1, 0.2], [1, 0.8], [0.96, 1]]), soft(0, 0.005, 0.155 * w, 0.15, 0.12, 0.05, trim), mid(0, 0.035, 0.18 * w, 0.075, 0.06, 0.012, belt),
    ...(pouch ? [soft(-0.17 * w, -0.06, 0.13 * w, 0.13, 0.14, 0.09, mixHex(belt, 0x8a5a30, 0.5)), soft(-0.17 * w, 0.02, 0.135 * w, 0.14, 0.055, 0.1, belt)] : []),
    // Seam with studs, and a collar.
    path([[0, 0.12, 0.146 * w, 0.012], [0, 0.32, 0.182 * w, 0.012], [0, 0.44, 0.176 * w, 0.012]], edge), ...[0.2, 0.31, 0.42].map((y) => ball(0.035, y - 0.018, (0.13 + y * 0.12) * w, 0.036, 0.036, 0.03, trim)),
    turned(0, 0.47, 0, 0.36 * w, 0.11, 0.3 * w, mixHex(cloth, trim, 0.35), [[1, 0], [0.96, 0.5], [0.78, 1]]),
  ]
}

/** Height of the hips and the shoulders. */
const HIP = 0.54
const SHOULDER = HIP * 1.2 + 0.49
/** Legs are drawn short and heads large, then brought to these shares, so that nobody looks like a toy. */
const LONG = 1.2
const SMALL = 0.84
/** Where the hips really are. */
const WAIST = HIP * LONG
/** From the shoulder to the elbow and from the hip to the knee. */
const ELBOW = 0.25
const KNEE = 0.25
/** Two-legged figure about 1.6 units tall. Pieces of parts are relative to the pivot. */
function biped(o: Look): Figure {
  const w = o.wide ?? 1
  const lit = o.eyes !== undefined
  const eye = o.eyes ?? 0x3a7486
  const boots = o.boots ?? 0x4a3426
  const dark = mixHex(o.skin, 0x40201a, 0.28)
  const sleeve = o.bare ? o.skin : o.cloth
  const upper = (b: Box) => b.y + b.h > -0.3
  // Shoulders reach into the chest, or the arms seem to float.
  const arm = (s: number): Box[] => [
    ball(-s * 0.035, -0.115, 0, 0.215 * w, 0.2, 0.225 * w, sleeve), path([[-s * 0.02, 0.03, 0, 0.07 * w], [s * 0.004, -0.05, 0, 0.088 * w], [s * 0.02, -0.14, -0.01, 0.082 * w], [s * 0.012, -ELBOW, 0, 0.07 * w]], sleeve),
    // Seam where the sleeve is sewn on.
    ...(o.bare ? [] : [turned(s * 0.012, -0.2, 0, 0.185 * w, 0.03, 0.185 * w, mixHex(sleeve, o.trim, 0.45), [[1, 0], [1, 1]])]), ...(o.shoulders ?? []).filter(upper),
  ]
  // From the elbow down. Written from the shoulder, like everything that is held, then moved to the elbow.
  const fore = (s: number, held: Box[]): Box[] => moved([
    ball(s * 0.012, -ELBOW - 0.068 * w, 0, 0.145 * w, 0.136 * w, 0.145 * w, sleeve), path([[s * 0.012, -ELBOW, 0, 0.07 * w], [s * 0.006, -0.33, 0.02, 0.07 * w], [0, -0.42, 0.045, 0.056 * w]], sleeve), ball(s * 0.012, -ELBOW - 0.05, -0.05 * w, 0.1 * w, 0.1, 0.06 * w, mixHex(sleeve, 0x1a1210, 0.35)),
    // Glove cuff with a strap, fist with four fingers around what it holds, thumb across.
    turned(0, -0.45, 0.045, 0.19 * w, 0.15, 0.19 * w, o.trim, [[0.8, 0], [0.84, 0.55], [1, 0.8], [0.94, 1]]), turned(0, -0.415, 0.045, 0.175 * w, 0.03, 0.175 * w, mixHex(o.trim, 0x20160e, 0.6), [[1, 0], [1, 1]]), ball(0, -0.58, 0.05, 0.15 * w, 0.17, 0.19 * w, o.skin),
    ...[-0.01, 0.03, 0.07, 0.11].map((z) => ball(s * 0.052 * w, -0.55 + Math.abs(z - 0.05) * 0.2, z * w, 0.065 * w, 0.11, 0.052 * w, o.skin)), path([[-s * 0.055 * w, -0.46, 0.06, 0.03 * w], [-s * 0.03 * w, -0.51, 0.16 * w, 0.022 * w]], o.skin),
    ...(o.shoulders ?? []).filter((b) => !upper(b)), ...held,
  ], 0, ELBOW, 0)
  const [cuff, toe] = [mixHex(boots, 0xffffff, 0.16), mixHex(boots, 0, 0.18)]
  const leg: Box[] = [
    ball(0, -0.1, 0, 0.235 * w, 0.2, 0.235 * w, o.legs), path([[0, 0.05, 0, 0.115 * w], [0, -0.11, 0.012, 0.108 * w], [0, -KNEE, 0, 0.084 * w]], o.legs),
  ]
  const shin: Box[] = moved([
    ball(0, -KNEE - 0.08, 0, 0.17 * w, 0.16, 0.17 * w, o.legs), path([[0, -KNEE, 0, 0.084 * w], [0, -0.35, -0.012, 0.082 * w], [0, -0.42, 0, 0.074 * w]], o.legs),
    // Knee patch, boot with a turned-down cuff, a buckle and a sole.
    ball(0, -KNEE - 0.075, 0.05 * w, 0.15 * w, 0.15, 0.1 * w, mixHex(o.legs, o.trim, 0.3)), turned(0, -0.47, 0, 0.21 * w, 0.18, 0.21 * w, boots, [[0.86, 0], [0.84, 0.5], [0.98, 1]]), turned(0, -0.325, 0, 0.245 * w, 0.07, 0.245 * w, cuff, [[0.94, 0], [1, 0.4], [0.92, 1]]),
    path([[-0.095 * w, -0.43, 0.02, 0.014], [0, -0.42, 0.105 * w, 0.016], [0.095 * w, -0.43, 0.02, 0.014]], mixHex(boots, 0, 0.4)), ball(0, -0.44, 0.105 * w, 0.045, 0.045, 0.03, o.trim),
    ball(0, -0.53, 0.045 * w, 0.185 * w, 0.17, 0.31 * w, boots), ball(0, -0.53, 0.12 * w, 0.18 * w, 0.125, 0.17 * w, toe), turned(0, -0.54, 0.05 * w, 0.195 * w, 0.045, 0.335 * w, mixHex(boots, 0, 0.55), [[1, 0], [1, 1]]),
  ], 0, KNEE, 0)
  const face = (s: number): Box[] => [
    ...(lit
      ? [ball(s * 0.1, 0.145, 0.165, 0.14, 0.13, 0.08, mixHex(dark, 0x0a0608, 0.6)), tilted(ball(s * 0.1, 0.165, 0.19, 0.11, 0.09, 0.06, eye, true), 0, 0, s * 0.3)]
      : [
          ball(s * 0.098, 0.14, 0.163, 0.122, 0.15, 0.085, 0xe6d8c6), ball(s * 0.094, 0.15, 0.203, 0.1, 0.13, 0.05, eye), ball(s * 0.092, 0.16, 0.222, 0.07, 0.1, 0.04, 0x120c10), ball(s * 0.092 + 0.02, 0.222, 0.236, 0.024, 0.026, 0.016, 0xffffff),
          path([[s * 0.035, 0.285, 0.19, 0.014], [s * 0.1, 0.3, 0.195, 0.017], [s * 0.165, 0.27, 0.15, 0.012]], mixHex(o.skin, dark, 0.7)), ball(s * 0.14, 0.085, 0.145, 0.1, 0.07, 0.07, mixHex(o.skin, 0xe0604a, 0.28)),
        ]),
    path([[s * 0.035, lit ? 0.255 : 0.325, 0.215, 0.018], [s * 0.1, lit ? 0.3 : 0.35, 0.2, 0.024], [s * 0.175, lit ? 0.315 : 0.325, 0.14, 0.012]], o.hair ?? mixHex(dark, 0x2a1810, 0.5)),
    ball(s * 0.228, 0.12, -0.005, 0.075, 0.14, 0.1, o.skin), ball(s * 0.245, 0.15, 0.012, 0.045, 0.08, 0.055, dark),
  ]
  return {
    height: 1.64 * (o.scale ?? 1),
    scale: o.scale ?? 1,
    parts: [
      { name: 'legL', pivot: [0.12 * w, WAIST, 0], boxes: scaled(leg, 1, LONG, 1) }, { name: 'shinL', on: 'legL', pivot: [0, -KNEE * LONG, 0], boxes: scaled(shin, 1, LONG, 1) },
      { name: 'legR', pivot: [-0.12 * w, WAIST, 0], boxes: scaled(leg, 1, LONG, 1) }, { name: 'shinR', on: 'legR', pivot: [0, -KNEE * LONG, 0], boxes: scaled(shin, 1, LONG, 1) },
      { name: 'body', pivot: [0, WAIST, 0], boxes: [...torso(o.cloth, o.trim, w, !lit), ...(o.body ?? [])] },
      {
        name: 'head', pivot: [0, WAIST + 0.55, 0], boxes: scaled([
          tube(0, -0.08, 0, 0.19, 0.14, 0.19, dark), turned(0, -0.01, 0, 0.47, 0.48, 0.44, o.skin, [[0.36, 0], [0.7, 0.08], [0.9, 0.24], [1, 0.46], [0.98, 0.64], [0.82, 0.86], [0.45, 0.98], [0, 1]]),
          ...face(1), ...face(-1), ball(0, 0.095, 0.195, 0.085, 0.085, 0.085, mixHex(o.skin, dark, 0.3)), path([[-0.06, 0.066, 0.175, 0.009], [0, 0.048, 0.195, 0.012], [0.06, 0.066, 0.175, 0.009]], mixHex(dark, 0x301010, 0.55)),
          ...(o.hair ? [ball(0, 0.18, -0.045, 0.5, 0.34, 0.45, o.hair), ball(0.1, 0.33, 0.1, 0.24, 0.13, 0.18, o.hair), ball(-0.08, 0.34, 0.1, 0.24, 0.12, 0.18, o.hair)] : []), ...(o.head ?? []),
        ], SMALL),
      },
      { name: 'armL', pivot: [0.32 * w, SHOULDER, 0], boxes: arm(1) }, { name: 'foreL', on: 'armL', pivot: [0, -ELBOW, 0], boxes: fore(1, o.left ?? []) },
      { name: 'armR', pivot: [-0.32 * w, SHOULDER, 0], boxes: arm(-1) }, { name: 'foreR', on: 'armR', pivot: [0, -ELBOW, 0], boxes: fore(-1, o.right ?? []) },
    ],
  }
}

const STEEL = 0xaab4c2
const WOOD = 0x6e4a2c
const GOLD = 0xc99a3f
/** Everything held lies along z through the fist at this height. */
const FIST = -0.49
const rod = (from: number, to: number, r: number, c = WOOD) => path([[0, FIST, from, r], [0, FIST, to, r]], c)
/** A blade with an edge above and below; `h` is its breadth. */
const blade = (z: number, long: number, h: number, c: number, o: { glow?: boolean; w?: number } = {}): Box => turned(0, FIST - h / 2, z + long / 2, o.w ?? 0.05, h, long, c, [[0.75, 0], [1, 0.1], [0.84, 0.74], [0, 1]], { lying: true, sides: 4, glow: o.glow })
const grip = (c = WOOD): Box[] => [rod(-0.06, 0.2, 0.03, c), ...[0, 0.07, 0.14].map((z) => tube(0, FIST - 0.035, z, 0.07, 0.07, 0.02, mixHex(c, 0, 0.35), { lying: true })), ball(0, FIST - 0.05, -0.09, 0.1, 0.1, 0.09, GOLD)]
const sword = (c = STEEL): Box[] => [...grip(), path([[0, FIST - 0.17, 0.26, 0.022], [0, FIST - 0.08, 0.2, 0.03], [0, FIST + 0.08, 0.2, 0.03], [0, FIST + 0.17, 0.26, 0.022]], GOLD), blade(0.2, 0.86, 0.13, c), mid(0, FIST - 0.012, 0.5, 0.054, 0.024, 0.5, mixHex(c, 0x101018, 0.35))]
const maul = (c = 0x7d8894): Box[] => [
  rod(-0.08, 1, 0.034), ...[0.02, 0.12].map((z) => tube(0, FIST - 0.045, z, 0.09, 0.09, 0.05, 0x3a2618, { lying: true })), turned(0, FIST - 0.24, 0.9, 0.32, 0.48, 0.32, c, [[0.86, 0], [1, 0.08], [0.92, 0.24], [0.66, 0.36], [0.66, 0.64], [0.92, 0.76], [1, 0.92], [0.86, 1]], { sides: 8 }),
  turned(0, FIST - 0.07, 0.9, 0.28, 0.14, 0.28, GOLD, [[1, 0], [1, 1]], { sides: 8 }), ball(0, FIST - 0.05, 1.05, 0.1, 0.1, 0.08, GOLD),
]
const knife = (c = STEEL): Box[] => [...grip(), mid(0, FIST - 0.075, 0.19, 0.06, 0.15, 0.035, GOLD), path([[0, FIST, 0.2, 0.03], [0, FIST + 0.01, 0.38, 0.034], [0, FIST + 0.07, 0.56, 0.006]], c), blade(0.2, 0.34, 0.1, c)]
/** Limbs bend away from the string; `tall` is half its height. */
const bow = (c = WOOD, tall = 0.42, tip = c): Box[] => {
  const limb = (s: number): Box[] => [path([[0, FIST, 0.17, 0.034], [0, FIST + s * tall * 0.5, 0.15, 0.03], [0, FIST + s * tall * 0.86, 0.02, 0.022], [0, FIST + s * tall, 0.03, 0.014]], c), ball(0, FIST + s * tall - 0.035, 0.03, 0.06, 0.07, 0.06, tip)]
  return [...limb(1), ...limb(-1), path([[0, FIST - tall, 0.03, 0.007], [0, FIST + tall, 0.03, 0.007]], 0xe8dcc0), path([[0, FIST - 0.08, 0.17, 0.042], [0, FIST + 0.08, 0.17, 0.042]], 0x3a2618)]
}
const quiver = (c: number): Box[] => [turned(-0.12, 0.08, -0.22, 0.17, 0.46, 0.15, c, [[0.7, 0], [1, 1]], { tilt: [0, 0, -0.35] }), ...[-0.03, 0.02, 0.06].map((x, i) => path([[-0.19 + x, 0.4, -0.22, 0.01], [-0.28 + x, 0.62 + i * 0.02, -0.22, 0.028]], i % 2 ? 0xd8604a : 0xe8e0d0))]
/** Domed, with a rim and a boss, on the outside of the left arm. */
const shield = (c: number, t: number, w = 0.66, d = 0.54): Box[] => {
  const plate = (x: number, share: number, deep: number, color: number, profile: Profile): Box => tilted({ ...turned(x, -0.34 - deep / 2, 0.1, w * share, deep, d * share, color, profile) }, 0, 0, -Math.PI / 2)
  return [plate(0.13, 1, 0.05, t, [[1, 0], [1, 1]]), plate(0.16, 0.88, 0.09, c, [[1, 0], [0.92, 0.5], [0.5, 0.9], [0, 1]]), plate(0.21, 0.3, 0.08, t, [[1, 0], [0.7, 0.7], [0, 1]]), ...[0, 1, 2, 3, 4, 5].map((i) => ball(0.165, -0.34 + Math.cos(i * 1.047) * w * 0.46 - 0.025, 0.1 + Math.sin(i * 1.047) * d * 0.46, 0.05, 0.05, 0.05, mixHex(t, 0xffffff, 0.35)))]
}
/** Cloth down the back, wider and further out at its hem. */
const cape = (c: number, w = 0.6, h = 0.86, z = -0.17, y = 0.5): Box => sheet([0, 0.2, 0.45, 0.7, 1].map((t) => [-2, -1, 0, 1, 2].map((i) => [(i / 4) * w * (0.68 + 0.42 * t), y - h * t + (t === 1 ? Math.abs(i % 2) * 0.05 : 0), z - 0.14 * t - Math.cos(i * 1.7) * 0.035 * t + Math.abs(i) * 0.03] as const)), c)
/** The edge of a hood, around the face. */
const hem = (c: number) => path([[-0.17, 0.01, 0.13, 0.04], [-0.255, 0.16, 0.08, 0.05], [-0.23, 0.36, 0.09, 0.05], [-0.12, 0.47, 0.11, 0.05], [0, 0.5, 0.12, 0.05], [0.12, 0.47, 0.11, 0.05], [0.23, 0.36, 0.09, 0.05], [0.255, 0.16, 0.08, 0.05], [0.17, 0.01, 0.13, 0.04]], c)
const skirt = (c: number, w: number, h: number, d = w * 0.7): Box => turned(0, 0.06 - h, 0, w, h, d, c, [[1, 0], [0.9, 0.35], [0.68, 1]])
const horn = (x: number, y: number, c: number, out = 0.16, up = 0.26, z = 0): Box => path([[x, y, z, 0.06], [x + Math.sign(x) * out, y + up * 0.35, z, 0.045], [x + Math.sign(x) * out * 0.9, y + up, z + 0.05, 0.01]], c)

const metal = (tier: number) => hexOf(gearTier(tier).color)

/** Blades and bows as the hero holds them. The metal shows the tier; from the fourth on it glows. */
export function weaponBoxes(base: string, tier: number): Box[] {
  const c = metal(tier)
  const lit = tier >= 4
  const shine = mixHex(c, 0xffffff, 0.25)
  /** A bright line along the middle of a blade. */
  const rune = (z: number, long: number, y = 0): Box[] => (lit ? [mid(0, FIST + y - 0.016, z + long / 2, 0.07, 0.032, long, shine, true)] : [])
  const gem = (y: number, z: number): Box[] => (tier >= 3 ? [ball(0, FIST + y - 0.04, z, 0.09, 0.08, 0.08, shine, lit)] : [])
  switch (base) {
    case 'maul':
      return [...maul(c), ...(lit ? [-0.25, 0.22].map((y) => turned(0, FIST + y, 0.9, 0.24, 0.03, 0.24, shine, [[1, 0], [1, 1]], { sides: 8, glow: true })) : []), ...gem(0, 1.1)]
    case 'knives':
      return [...knife(c), ...rune(0.24, 0.22), ...gem(0, -0.13)]
    case 'glaive':
      return [
        rod(-0.5, 1.2, 0.03), ...[-0.1, 0.1, 0.3].map((z) => tube(0, FIST - 0.04, z, 0.08, 0.08, 0.05, 0x3a2618, { lying: true })), turned(0, FIST - 0.07, 1.16, 0.14, 0.14, 0.14, GOLD, [[0.5, 0], [1, 0.5], [0.6, 1]], { lying: true }), blade(1.18, 0.62, 0.22, c),
        path([[0, FIST - 0.05, 1.2, 0.03], [0, FIST - 0.22, 1.3, 0.025], [0, FIST - 0.26, 1.46, 0.006]], c), path([[0, FIST + 0.04, 1.2, 0.025], [0, FIST + 0.15, 1.24, 0.006]], c), ball(0, FIST - 0.05, -0.53, 0.1, 0.1, 0.12, GOLD), ...rune(1.24, 0.4), ...gem(0, 1.16),
      ]
    case 'cleaver':
      return [
        ...grip(), mid(0, FIST - 0.1, 0.21, 0.08, 0.2, 0.05, GOLD), slab(0, FIST - 0.2, 0.56, 0.02, 0.09, 0.66, shine, 3, 1), slab(0, FIST - 0.11, 0.56, 0.06, 0.24, 0.66, c, 1, 0.94), path([[0, FIST + 0.12, 0.26, 0.035], [0, FIST + 0.12, 0.8, 0.035], [0, FIST + 0.22, 0.93, 0.008]], mixHex(c, 0x101018, 0.35)),
        ...[0.36, 0.5].map((z) => tilted(tube(0, FIST - 0.06, z, 0.07, 0.08, 0.07, 0x2a2430), 0, 0, Math.PI / 2)), ...rune(0.58, 0.24), ...gem(0.02, 0.2),
      ]
    case 'pick':
      return [
        rod(-0.1, 0.92, 0.032), ...[0, 0.1].map((z) => tube(0, FIST - 0.042, z, 0.085, 0.085, 0.05, 0x3a2618, { lying: true })), turned(0, FIST - 0.08, 0.86, 0.13, 0.16, 0.15, mixHex(c, 0x101018, 0.3), [[0.9, 0], [1, 0.5], [0.9, 1]], { sides: 8 }),
        path([[0, FIST + 0.04, 0.86, 0.05], [0, FIST + 0.24, 0.84, 0.042], [0, FIST + 0.4, 0.74, 0.008]], c), path([[0, FIST - 0.04, 0.86, 0.05], [0, FIST - 0.24, 0.84, 0.042], [0, FIST - 0.42, 0.72, 0.008]], c), ball(0, FIST - 0.05, 0.94, 0.1, 0.1, 0.07, GOLD), ...(lit ? [path([[0, FIST - 0.24, 0.872, 0.02], [0, FIST, 0.94, 0.02], [0, FIST + 0.24, 0.872, 0.02]], shine, true)] : []), ...gem(0, 0.99),
      ]
    case 'scythe':
      return [
        path([[0, FIST - 0.02, -0.5, 0.028], [0, FIST + 0.03, 0.1, 0.03], [0, FIST - 0.02, 0.7, 0.03], [0, FIST + 0.05, 1.16, 0.028]], WOOD), ...[-0.08, 0.02, 0.12].map((z) => tube(0, FIST - 0.04, z, 0.08, 0.08, 0.05, 0x3a2618, { lying: true })), ball(0, FIST - 0.03, 1.1, 0.12, 0.14, 0.13, GOLD),
        // The blade bends down and back from the end of the shaft.
        sheet([[0, 0.05, 1.12, 0.16], [0.012, -0.16, 1.22, 0.15], [0.012, -0.38, 1.16, 0.11], [0, -0.58, 0.98, 0.05], [0, -0.68, 0.82, 0.002]].map(([x, y, z, d]) => [[x!, FIST + y!, z!], [x!, FIST + y! - d! * 0.35, z! - d!]] as const), c), path([[0, FIST + 0.05, 1.12, 0.026], [0, FIST - 0.16, 1.22, 0.022], [0, FIST - 0.38, 1.16, 0.018], [0, FIST - 0.58, 0.98, 0.012], [0, FIST - 0.68, 0.82, 0.004]], lit ? shine : mixHex(c, 0x101018, 0.35), lit), ...gem(0.02, 1.2),
      ]
    case 'flail':
      return [
        rod(-0.08, 0.52, 0.034), ...[0, 0.1].map((z) => tube(0, FIST - 0.042, z, 0.085, 0.085, 0.05, 0x3a2618, { lying: true })), turned(0, FIST - 0.05, 0.53, 0.1, 0.1, 0.08, GOLD, [[0.7, 0], [1, 0.5], [0.7, 1]], { lying: true }), ...[0, 1, 2, 3].map((i) => ball(0, FIST - 0.05 - i * 0.055, 0.6 + i * 0.035, 0.055, 0.07, 0.055, IRON)),
        ball(0, FIST - 0.46, 0.78, 0.27, 0.27, 0.27, c), turned(0, FIST - 0.345, 0.78, 0.285, 0.035, 0.285, lit ? shine : mixHex(c, 0x101018, 0.35), [[1, 0], [1, 1]], { glow: lit }), ...[0, 1.57, 3.14, 4.71].map((a) => path([[Math.cos(a) * 0.1, FIST - 0.325, 0.78 + Math.sin(a) * 0.1, 0.045], [Math.cos(a) * 0.23, FIST - 0.325, 0.78 + Math.sin(a) * 0.23, 0.004]], c)), path([[0, FIST - 0.42, 0.78, 0.045], [0, FIST - 0.56, 0.78, 0.004]], c),
      ]
    case 'axes':
      return [
        rod(-0.12, 0.52, 0.028), ...[0, 0.08].map((z) => tube(0, FIST - 0.038, z, 0.075, 0.075, 0.045, 0x3a2618, { lying: true })), slab(0, FIST - 0.28, 0.44, 0.045, 0.24, 0.2, c, 1, 0.5), slab(0, FIST - 0.31, 0.44, 0.02, 0.05, 0.25, shine, 2, 0.95), path([[0, FIST + 0.03, 0.44, 0.04], [0, FIST + 0.15, 0.42, 0.006]], c), ball(0, FIST - 0.045, 0.52, 0.08, 0.09, 0.07, GOLD),
        // A second one waits on the back of the hand.
        path([[0.07, FIST + 0.14, -0.14, 0.018], [0.07, FIST + 0.14, 0.24, 0.018]], WOOD), slab(0.07, FIST - 0.02, 0.18, 0.035, 0.16, 0.14, c, 1, 0.5), ...rune(0.4, 0.08, -0.12),
      ]
    case 'wand':
      return [
        path([[0, FIST, -0.14, 0.018], [0, FIST + 0.015, 0.1, 0.028], [0, FIST - 0.01, 0.34, 0.022], [0, FIST + 0.01, 0.5, 0.02]], 0x5a4632), ...[0.02, 0.1].map((z) => tube(0, FIST - 0.03, z, 0.07, 0.07, 0.03, c, { lying: true })), ...[0, 2.09, 4.19].map((a) => path([[0, FIST + 0.01, 0.48, 0.016], [Math.cos(a) * 0.09, FIST + 0.01 + Math.sin(a) * 0.09, 0.58, 0.014], [Math.cos(a) * 0.04, FIST + 0.01 + Math.sin(a) * 0.04, 0.72, 0.004]], c)),
        ball(0, FIST - 0.055, 0.61, 0.13, 0.13, 0.13, lit ? shine : 0x8ae6ff, true),
      ]
    case 'shortbow':
      return [...bow(WOOD, 0.42, c), ...[-0.2, 0.2].map((y) => tube(0, FIST + y - 0.025, 0.145, 0.085, 0.05, 0.085, c)), ...(lit ? [ball(0, FIST - 0.05, 0.2, 0.07, 0.1, 0.07, shine, true)] : [])]
    case 'longbow':
      return [...bow(0x8a5a34, 0.6, c), ...[-0.32, -0.16, 0.16, 0.32].map((y) => tube(0, FIST + y - 0.025, 0.14, 0.085, 0.05, 0.085, c)), ...(lit ? [ball(0, FIST - 0.05, 0.2, 0.08, 0.12, 0.07, shine, true)] : [])]
    case 'fanbow':
      return [
        slab(0, FIST - 0.05, 0.16, 0.09, 0.1, 0.62, WOOD, 0.8, 1), path([[-0.36, FIST, 0.24, 0.016], [-0.2, FIST, 0.4, 0.03], [0, FIST, 0.46, 0.04], [0.2, FIST, 0.4, 0.03], [0.36, FIST, 0.24, 0.016]], c), path([[-0.35, FIST + 0.02, 0.24, 0.007], [0, FIST + 0.05, 0.02, 0.007], [0.35, FIST + 0.02, 0.24, 0.007]], 0xe8dcc0),
        // Three bolts lie side by side.
        ...[-0.22, 0, 0.22].map((a) => path([[a * 0.2, FIST + 0.075, 0.02, 0.013], [a * 0.9, FIST + 0.075, 0.6, 0.013]], lit ? shine : 0xe0c89a, lit)), ...[-0.22, 0, 0.22].map((a) => ball(a * 0.92, FIST + 0.05, 0.62, 0.05, 0.05, 0.09, c)),
      ]
    case 'snarebow':
      return [...bow(0x4a6a4a, 0.42, c), ...[-0.3, -0.12, 0.12, 0.3].map((y) => tube(0, FIST + y - 0.03, 0.12, 0.09, 0.06, 0.1, 0xd8d0b0)), path([[0, FIST - 0.1, 0.2, 0.012], [0.05, FIST - 0.24, 0.24, 0.012], [-0.04, FIST - 0.34, 0.22, 0.012], [0.02, FIST - 0.42, 0.2, 0.012]], 0xd8d0b0), ball(0.02, FIST - 0.5, 0.2, 0.09, 0.09, 0.09, c), ...(lit ? [ball(0, FIST - 0.05, 0.2, 0.07, 0.1, 0.07, shine, true)] : [])]
    case 'firepot':
      return [
        rod(-0.04, 0.42, 0.028), ...[-1, 1].map((s) => path([[0, FIST, 0.42, 0.012], [s * 0.1, FIST - 0.1, 0.5, 0.012]], IRON)), turned(0, FIST - 0.34, 0.5, 0.3, 0.28, 0.3, c, [[0.4, 0], [0.86, 0.2], [1, 0.5], [0.8, 0.82], [0.56, 0.9], [0.66, 1]]),
        tube(0, FIST - 0.21, 0.5, 0.31, 0.035, 0.31, GOLD), ...[0, 1, 2].map((i) => ball(Math.cos(i * 1.4) * 0.13, FIST - 0.24, 0.5 + Math.sin(i * 1.4) * 0.13, 0.06, 0.09, 0.06, 0xffb040, true)), ...flame(0, FIST - 0.08, 0.5, 0.15, 0.24),
      ]
    default:
      return [...sword(c), ...rune(0.3, 0.56), ...gem(0, 0.2)]
  }
}

const CLOTHS: Record<string, number> = { leather: 0x7a5636, mail: 0x5f7c93, plate: 0x59616e, cloak: 0x6e3a2e, lampcoat: 0x8a6a2c }
/** What armour adds to body and shoulders. Better metal covers more of the Warden. */
export function armourParts(base: string | null, tier: number): { cloth: number; body: Box[]; head: Box[]; shoulder: Box[] } {
  // The two brightest metals would outshine the face of the hero.
  const c = mixHex(metal(tier), 0x3a3040, tier >= 4 ? 0.25 : 0)
  const cloth = base ? mixHex(CLOTHS[base] ?? 0x59616e, c, base === 'plate' || base === 'mail' ? 0.45 : 0.15) : 0x7a6040
  if (!base) return { cloth, body: [], head: [], shoulder: [] }
  const light = mixHex(c, 0xffffff, 0.35)
  const body: Box[] = []
  if (base === 'leather') body.push(path([[-0.2, 0.48, 0.08, 0.03], [-0.02, 0.3, 0.17, 0.03], [0.2, 0.08, 0.12, 0.03]], 0x4a3222), path([[0.2, 0.48, 0.08, 0.03], [0.02, 0.3, 0.17, 0.03], [-0.2, 0.08, 0.12, 0.03]], 0x4a3222), turned(0, 0.22, 0.17, 0.16, 0.16, 0.05, c, [[1, 0], [0.6, 1]], { lying: true }), skirt(mixHex(cloth, 0, 0.15), 0.5, 0.2, 0.38))
  // Rings and scales: many small faces of slightly different tone.
  if (base === 'mail') body.push(turned(0, 0.1, 0, 0.59, 0.42, 0.39, mixHex(cloth, 0xffffff, 0.08), [[0.74, 0], [0.8, 0.2], [0.88, 0.4], [0.95, 0.6], [1, 0.82], [0.84, 1]], { sides: 16 }), turned(0, -0.16, 0, 0.56, 0.2, 0.42, mixHex(cloth, 0xffffff, 0.08), [[1, 0], [0.9, 0.5], [0.76, 1]], { sides: 16 }), turned(0, 0.26, 0.175, 0.17, 0.17, 0.05, c, [[1, 0], [0.6, 1]], { lying: true }))
  if (base === 'plate') body.push(turned(0, 0.1, 0.01, 0.6, 0.44, 0.42, c, [[0.7, 0], [0.82, 0.25], [1, 0.72], [0.86, 0.94], [0.5, 1]]), path([[0, 0.12, 0.155, 0.02], [0, 0.4, 0.222, 0.022]], light), ...[0, 1].map((i) => turned(0, -0.2 + i * 0.1, 0, 0.62 - i * 0.05, 0.14, 0.47 - i * 0.04, mixHex(c, 0, 0.14 - i * 0.08), [[1, 0], [0.97, 0.25], [0.86, 1]], { sides: 12 })), ball(0, 0.26, 0.19, 0.12, 0.12, 0.08, light))
  if (base === 'cloak') body.push(cape(cloth, 0.86, 0.88, -0.17), turned(0, 0.4, -0.02, 0.62, 0.17, 0.46, mixHex(cloth, 0xffffff, 0.12), [[1, 0], [0.92, 0.5], [0.56, 1]]), ball(0, 0.4, 0.19, 0.11, 0.11, 0.07, c), ...[-0.2, 0.2].map((x) => path([[x, 0.42, 0.16, 0.012], [0, 0.44, 0.22, 0.012]], c)))
  if (base === 'lampcoat') body.push(skirt(cloth, 0.62, 0.42, 0.48), path([[0, -0.32, 0.235, 0.014], [0, 0, 0.16, 0.014]], mixHex(cloth, 0, 0.4)), ...[0.14, 0.26, 0.38].map((y) => ball(0.05, y, 0.16, 0.045, 0.045, 0.04, c)), ...lamp(-0.27, -0.04, 0.14, 0.16), ...lamp(-0.06, -0.12, 0.24, 0.1))
  if (tier >= 5) body.push(ball(0, 0.27, 0.215, 0.1, 0.1, 0.05, 0xffd070, true))
  const shoulder = tier >= 2 ? [turned(0, -0.06, 0, 0.3, 0.17, 0.31, c, [[1, 0], [0.94, 0.4], [0.6, 0.85], [0, 1]]), ...(tier >= 3 ? [turned(0, -0.13, 0, 0.27, 0.1, 0.28, mixHex(c, 0, 0.18), [[1, 0], [0.9, 1]]), turned(0, 0.09, 0, 0.09, 0.12, 0.09, light, [[1, 0], [0, 1]])] : [])] : []
  const head = tier >= 4 ? [path([[-0.24, 0.32, 0.08, 0.025], [-0.12, 0.34, 0.24, 0.028], [0, 0.35, 0.28, 0.03], [0.12, 0.34, 0.24, 0.028], [0.24, 0.32, 0.08, 0.025]], c), crystal(0, 0.33, 0.28, 0.09, 0.17, c, { glow: true })] : []
  return { cloth, body, head, shoulder }
}

export interface HeroLook { blade: string | null; bladeTier: number; bow: string | null; bowTier: number; armour: string | null; armourTier: number; rarity: number }

export const heroFigure = (look: HeroLook): Figure => {
  const worn = armourParts(look.armour, look.armourTier)
  const red = 0xb5442f
  const deep = 0x93331f
  return biped({
    skin: 0xd9a47c, cloth: worn.cloth, trim: look.rarity, legs: 0x4a3a2e, hair: null,
    // A hood, a scarf and a lantern on the belt make the Warden easy to find.
    head: [
      // Open at the front, so the face stays free.
      ball(0, 0.05, -0.08, 0.66, 0.54, 0.5, red), hem(deep), path([[0, 0.55, 0.06, 0.012], [0, 0.6, -0.1, 0.012], [0, 0.56, -0.28, 0.012]], 0xe0b050), ball(0.02, 0.41, -0.52, 0.11, 0.11, 0.11, 0xe0b050),
      path([[0, 0.5, -0.14, 0.13], [0, 0.56, -0.3, 0.08], [0.02, 0.46, -0.46, 0.02]], red), path([[-0.1, 0.35, 0.17, 0.03], [0.02, 0.33, 0.2, 0.03], [0.12, 0.35, 0.16, 0.02]], 0x5a3624), ...worn.head,
    ],
    body: [
      path([[-0.2, 0.52, -0.06, 0.06], [-0.14, 0.5, 0.14, 0.065], [0.04, 0.48, 0.19, 0.07], [0.18, 0.5, 0.1, 0.065], [0.16, 0.53, -0.12, 0.06], [-0.12, 0.53, -0.14, 0.06]], 0xd8b04a), path([[0.1, 0.48, 0.18, 0.05], [0.15, 0.32, 0.23, 0.045], [0.12, 0.18, 0.22, 0.02]], 0xd8b04a),
      // A short mantle with a golden edge; a cloak brings its own.
      ...(look.armour === 'cloak' ? [] : [cape(deep, 0.6, 0.78), turned(0, 0.33, -0.02, 0.76, 0.24, 0.54, red, [[1, 0], [0.96, 0.35], [0.7, 0.8], [0.45, 1]]), turned(0, 0.325, -0.02, 0.775, 0.035, 0.555, 0xe0b050, [[1, 0], [0.98, 1]])]), ...lamp(0.27, -0.06, 0.13, 0.19, 0xffc45e),
      // Three brews in a row on the belt.
      ...[0xe83a4a, 0xffa030, 0x6ad85a].flatMap((c, i) => [turned(-0.05 - i * 0.075, -0.09, 0.175 - i * 0.03, 0.07, 0.11, 0.07, c, [[0.6, 0], [1, 0.3], [0.8, 0.66], [0.4, 0.84], [0.45, 1]], { glow: true }), ball(-0.05 - i * 0.075, 0.01, 0.175 - i * 0.03, 0.04, 0.04, 0.04, WOOD)]),
      // A bedroll under the mantle, a rolled map beside it and a strap across the chest.
      turned(0, -0.06, -0.27, 0.19, 0.19, 0.56, 0xa88a5a, [[0.9, 0], [1, 0.1], [1, 0.9], [0.9, 1]], { lying: true, tilt: [0, Math.PI / 2, 0] }), ...[-0.17, 0.17].map((x) => turned(x, -0.07, -0.27, 0.21, 0.21, 0.04, 0x4a3222, [[1, 0], [1, 1]], { lying: true, tilt: [0, Math.PI / 2, 0] })),
      path([[-0.24, 0.12, -0.24, 0.03], [-0.3, 0.44, -0.28, 0.03]], 0xe8dcc0), path([[-0.2, 0.36, 0.13, 0.022], [0.02, 0.2, 0.18, 0.022], [0.22, 0.04, 0.12, 0.022]], 0x4a3222), ball(0.02, 0.17, 0.19, 0.07, 0.07, 0.03, 0xe0b050), path([[0.25, 0.06, 0.1, 0.012], [0.27, 0.2, 0.13, 0.012]], IRON), ...worn.body,
    ],
    // Fur on the shoulders and wrapped forearms, until metal takes their place.
    shoulders: [...(worn.shoulder.length ? worn.shoulder : [turned(0, -0.06, 0, 0.28, 0.13, 0.29, 0x7a5a3c, [[1, 0], [0.96, 0.4], [0.6, 0.85], [0, 1]]), ...[0, 1.26, 2.51, 3.77, 5.03].map((a) => ball(Math.cos(a) * 0.12, -0.08, Math.sin(a) * 0.12, 0.075, 0.07, 0.075, 0x9a764e))]), ...[-0.34, -0.38, -0.42].map((y) => turned(0, y, 0.03, 0.135, 0.028, 0.135, 0xd8c8a0, [[1, 0], [1, 1]]))],
    right: look.blade ? weaponBoxes(look.blade, look.bladeTier) : [],
    left: look.blade === 'knives' ? weaponBoxes('knives', look.bladeTier) : look.bow ? weaponBoxes(look.bow, look.bowTier) : bow(),
  })
}

/** Thick fur around the neck. */
const fur = (c: number, w = 1): Box[] => [0, 1, 2, 3, 4, 5, 6].map((i) => ball(Math.cos(i * 0.9) * 0.19 * w, 0.43 + (i % 2) * 0.025, Math.sin(i * 0.9) * 0.15 * w, 0.17 * w, 0.13, 0.16 * w, i % 2 ? c : mixHex(c, 0x20160e, 0.16)))
/** A scarf wound twice, with one end down the chest. */
const wrap = (c: number, w = 1): Box[] => [turned(0, 0.42, 0.01, 0.42 * w, 0.1, 0.36 * w, c, [[0.86, 0], [1, 0.5], [0.84, 1]]), turned(0, 0.48, 0.02, 0.36 * w, 0.09, 0.34 * w, mixHex(c, 0xffffff, 0.14), [[0.9, 0], [1, 0.5], [0.8, 1]]), slab(0.12 * w, 0.16, 0.19 * w, 0.1, 0.3, 0.03, c, 0.8, 1, { tilt: [0.05, 0, 0.12] })]
const toadstool = (x: number, y: number, z: number, k: number, c: number): Box[] => [turned(x, y, z, 0.06 * k, 0.15 * k, 0.06 * k, 0xe0d0c8, [[1, 0], [0.7, 1]]), turned(x, y + 0.1 * k, z, 0.22 * k, 0.13 * k, 0.22 * k, c, [[0.6, 0], [1, 0.12], [0.8, 0.6], [0, 1]])]

/** What foes wear where they live. Shape and glow stay the same, so that everybody is known at first sight. */
interface Garb { skin: number; cloth: number; rag: number; hood: number; edge: number; stone: number; growth: number; neck: Box[]; crown: Box[] }
const GARB: Record<DungeonId, Garb> = {
  mosscrypt: { skin: 0x8f9a7a, cloth: 0x5a5148, rag: 0x4a4038, hood: 0x54406a, edge: 0x3d2f48, stone: 0x7d7870, growth: 0x5c8a5a, neck: [], crown: [ball(0.08, 0.4, -0.05, 0.3, 0.13, 0.28, 0x5f7a40), ...toadstool(-0.1, 0.42, -0.04, 0.8, 0xd8523a)] },
  embermine: { skin: 0xb39a76, cloth: 0x4a3a34, rag: 0x8a4a2c, hood: 0x3f5560, edge: 0x27363e, stone: 0x9a6248, growth: 0xc88a4a, neck: wrap(0xc8924e), crown: [turned(0, 0.27, -0.01, 0.5, 0.12, 0.48, 0xc8924e, [[0.96, 0], [1, 0.5], [0.94, 1]]), path([[0.05, 0.33, -0.23, 0.04], [0.12, 0.24, -0.34, 0.03], [0.1, 0.06, -0.38, 0.012]], 0xa87438)] },
  rimevault: { skin: 0x86a0b0, cloth: 0x4a5664, rag: 0x35404c, hood: 0x6e3444, edge: 0xe4ecf0, stone: 0x76889a, growth: 0xe8f2f8, neck: fur(0xd8dcdc), crown: [turned(0, 0.27, -0.02, 0.52, 0.12, 0.5, 0xd8dcdc, [[0.94, 0], [1, 0.5], [0.92, 1]]), turned(0, 0.35, -0.02, 0.46, 0.19, 0.44, 0x5a4636, [[1, 0], [0.84, 0.6], [0, 1]]), ...[-0.09, 0.02, 0.1].map((x, i) => path([[x, -0.02, 0.2, 0.026], [x, -0.14 - (i % 2) * 0.06, 0.21, 0.004]], 0xc8e8f8))] },
  umbralkeep: { skin: 0x7c7096, cloth: 0x3c3048, rag: 0x2c2238, hood: 0x6a2e62, edge: 0x2c1a34, stone: 0x5c5470, growth: 0xc04a9a, neck: [], crown: [...toadstool(0.1, 0.4, -0.03, 1.1, 0xc03a8a), ...toadstool(-0.12, 0.38, 0.02, 0.8, 0x8a4ad0), ...toadstool(-0.01, 0.42, -0.13, 0.7, 0xc03a8a), ball(0.1, 0.55, -0.03, 0.09, 0.05, 0.09, 0xff9ae0, true)] },
}

export function figureFor(kind: UnitKind, place: DungeonId = 'mosscrypt'): Figure {
  const garb = GARB[place]
  switch (kind) {
    case 'hero':
      return heroFigure({ blade: 'sword', bladeTier: 1, bow: null, bowTier: 1, armour: null, armourTier: 1, rarity: 0xc99a3f })
    case 'footman': {
      const coat = OURS
      return biped({
        skin: 0xd9a47c, cloth: coat, trim: 0xe0c060, legs: 0x4a3a2c, hair: null,
        head: [
          turned(0, 0.28, -0.01, 0.55, 0.3, 0.53, STEEL, [[1, 0], [0.97, 0.3], [0.78, 0.7], [0.4, 0.94], [0, 1]]), turned(0, 0.27, -0.01, 0.59, 0.075, 0.57, 0xe0c060, [[0.97, 0], [1, 0.3], [0.95, 1]]), soft(0, 0.13, 0.25, 0.055, 0.2, 0.05, STEEL), ...[-2, -1, 1, 2].map((i) => ball(Math.sin(i * 0.5) * 0.285, 0.285, Math.cos(i * 0.5) * 0.275 - 0.01, 0.045, 0.045, 0.04, 0xfff0b0)),
          ...[-1, 1].map((s) => soft(s * 0.24, 0.02, 0.05, 0.06, 0.27, 0.21, STEEL)), path([[0, 0.5, 0.2, 0.045], [0, 0.66, 0.05, 0.075], [0, 0.62, -0.17, 0.075], [0, 0.38, -0.34, 0.03]], 0xc8402e),
        ],
        body: [skirt(coat, 0.54, 0.22, 0.42), turned(0, 0.15, 0.15, 0.29, 0.29, 0.085, 0xe0c060, [[1, 0], [1, 0.8], [0.9, 1]], { lying: true }), turned(0, 0.18, 0.2, 0.23, 0.23, 0.05, coat, [[1, 0], [0.8, 1]], { lying: true }), crystal(0, 0.2, 0.235, 0.08, 0.17, 0xe0c060)], shoulders: [turned(0, -0.07, 0, 0.32, 0.2, 0.33, STEEL, [[1, 0], [0.96, 0.3], [0.7, 0.75], [0, 1]])], right: sword(), left: shield(coat, 0xe0c060),
      })
    }
    case 'slinger':
      return biped({
        skin: 0xb87f58, cloth: 0x5c8a48, trim: 0x8a5a30, legs: 0x5a4632, scale: 0.94, hair: 0x3a2418, bare: true,
        head: [turned(0, 0.37, -0.02, 0.74, 0.09, 0.72, 0x9a6a38, [[0.6, 0], [0.95, 0.15], [1, 0.5], [0.94, 0.66], [0.56, 0.5]]), turned(0, 0.38, 0, 0.46, 0.2, 0.44, 0x9a6a38, [[1, 0], [0.92, 0.5], [0.6, 0.94], [0, 1]]), tube(0, 0.38, 0, 0.47, 0.055, 0.45, 0x4a6a34), ball(0, 0.04, -0.12, 0.5, 0.38, 0.32, 0x3a2418), ...[-1, 1].map((s) => path([[s * 0.21, 0.32, 0.06, 0.05], [s * 0.235, 0.18, 0.04, 0.04], [s * 0.21, 0.06, 0.05, 0.01]], 0x3a2418)),  path([[0.2, 0.42, 0.02, 0.012], [0.3, 0.62, -0.1, 0.035], [0.32, 0.74, -0.2, 0.006]], 0xe8c04a)],
        body: [path([[-0.2, 0.5, 0.04, 0.028], [0, 0.3, 0.17, 0.028], [0.2, 0.06, 0.12, 0.028]], 0x4a3222), turned(0.24, -0.12, 0.1, 0.2, 0.2, 0.18, 0x8a5a30, [[0.7, 0], [1, 0.4], [0.7, 1]]), ...wrap(0xb8482e, 0.9), ...[0, 1, 2].map((i) => ball(0.2 + i * 0.045, 0.04, 0.1 + (i % 2) * 0.05, 0.08, 0.07, 0.08, 0x9a9a92)), skirt(0x4f7a3e, 0.5, 0.18, 0.38)],
        right: [path([[-0.02, FIST, 0.1, 0.014], [-0.05, FIST - 0.16, 0.18, 0.014], [0, FIST - 0.32, 0.18, 0.014]], 0x4a3626), path([[0.02, FIST, 0.1, 0.014], [0.06, FIST - 0.16, 0.18, 0.014], [0, FIST - 0.32, 0.18, 0.014]], 0x4a3626), turned(0, FIST - 0.4, 0.18, 0.21, 0.1, 0.21, 0x6e4a2c, [[0.4, 0], [1, 1]]), rock(0, FIST - 0.37, 0.18, 0.18, 0.17, 0.18, 0xa4a49c)],
      })
    case 'sapper':
      return biped({
        skin: 0xc89468, cloth: 0x8a4a2a, trim: 0x2f2620, legs: 0x3a322c, scale: 0.9, hair: null,
        head: [
          turned(0, 0.29, -0.01, 0.55, 0.28, 0.53, 0xd8a83a, [[1, 0], [0.96, 0.35], [0.7, 0.8], [0, 1]]), turned(0, 0.275, 0.02, 0.66, 0.05, 0.66, 0xb8862a, [[1, 0], [1, 0.4], [0.88, 1]]), path([[0, 0.5, 0.2, 0.03], [0, 0.585, 0, 0.032], [0, 0.48, -0.24, 0.03]], 0xb8862a), tube(0, 0.33, 0.25, 0.18, 0.18, 0.1, IRON, { lying: true }), ball(0, 0.35, 0.29, 0.14, 0.14, 0.06, 0xffe9a0, true),
          // A beard in three strands.
          ...[-0.1, 0, 0.1].map((x) => path([[x, 0.06, 0.17, 0.07], [x * 1.1, -0.06, 0.21, 0.06], [x * 0.7, -0.16 - (x ? 0 : 0.05), 0.2, 0.015]], 0xa85a2c)),
        ],
        body: [slab(0, -0.12, 0.15, 0.34, 0.5, 0.05, 0x5a3a24, 0.8), ...[-0.12, 0.12].map((x) => path([[x, 0.36, 0.17, 0.02], [x * 1.1, 0.52, 0.08, 0.02]], 0x5a3a24)), turned(0, 0.02, -0.24, 0.36, 0.4, 0.22, 0x6e5a3a, [[0.9, 0], [1, 0.4], [0.7, 1]]), path([[-0.14, 0.44, -0.24, 0.06], [0.14, 0.44, -0.24, 0.06]], 0xb89a68)],
        right: [turned(0, FIST - 0.34, 0.16, 0.36, 0.36, 0.36, 0x34343e, [[0.3, 0], [0.8, 0.14], [1, 0.5], [0.8, 0.86], [0.3, 1]]), tube(0, FIST - 0.23, 0.16, 0.37, 0.05, 0.37, 0xb04a30), tube(0, FIST - 0.01, 0.16, 0.12, 0.07, 0.12, IRON), path([[0, FIST + 0.04, 0.16, 0.015], [0.05, FIST + 0.12, 0.2, 0.012]], 0xc8b48a), ball(0.05, FIST + 0.09, 0.2, 0.09, 0.09, 0.09, 0xffb040, true)],
      })
    case 'bulwark':
      return biped({
        skin: 0x8a939e, cloth: 0x6b7480, trim: 0xd8a040, legs: 0x4a525e, boots: 0x525b67, scale: 1.45, wide: 1.45, eyes: 0xffb648, hair: null,
        head: [turned(0, -0.02, 0, 0.52, 0.52, 0.48, 0x78828e, [[0.7, 0], [0.92, 0.12], [0.96, 0.3], [0.8, 0.31]]), turned(0, 0.24, 0, 0.54, 0.28, 0.5, 0x525b67, [[1, 0], [0.96, 0.4], [0.6, 0.85], [0, 1]]), mid(0, 0.02, 0.21, 0.24, 0.1, 0.07, 0x525b67), ...[-0.07, 0, 0.07].map((x) => mid(x, 0.03, 0.235, 0.025, 0.08, 0.04, 0x2c323a)), path([[0, 0.38, 0.22, 0.035], [0, 0.56, 0, 0.045], [0, 0.4, -0.24, 0.03]], 0xd8a040)],
        body: [turned(0, 0.06, 0.02, 0.88, 0.48, 0.58, 0x78828e, [[0.7, 0], [0.84, 0.3], [1, 0.75], [0.7, 1]]), turned(0, 0.13, 0.27, 0.32, 0.32, 0.08, 0x525b67, [[1, 0], [0.86, 1]], { lying: true }), ball(0, 0.17, 0.29, 0.24, 0.24, 0.1, 0xffb648, true), ...[0, 1, 2].map((i) => path([[Math.cos(i * 2.094 + 0.5) * 0.17, 0.29 + Math.sin(i * 2.094 + 0.5) * 0.17, 0.32, 0.02], [0, 0.29, 0.36, 0.02]], IRON)), skirt(0x525b67, 0.72, 0.2, 0.52), ...[-0.24, 0.24].map((x) => path([[x, 0.4, -0.24, 0.06], [x, 0.72, -0.3, 0.05]], IRON)), ...[-0.24, 0.24].map((x) => ball(x, 0.7, -0.3, 0.09, 0.05, 0.09, 0xffa040, true))],
        shoulders: [turned(0, -0.1, 0, 0.44, 0.26, 0.44, 0x525b67, [[1, 0], [0.94, 0.4], [0.6, 0.85], [0, 1]]), turned(0, -0.1, 0, 0.45, 0.05, 0.45, 0xd8a040, [[1, 0], [1, 1]])], right: maul(0x5a636f), left: moved(shield(0x525b67, 0xffb648, 0.86, 0.7), 0.06, 0, 0),
      })
    case 'magpie':
      return biped({
        skin: 0xd9a47c, cloth: 0x2d2a3c, trim: 0xe8e8f0, legs: 0x24202c, scale: 0.88, hair: null,
        head: [ball(0, 0.08, -0.08, 0.57, 0.5, 0.46, 0x2d2a3c), ball(0, 0.3, 0.04, 0.46, 0.2, 0.4, 0x2d2a3c), path([[-0.17, 0.2, 0.16, 0.05], [0, 0.2, 0.22, 0.055], [0.17, 0.2, 0.16, 0.05]], 0x2d2a3c), ...[-0.1, 0.1].map((x) => ball(x, 0.17, 0.225, 0.08, 0.07, 0.05, 0xf4ece0)), ...[-0.1, 0.1].map((x) => ball(x, 0.18, 0.245, 0.045, 0.05, 0.03, 0x1b1420)), turned(0, 0.2, 0.33, 0.24, 0.16, 0.36, 0xe8a030, [[1, 0], [0.72, 0.45], [0, 1]], { lying: true, tilt: [0.22, 0, 0] }), path([[-0.1, 0.27, 0.2, 0.014], [0, 0.245, 0.4, 0.012], [0.1, 0.27, 0.2, 0.014]], 0xa86a1c), ...[-1, 1].map((s) => turned(s * 0.15, 0.27, 0.17, 0.13, 0.13, 0.07, 0xe0b848, [[1, 0], [0.8, 1]], { lying: true })), ...[-1, 1].map((s) => ball(s * 0.15, 0.295, 0.21, 0.08, 0.08, 0.05, 0x1b1420)), ...[-0.1, 0, 0.1].map((x) => path([[x * 0.5, 0.46, -0.08, 0.05], [x, 0.64 - Math.abs(x), -0.24, 0.006]], x ? 0xe8e8f0 : 0x2d2a3c))],
        body: [sheet([0, 0.35, 0.7, 1].map((t) => [-2, -1, 0, 1, 2].map((i) => [(i / 4) * (0.5 + 0.3 * t), 0.5 - 0.72 * t + (t === 1 ? Math.abs(i % 2) * 0.12 : 0), -0.18 - 0.06 * t - Math.cos(i) * 0.05] as const)), 0x201d2c), turned(0, -0.02, -0.3, 0.42, 0.48, 0.34, 0x9a7a4a, [[0.6, 0], [1, 0.3], [0.9, 0.62], [0.34, 0.86], [0.56, 1]]), tube(0, 0.37, -0.3, 0.18, 0.05, 0.16, 0xe0b848), ball(0.1, 0.36, -0.24, 0.12, 0.11, 0.12, 0xffd870, true), ball(0, 0.08, 0.085, 0.36, 0.42, 0.25, 0xe8e8f0)],
        shoulders: [0, 1, 2].map((i) => turned(0, -0.06 - i * 0.075, 0, 0.27 + i * 0.012, 0.13, 0.28 + i * 0.012, i % 2 ? 0xe8e8f0 : 0x2d2a3c, [[1, 0], [0.94, 0.4], [0.5, 0.9], [0.2, 1]])),
        right: knife(), left: [],
      })
    case 'emberwing': {
      const [red, deep, belly] = [0xb03c26, 0x7a2418, 0xffa040]
      const wing = (s: number): Box[] => [
        path([[0, 0.02, 0.1, 0.055], [s * 0.4, 0.14, 0.2, 0.045], [s * 0.72, 0.04, 0.12, 0.03], [s * 0.98, -0.02, -0.16, 0.01]], deep), path([[s * 0.4, 0.14, 0.2, 0.03], [s * 0.62, 0.05, -0.2, 0.02], [s * 0.72, -0.02, -0.46, 0.006]], deep), path([[s * 0.4, 0.14, 0.2, 0.025], [s * 0.36, 0.06, -0.24, 0.016], [s * 0.38, 0, -0.5, 0.006]], deep),
        sheet([[[0, 0.02, 0.1], [0, 0, -0.14], [0, 0, -0.36]], [[s * 0.4, 0.13, 0.19], [s * 0.37, 0.07, -0.16], [s * 0.38, 0, -0.48]], [[s * 0.55, 0.1, 0.17], [s * 0.54, 0.05, -0.1], [s * 0.54, 0, -0.34]], [[s * 0.72, 0.04, 0.12], [s * 0.7, 0.01, -0.16], [s * 0.71, -0.02, -0.44]], [[s * 0.86, 0.01, 0], [s * 0.85, 0, -0.12], [s * 0.85, -0.02, -0.26]], [[s * 0.98, -0.02, -0.16], [s * 0.98, -0.02, -0.16], [s * 0.98, -0.02, -0.16]]], 0xe06a34),
        ...[[0.98, -0.02, -0.16], [0.72, -0.02, -0.46], [0.38, 0, -0.5]].map(([x, y, z]) => ball(s * x!, y! - 0.03, z!, 0.07, 0.06, 0.07, belly, true)), path([[s * 0.4, 0.15, 0.2, 0.03], [s * 0.42, 0.26, 0.26, 0.005]], 0xe8d8b0),
      ]
      return {
        height: 1.2, scale: 1.15, parts: [
          { name: 'body', pivot: [0, 0.4, 0], boxes: [
            turned(0, -0.02, 0, 0.46, 0.42, 0.86, red, [[0.3, 0], [0.7, 0.18], [1, 0.52], [0.9, 0.74], [0.5, 1]], { lying: true }), turned(0, -0.04, 0.06, 0.32, 0.2, 0.62, belly, [[0.2, 0], [1, 0.4], [0.9, 0.7], [0.3, 1]], { lying: true, glow: true }),
            path([[0, 0.16, -0.36, 0.13], [0, 0.12, -0.6, 0.085], [0.05, 0.2, -0.84, 0.05], [0, 0.34, -1.02, 0.02]], red), ...flame(0, 0.28, -1.04, 0.16, 0.26, 0xff8a28), path([[0, 0.24, 0.3, 0.13], [0, 0.32, 0.46, 0.11]], red), ...[-0.28, -0.1, 0.08, 0.26].map((z, i) => path([[0, 0.34 + (i % 3 ? 0.03 : 0), z, 0.045], [0, 0.5, z - 0.08, 0.005]], deep)),
            ...[-0.24, -0.1, 0.04, 0.18, 0.3].map((z, i) => turned(0, -0.045, z, 0.3 - Math.abs(i - 2) * 0.035, 0.09, 0.075, i % 2 ? 0xe8a868 : 0xd08a4c, [[0.8, 0], [1, 0.6], [0.8, 1]])),
            ...[-1, 1].flatMap((s) => [-0.26, -0.12, 0.02, 0.16].flatMap((z, i) => [tilted(slab(s * 0.17, 0.27 - i * 0.004, z, 0.13, 0.035, 0.15, mixHex(red, 0xffffff, 0.12), 0.7, 0.8), 0, 0, -s * 0.7), tilted(slab(s * 0.215, 0.17, z - 0.07, 0.11, 0.03, 0.13, deep, 0.7, 0.8), 0, 0, -s * 1.15)])), ...[-0.48, -0.64, -0.8].map((z, i) => path([[0, 0.2 + i * 0.05, z, 0.035 - i * 0.006], [0, 0.31 + i * 0.05, z - 0.07, 0.004]], deep)),
            ...[-1, 1].flatMap((s) => [path([[s * 0.13, 0.04, -0.12, 0.06], [s * 0.18, -0.1, -0.06, 0.045], [s * 0.16, -0.18, -0.14, 0.03]], deep), ...[-0.04, 0.04].map((x) => path([[s * 0.16 + x, -0.18, -0.13, 0.02], [s * 0.16 + x * 1.6, -0.22, -0.04, 0.005]], 0xe8d8b0))]),
          ] },
          { name: 'head', pivot: [0, 0.6, 0.45], boxes: [
            turned(0, 0, 0.12, 0.36, 0.32, 0.42, red, [[0.5, 0], [1, 0.4], [0.9, 0.7], [0.6, 1]], { lying: true }), turned(0, 0.04, 0.4, 0.22, 0.17, 0.3, red, [[1, 0], [0.86, 0.7], [0.5, 1]], { lying: true }), turned(0, -0.03, 0.34, 0.18, 0.1, 0.26, deep, [[1, 0], [0.8, 0.8], [0.3, 1]], { lying: true }), ...[-1, 1].flatMap((s) => [ball(s * 0.13, 0.15, 0.22, 0.09, 0.1, 0.11, 0xffe080, true), path([[s * 0.1, 0.27, 0.02, 0.045], [s * 0.18, 0.4, -0.12, 0.03], [s * 0.16, 0.5, -0.26, 0.005]], 0xe8d8b0), ball(s * 0.055, 0.15, 0.51, 0.04, 0.035, 0.05, 0xff8a28, true), path([[s * 0.06, 0.05, 0.46, 0.015], [s * 0.06, -0.01, 0.47, 0.003]], 0xf4ecd8), path([[s * 0.07, 0.235, 0.32, 0.024], [s * 0.15, 0.26, 0.2, 0.03], [s * 0.2, 0.22, 0.06, 0.008]], deep), ...[0, 1].map((i) => path([[s * 0.15, 0.1 + i * 0.07, 0.08, 0.03], [s * 0.27, 0.1 + i * 0.1, -0.08, 0.004]], i ? deep : 0xe06a34))]),
          ] },
          { name: 'wingL', pivot: [0.17, 0.7, 0], boxes: wing(1) }, { name: 'wingR', pivot: [-0.17, 0.7, 0], boxes: wing(-1) },
        ],
      }
    }
    case 'husk':
      return biped({
        skin: garb.skin, cloth: garb.cloth, trim: 0x3c352f, legs: 0x4a433b, boots: mixHex(garb.skin, 0x2a241c, 0.4), eyes: 0xff7a3c, hair: null, bare: true,
        head: [...garb.crown, turned(0, -0.05, 0.1, 0.27, 0.1, 0.24, mixHex(garb.skin, 0x20201a, 0.18), [[0.7, 0], [1, 1]]), ...[-0.07, -0.02, 0.04, 0.08].map((x) => turned(x, 0.03, 0.2, 0.035, 0.06, 0.03, 0xe0d8b8, [[1, 0], [0, 1]])), path([[0.06, 0.34, 0.19, 0.012], [0.16, 0.24, 0.19, 0.012]], 0x4a3a34)],
        body: [
          ...garb.neck, // One plate is left of the armour, held by a chain.
          turned(0.31, 0.4, 0, 0.33, 0.2, 0.34, 0x8a5a40, [[1, 0], [0.96, 0.3], [0.68, 0.75], [0, 1]], { tilt: [0, 0, -0.3] }), turned(0.32, 0.39, 0, 0.35, 0.04, 0.36, 0x5a3a2c, [[1, 0], [1, 1]], { tilt: [0, 0, -0.3] }), ...[0, 1, 2, 3, 4].map((i) => ball(0.2 - i * 0.09, 0.42 - i * 0.085, 0.15 + Math.sin(i * 0.8) * 0.045, 0.05, 0.05, 0.035, IRON)),
          ...[0.18, 0.26, 0.34].map((y) => path([[0.03, y, 0.165, 0.016], [0.13, y + 0.01, 0.15, 0.016], [0.2, y + 0.03, 0.08, 0.012]], 0xc8c0a8)), sheet([0, 0.5, 1].map((t) => [-2, -1, 0, 1, 2].map((i) => [i * 0.11, 0.06 - t * (0.26 + (i % 2) * 0.08), 0.15 + t * 0.03 - Math.abs(i) * 0.03] as const)), garb.rag), sheet([0, 0.5, 1].map((t) => [-2, -1, 0, 1, 2].map((i) => [i * 0.11, 0.06 - t * (0.3 - (i % 2) * 0.07), -0.15 - t * 0.03 + Math.abs(i) * 0.03] as const)), garb.rag)],
        right: [-0.05, 0, 0.05].map((x) => path([[x, -0.55, 0.12, 0.02], [x * 1.3, -0.64, 0.2, 0.004]], 0xd8d0b0)), left: [-0.05, 0, 0.05].map((x) => path([[x, -0.55, 0.12, 0.02], [x * 1.3, -0.64, 0.2, 0.004]], 0xd8d0b0)),
      })
    case 'quill':
      return biped({
        skin: 0xc8bfae, cloth: mixHex(garb.hood, 0xffffff, 0.12), trim: 0x3d2f48, legs: mixHex(garb.hood, 0x2a2430, 0.4), eyes: 0xb48cff, scale: 0.96, hair: null,
        head: [ball(0, 0.05, -0.08, 0.66, 0.52, 0.5, garb.hood), hem(garb.edge), ...[-2, -1, 0, 1, 2].map((i) => path([[i * 0.08, 0.42 - Math.abs(i) * 0.03, -0.08, 0.03], [i * 0.15, 0.68 - Math.abs(i) * 0.06, -0.26, 0.004]], i % 2 ? 0xe8e0d0 : 0xa890c0))],
        // Quills stand up from the back like a fan.
        body: [...[-3, -2, -1, 0, 1, 2, 3].map((i) => path([[i * 0.05, 0.3, -0.15, 0.028], [i * 0.1, 0.62 - Math.abs(i) * 0.05, -0.3, 0.022], [i * 0.15, 0.96 - Math.abs(i) * 0.12, -0.4, 0.004]], i % 2 ? 0xa890c0 : 0xe8e0d0)), skirt(garb.hood, 0.52, 0.3, 0.4), ...quiver(0x3d2f48), ...garb.neck, turned(0, 0.33, 0, 0.64, 0.17, 0.46, garb.hood, [[1, 0], [0.94, 0.3], [0.5, 1]]), turned(0, 0.32, 0, 0.655, 0.035, 0.475, garb.edge, [[1, 0], [1, 1]])],
        left: bow(0x3d2f48, 0.46, 0xb48cff),
      })
    case 'fusebug': {
      const shell = 0x5a3028
      const legs = (s: number): Box[] => [-0.16, 0, 0.16].flatMap((z) => [path([[-s * 0.06, 0.02, z, 0.045], [s * 0.1, 0.1, z * 1.3, 0.036]], 0x4a2a22), ball(s * 0.1, 0.06, z * 1.3, 0.09, 0.09, 0.09, 0x7a3426), path([[s * 0.1, 0.1, z * 1.3, 0.032], [s * 0.19, -0.08, z * 1.6, 0.024], [s * 0.22, -0.24, z * 1.75, 0.006]], 0x2f1a18)])
      return {
        height: 0.9, scale: 1, parts: [
          { name: 'body', pivot: [0, 0.25, 0], boxes: [
            turned(0, -0.08, -0.08, 0.7, 0.6, 0.78, shell, [[0.4, 0], [0.9, 0.16], [1, 0.36], [0.86, 0.68], [0.5, 0.92], [0, 1]]), ...[0.1, 0.27].map((y, i) => turned(0, y, -0.08, 0.72 - i * 0.12, 0.05, 0.8 - i * 0.13, 0xff7a28, [[0.98, 0], [1, 0.5], [0.93, 1]], { glow: true })), path([[0, 0.24, 0.26, 0.018], [0, 0.5, 0, 0.018], [0, 0.32, -0.42, 0.018]], 0x2f1a18),
            ...[[0.2, 0.36, 0.06], [-0.2, 0.36, 0.06], [0.2, 0.34, -0.24], [-0.2, 0.34, -0.24]].map(([x, y, z]) => ball(x!, y!, z!, 0.12, 0.08, 0.13, 0xffb648, true)),
            // Two wing cases over the shell, each with ribs, and hot seams between.
            ...[-1, 1].flatMap((s) => [tilted(turned(s * 0.16, 0.05, -0.12, 0.42, 0.46, 0.74, 0x7a3426, [[0.8, 0], [1, 0.3], [0.86, 0.66], [0.48, 0.92], [0, 1]]), 0, 0, -s * 0.16), ...[-0.2, 0, 0.16].map((z) => path([[s * 0.36, 0.2, z - 0.1, 0.02], [s * 0.29, 0.4, z - 0.1, 0.024], [s * 0.1, 0.51, z - 0.1, 0.014]], 0x3a1c18)), ...[-0.3, -0.05, 0.2].map((z) => path([[s * 0.35, 0.02, z - 0.06, 0.045], [s * 0.43, -0.03, z - 0.08, 0.004]], 0xc8a878))]),
            path([[0, 0.3, 0.27, 0.014], [0, 0.535, -0.02, 0.016], [0, 0.4, -0.42, 0.014]], 0xff8a30, true), ...[0, 1, 2].map((i) => turned(0.012 * i, 0.5 + i * 0.05, -0.105 - i * 0.012, 0.1 - i * 0.012, 0.03, 0.1 - i * 0.012, i % 2 ? 0xe8d8a8 : 0xa88a5a, [[0.9, 0], [1, 0.5], [0.9, 1]])),
            path([[0, 0.48, -0.1, 0.03], [0.04, 0.62, -0.12, 0.022], [0, 0.72, -0.16, 0.018]], 0xc8b48a), ...flame(0, 0.7, -0.16, 0.12, 0.18, 0xffb040),
          ] },
          { name: 'head', pivot: [0, 0.32, 0.3], boxes: [ball(0, -0.13, 0.06, 0.4, 0.32, 0.3, 0x3a2220), ...[-1, 1].flatMap((s) => [ball(s * 0.11, 0, 0.16, 0.11, 0.12, 0.08, 0xffe080, true), path([[s * 0.07, 0.14, 0.12, 0.016], [s * 0.14, 0.3, 0.2, 0.012], [s * 0.2, 0.34, 0.32, 0.01]], 0x2f1a18), ball(s * 0.2, 0.31, 0.33, 0.06, 0.06, 0.06, 0xff7a28, true), path([[s * 0.09, -0.08, 0.18, 0.035], [s * 0.12, -0.1, 0.3, 0.022], [s * 0.03, -0.1, 0.36, 0.005]], 0xc8a878)])] },
          { name: 'legL', pivot: [0.24, 0.25, 0.05], boxes: legs(1) }, { name: 'legR', pivot: [-0.24, 0.25, 0.05], boxes: legs(-1) },
        ],
      }
    }
    case 'stoneback': {
      const fist = (s: number): Box[] => [rock(0, -0.74, 0.02, 0.38, 0.4, 0.4, garb.stone, s), ball(s * 0.02, -0.4, 0.02, 0.3, 0.14, 0.3, garb.growth)]
      return biped({
        skin: mixHex(garb.stone, 0, 0.12), cloth: mixHex(garb.stone, 0, 0.26), trim: 0x46423d, legs: mixHex(garb.stone, 0, 0.36), boots: mixHex(garb.stone, 0, 0.22), eyes: 0x7ae0ff, scale: 1.4, wide: 1.5, hair: null,
        head: [rock(0, 0.26, -0.04, 0.5, 0.24, 0.46, garb.stone), mid(0, 0.25, 0.17, 0.34, 0.06, 0.12, 0x5c5852), rock(0, -0.05, 0.08, 0.36, 0.14, 0.3, garb.stone, 1)],
        body: [rock(0, 0.02, -0.24, 0.86, 0.72, 0.5, garb.stone, 0.3), rock(0.26, 0.42, -0.26, 0.42, 0.34, 0.36, mixHex(garb.stone, 0xffffff, 0.1), 1), rock(-0.24, 0.44, -0.3, 0.36, 0.26, 0.3, mixHex(garb.stone, 0, 0.1), 2), ball(0.12, 0.62, -0.26, 0.42, 0.16, 0.34, garb.growth), ball(-0.26, 0.62, -0.3, 0.24, 0.12, 0.22, mixHex(garb.growth, 0xffffff, 0.12)), crystal(-0.06, 0.6, -0.34, 0.12, 0.3, 0x7ae0ff, { glow: true, tilt: [-0.3, 0, 0.2] }), path([[-0.12, 0.42, 0.24, 0.014], [0.02, 0.28, 0.27, 0.016], [-0.04, 0.14, 0.23, 0.012]], 0x7ae0ff, true)],
        shoulders: [rock(0, -0.12, 0, 0.44, 0.3, 0.44, garb.stone, 0.6)], right: fist(-1), left: fist(1),
      })
    }
    case 'hexlight':
      return biped({
        skin: 0x3a3050, cloth: 0x4a3a78, trim: 0x8affc8, legs: 0x3a2e60, eyes: 0x8affc8, hair: null,
        head: [turned(0, 0.29, -0.02, 0.78, 0.1, 0.76, 0x4a3a78, [[0.6, 0.2], [0.95, 0], [1, 0.3], [0.94, 0.5], [0.56, 0.8]]), path([[0, 0.34, -0.03, 0.22], [0.02, 0.56, -0.07, 0.13], [0.12, 0.76, -0.14, 0.06], [0.24, 0.76, -0.22, 0.01]], 0x4a3a78), tube(0, 0.36, -0.03, 0.45, 0.06, 0.44, 0x8affc8), ball(0, 0.35, 0.19, 0.1, 0.1, 0.06, 0xc8ffe8, true), ...[-0.08, 0.08].map((x) => path([[x, 0.06, 0.15, 0.05], [x * 0.8, -0.1, 0.2, 0.03], [x * 0.4, -0.2, 0.2, 0.005]], 0x7a6c98))],
        body: [skirt(0x3f3168, 0.64, 0.48, 0.54), turned(0, -0.42, 0, 0.66, 0.04, 0.56, 0x8affc8, [[1, 0], [0.98, 1]]), ...[-0.13, 0, 0.13].map((x, i) => mid(x, -0.24 + (i % 2) * 0.1, 0.21 - Math.abs(x) * 0.3, 0.05, 0.08, 0.05, 0x8affc8, true)), cape(0x3a2e60, 0.56, 0.84), turned(0, 0.4, 0, 0.6, 0.14, 0.44, 0x5a4890, [[1, 0], [0.5, 1]])],
        shoulders: [turned(0, -0.5, 0.05, 0.26, 0.24, 0.28, 0x4a3a78, [[1, 0], [0.6, 1]])],
        right: [path([[0, -0.94, 0.14, 0.03], [0.02, -0.3, 0.14, 0.034], [0, 0.16, 0.14, 0.03]], WOOD), ...[0, 2.09, 4.19].map((a) => path([[0, 0.12, 0.14, 0.03], [Math.cos(a) * 0.17, 0.28, 0.14 + Math.sin(a) * 0.17, 0.025], [Math.cos(a) * 0.08, 0.5, 0.14 + Math.sin(a) * 0.08, 0.006]], WOOD)), ball(0, 0.2, 0.14, 0.25, 0.25, 0.25, 0x8affc8, true)],
      })
    case 'mossback': {
      const [moss, bone, cap] = [0x6f8f4a, 0xd8ceb0, 0xe86a4a]
      const mushroom = (x: number, y: number, z: number, s: number, c: number): Box[] => [turned(x, y, z, 0.09 * s, 0.2 * s, 0.09 * s, bone, [[1, 0], [0.7, 1]]), turned(x, y + 0.13 * s, z, 0.28 * s, 0.17 * s, 0.28 * s, c, [[0.6, 0], [1, 0.12], [0.8, 0.6], [0, 1]]), ball(x + 0.07 * s, y + 0.22 * s, z + 0.05 * s, 0.05 * s, 0.04 * s, 0.05 * s, 0xf4ecd8)]
      return biped({
        skin: 0x5a6b48, cloth: 0x4a4a3c, trim: moss, legs: 0x3e4034, boots: 0x4a5238, eyes: 0xc8ff5a, scale: 2.3, wide: 1.6, hair: null, bare: true,
        head: [ball(0, 0.27, -0.03, 0.52, 0.26, 0.48, moss), horn(0.2, 0.3, bone, 0.2, 0.34), horn(-0.2, 0.3, bone, 0.2, 0.34), turned(0, -0.05, 0.1, 0.34, 0.14, 0.3, 0x4e5e3e, [[0.7, 0], [1, 1]]), ...[-0.1, 0.1].map((x) => path([[x, 0.04, 0.23, 0.028], [x * 1.2, 0.17, 0.26, 0.004]], bone)), ...[-0.12, -0.04, 0.05, 0.13].map((x, i) => path([[x, 0.02, 0.2, 0.035], [x, -0.16 - (i % 2) * 0.07, 0.24, 0.008]], moss))],
        body: [ball(0, 0, -0.28, 0.98, 0.8, 0.56, moss), rock(0.24, 0.42, -0.34, 0.46, 0.3, 0.36, 0x6a6a5e, 1), rock(-0.28, 0.34, -0.4, 0.4, 0.3, 0.32, 0x7a7a6c, 2), ...mushroom(0.24, 0.7, -0.32, 1.1, cap), ...mushroom(-0.16, 0.72, -0.26, 0.8, 0xe8c04a), ...mushroom(-0.36, 0.6, -0.4, 0.9, cap), path([[-0.34, 0.46, 0.14, 0.035], [-0.02, 0.24, 0.29, 0.035], [0.34, 0, 0.2, 0.03]], 0x3f5a30), ...[[-0.18, 0.32, 0.25], [0.12, 0.14, 0.27]].map(([x, y, z]) => ball(x!, y!, z!, 0.14, 0.07, 0.07, 0x8fb45a)), skirt(moss, 0.78, 0.3, 0.6)],
        shoulders: [ball(0, -0.1, 0, 0.44, 0.24, 0.44, moss)], right: maul(0x6a6a5e), left: [rock(0, -0.7, 0.04, 0.32, 0.3, 0.34, 0x6a6a5e)],
      })
    }
    case 'kilnmother': {
      const [clay, hot] = [0x4a241c, 0xff8a30]
      return biped({
        skin: 0x3a2a28, cloth: 0x5a2a20, trim: hot, legs: 0x3a201a, boots: 0x2c1a18, eyes: 0xffd060, scale: 2.25, wide: 1.6, hair: null,
        head: [turned(0, 0.32, -0.01, 0.46, 0.3, 0.44, 0x4a3a36, [[1, 0], [0.8, 0.4], [0.7, 0.8], [0.86, 0.86], [0.8, 1]]), ...flame(0, 0.58, -0.01, 0.28, 0.34, 0xffa040), ...[-1, 1].map((s) => path([[s * 0.2, 0.28, -0.02, 0.05], [s * 0.34, 0.2, -0.06, 0.045], [s * 0.36, 0, -0.08, 0.02]], 0x2c1a18)), path([[-0.1, 0.02, 0.2, 0.02], [0, 0.05, 0.22, 0.02], [0.1, 0.02, 0.2, 0.02]], hot, true)],
        // Her belly is the kiln: a glowing mouth behind bars.
        body: [turned(0, -0.44, 0, 1, 0.62, 0.78, clay, [[1, 0], [0.98, 0.2], [0.8, 0.7], [0.7, 1]]), turned(0, -0.36, 0, 1, 0.06, 0.78, hot, [[1, 0], [0.98, 1]]), turned(0, 0.02, 0.24, 0.46, 0.4, 0.08, 0x2c1a18, [[1, 0], [0.9, 1]], { lying: true }), turned(0, 0.06, 0.27, 0.36, 0.31, 0.06, 0xff7a20, [[1, 0], [0.6, 1]], { lying: true, glow: true }), ...[-0.1, 0, 0.1].map((x) => path([[x, 0.05, 0.32, 0.016], [x, 0.38, 0.32, 0.016]], 0x2c1a18)), ...[[-0.24, -0.22], [0.26, -0.14], [0.06, -0.26]].map(([x, y]) => path([[x!, y!, 0.36, 0.014], [x! + 0.06, y! + 0.09, 0.345, 0.018], [x! + 0.02, y! + 0.2, 0.31, 0.008]], hot, true)), ...[-0.2, 0.2].flatMap((x) => [path([[x, 0.36, -0.24, 0.08], [x * 1.2, 0.74, -0.34, 0.06]], 0x3a2a28), ball(x * 1.2, 0.72, -0.34, 0.1, 0.06, 0.1, 0xffa040, true)])],
        shoulders: [turned(0, -0.12, 0, 0.46, 0.27, 0.46, 0x2c1a18, [[1, 0], [0.9, 0.5], [0.4, 0.9], [0, 1]]), turned(0, -0.11, 0, 0.47, 0.04, 0.47, hot, [[1, 0], [1, 1]], { glow: true })],
        right: [...maul(0x7a3a24), ...[-0.25, 0.22].map((y) => turned(0, FIST + y, 0.9, 0.26, 0.03, 0.26, hot, [[1, 0], [1, 1]], { sides: 8, glow: true }))], left: [ball(0, -0.68, 0.06, 0.28, 0.28, 0.3, hot, true), ...flame(0, -0.5, 0.06, 0.2, 0.26, hot)],
      })
    }
    case 'rimecaller': {
      // Bright ice would burn out to white in the glow.
      const [ice, deep] = [0x4a94c0, 0x3c608a]
      return biped({
        skin: 0xa8c8dc, cloth: 0x4a7098, trim: 0xe8f8ff, legs: 0x36587c, eyes: 0xffffff, scale: 2.1, wide: 1.2, hair: null,
        head: [turned(0, 0.32, 0, 0.5, 0.1, 0.48, 0xd8f0ff, [[0.96, 0], [1, 1]]), ...[-2, -1, 0, 1, 2].map((i) => crystal(Math.sin(i * 0.62) * 0.22, 0.36, Math.cos(i * 0.62) * 0.2, 0.1, 0.42 - Math.abs(i) * 0.08, ice, { glow: true, tilt: [0.12, 0, -i * 0.12] })), ball(0, 0.04, -0.1, 0.5, 0.42, 0.36, 0xe8f8ff), ...[-0.2, 0.2].map((x) => path([[x, 0.2, 0.02, 0.07], [x * 1.3, -0.08, 0.06, 0.06], [x * 1.2, -0.34, 0.12, 0.012]], 0xe8f8ff)), ...[-0.08, 0, 0.08].map((x) => path([[x, 0.05, 0.16, 0.05], [x, -0.12, 0.21, 0.035], [x * 0.5, x ? -0.26 : -0.34, 0.2, 0.004]], 0xe8f8ff))],
        body: [skirt(deep, 0.86, 0.48, 0.66), turned(0, -0.42, 0, 0.9, 0.09, 0.7, 0xe8f8ff, [[0.96, 0], [1, 0.5], [0.94, 1]]), turned(0, 0.36, -0.02, 0.86, 0.22, 0.62, 0xe8f8ff, [[0.86, 0], [1, 0.35], [0.8, 0.8], [0.4, 1]]), cape(0x2f4c70, 0.8, 0.88, -0.22), crystal(0, 0.2, 0.22, 0.13, 0.22, ice, { glow: true }), ...[-1, 1].map((s) => path([[s * 0.05, -0.4, 0.33, 0.016], [s * 0.05, 0, 0.21, 0.016]], 0xe8f8ff))],
        shoulders: [...[-0.1, 0.02].map((y, i) => crystal(0, y, -0.04, 0.16 - i * 0.04, 0.3 + i * 0.06, 0x9ad4f4, { tilt: [-0.2, 0, i ? -0.4 : 0.4] })), turned(0, -0.5, 0.05, 0.3, 0.2, 0.3, 0x4a7098, [[1, 0], [0.64, 1]])],
        right: [path([[0, -0.94, 0.14, 0.036], [0.02, -0.2, 0.14, 0.036], [0, 0.32, 0.14, 0.032]], 0x8ab0c8), crystal(0, 0.28, 0.14, 0.28, 0.6, ice, { glow: true }), crystal(0.1, 0.24, 0.14, 0.13, 0.32, 0x3a80ac, { glow: true, tilt: [0, 0, -0.6] }), crystal(-0.1, 0.24, 0.14, 0.13, 0.32, 0x3a80ac, { glow: true, tilt: [0, 0, 0.6] }), turned(0, 0.22, 0.14, 0.16, 0.12, 0.16, 0xe8f8ff, [[0.5, 0], [1, 1]])],
      })
    }
    case 'hollowwarden': {
      const [iron, lit] = [0x5a5078, 0xc08cff]
      return biped({
        skin: 0x18141f, cloth: 0x443a58, trim: 0x9a5cff, legs: 0x342c44, boots: iron, eyes: lit, scale: 2.35, wide: 1.45, hair: null,
        head: [turned(0, -0.02, 0, 0.5, 0.52, 0.47, iron, [[0.62, 0], [0.9, 0.14], [0.96, 0.24], [0.6, 0.26]]), turned(0, 0.27, -0.01, 0.54, 0.26, 0.51, iron, [[1, 0], [0.94, 0.4], [0.6, 0.85], [0, 1]]), mid(0, 0.02, 0.22, 0.045, 0.28, 0.05, iron), ...[-1, 1].map((s) => path([[s * 0.24, 0.02, 0.1, 0.03], [s * 0.2, 0.24, 0.17, 0.03]], iron)), horn(0.22, 0.34, 0x5a5070, 0.2, 0.42, -0.02), horn(-0.22, 0.34, 0x5a5070, 0.2, 0.42, -0.02), ...[-0.14, 0, 0.14].map((x) => crystal(x, 0.4, 0.17 - Math.abs(x) * 0.4, 0.09, x ? 0.24 : 0.36, 0x9a5cff, { glow: true }))],
        body: [turned(0, 0.06, 0.02, 0.88, 0.48, 0.58, iron, [[0.7, 0], [0.84, 0.3], [1, 0.75], [0.7, 1]]), crystal(0, 0.12, 0.29, 0.17, 0.32, 0x9a5cff, { glow: true }), ...[-1, 1].flatMap((s) => [path([[s * 0.1, 0.2, 0.29, 0.016], [s * 0.24, 0.36, 0.23, 0.014], [s * 0.34, 0.38, 0.1, 0.006]], 0x9a5cff, true), slab(s * 0.18, -0.24, 0.2, 0.3, 0.32, 0.08, iron, 0.84, 0.8, { tilt: [0.12, 0, s * 0.1] })]), cape(0x4a1f38, 0.94, 1.02, -0.27, 0.54), skirt(0x221d2c, 0.74, 0.34, 0.54)],
        shoulders: [turned(0, -0.12, 0, 0.48, 0.28, 0.48, iron, [[1, 0], [0.94, 0.35], [0.5, 0.85], [0, 1]]), turned(0, -0.12, 0, 0.49, 0.04, 0.49, 0x9a5cff, [[1, 0], [1, 1]]), ...[-0.12, 0.12].map((z) => path([[0, 0.06, z, 0.05], [0, 0.24, z * 1.6, 0.005]], 0x5a5070))],
        right: [...sword(0x6a4a9a), blade(0.21, 0.88, 0.145, 0x8a50d8, { glow: true, w: 0.062 }), ...[0.42, 0.62].flatMap((z) => [-1, 1].map((s) => path([[0, FIST + s * 0.04, z, 0.025], [0, FIST + s * 0.13, z - 0.05, 0.004]], 0x6a4a9a)))], left: moved(shield(iron, 0x9a5cff, 0.86, 0.7), 0.06, 0, 0),
      })
    }
  }
}
