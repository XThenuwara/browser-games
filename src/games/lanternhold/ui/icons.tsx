import { memo, useLayoutEffect, useRef } from 'react'
import { ITEM_BASES } from '../rules/items'
import { GEAR_TIERS, isOre, ORES } from '../rules/tiers'
import type { BossKind, BuildingKind, OreKind, TroopKind } from '../rules/types'
import { armourParts, figureFor, torso, weaponBoxes, type Figure } from '../view/figures'
import { paint } from '../view/paint'
import { mushroom, pine } from '../view/plants'
import { crystal, DARK, flag, flame, IRON, lamp, rock } from '../view/pieces'
import { structureBoxes, topAt } from '../view/structures'
import { ball, hexOf, mid, mixHex, moved, path, slab, soft, tube, turned, type Box } from '../view/voxels'

/** Icons are the models of the game itself, drawn from the same corner as the camera sees them. */

/** Sharp enough for the largest icon on a dense screen. */
const PIXELS = 128
const painted = new Map<string, ImageData>()

const parts = (f: Figure, names: string[]) => f.parts.filter((p) => names.includes(p.name)).flatMap((p) => moved(p.boxes, ...p.pivot))
const WOOD = 0x8a6238
const GOLD = 0xffc860
const STEEL = 0xb8c2d0

const flask = (c: number): Box[] => [turned(0, 0, 0, 0.8, 1.1, 0.8, c, [[0.7, 0], [1, 0.1], [0.96, 0.5], [0.5, 0.72], [0.4, 0.86], [0.46, 1]], { glow: true }), tube(0, 0.62, 0, 0.62, 0.08, 0.62, GOLD), tube(0, 1.06, 0, 0.42, 0.1, 0.42, 0xd0d8e0), turned(0, 1.14, 0, 0.3, 0.24, 0.3, WOOD, [[0.8, 0], [1, 1]])]
const pennant = (c: number, sign: number): Box[] => [path([[0, 0, 0, 0.075], [0, 1.95, 0, 0.055]], WOOD), ball(0, 1.9, 0, 0.2, 0.2, 0.2, GOLD), flag(0, 0.85, 0, 1.25, 0.95, c), ball(0.3, 1.18, 0.02, 0.28, 0.28, 0.14, sign), turned(0, 0, 0, 0.5, 0.16, 0.5, 0x74848e, [[1, 0], [0.5, 1]])]
/** Signs are built when they are first shown. */
const SIGNS = {
  stone: () => [rock(0, 0, 0, 1.1, 0.9, 1, 0xc2c8d0), rock(0.62, 0, 0.3, 0.5, 0.4, 0.46, 0xa8b0ba, 1), rock(-0.4, 0, 0.5, 0.46, 0.34, 0.42, 0xd4dae0, 2)],
  ember: () => [turned(0, 0, 0, 1.1, 0.3, 1.1, 0x7a3a22, [[0.6, 0], [1, 0.6], [0.9, 1]]), ...flame(0, 0.2, 0, 0.9, 1.35, 0xff8a2c)],
  sigils: () => [crystal(0, 0, 0, 0.8, 1.3, 0xd8405a, { glow: true }), crystal(0.34, 0, 0.2, 0.42, 0.7, 0xff8a90, { glow: true, tilt: [0.1, 0, -0.4] }), crystal(-0.3, 0, 0.3, 0.38, 0.6, 0xff8a90, { glow: true, tilt: [0.3, 0, 0.4] })],
  collect: () => [slab(0, 0, 0, 1.25, 0.65, 0.9, WOOD, 1.12, 1.12, { boards: 5 }), slab(0, 0.6, 0, 1.5, 0.12, 1.1, 0x5a3e26), rock(-0.32, 0.6, 0, 0.7, 0.5, 0.7, 0xc2c8d0), ball(0.34, 0.58, 0.05, 0.62, 0.56, 0.62, 0xff9a3a, true)],
  build: () => [path([[0, 0, 0, 0.09], [0, 1.4, 0, 0.075]], WOOD), slab(0, 1.25, 0.05, 0.4, 0.42, 1, STEEL, 0.9), mid(0, 1.22, 0, 0.3, 0.5, 0.26, 0x5a5268)],
  hero: () => parts(figureFor('hero'), ['head']),
  army: () => parts(figureFor('footman'), ['head']),
  craft: () => structureBoxes('workbench', 3).base,
  dungeons: () => [...pine(0x3f7a44, 0x6a9a4a), rock(0.95, 0, 0.5, 0.9, 0.7, 0.8, 0xa08a70), ...mushroom(-0.85, 0.75, 0.5, 0.62, 0xd8523a)],
  raids: () => pennant(0xd8402e, GOLD),
  defence: () => structureBoxes('arrow', 3).base,
  roll: () => [path([[0, 0.15, -0.6, 0.02], [0, 0.15, -0.1, 0.14], [0, 0.15, 0.6, 0.16]], 0xffe2a8, true), turned(0, 0, 0.8, 0.95, 0.3, 0.75, 0xffe2a8, [[1, 0], [0, 1]], { lying: true, glow: true })],
  potion: () => [turned(0, 0, 0, 1.05, 1.25, 1.05, 0xe83a4a, [[0.5, 0], [0.9, 0.14], [1, 0.36], [0.8, 0.62], [0.36, 0.8], [0.32, 1]], { glow: true }), tube(0, 1.2, 0, 0.46, 0.13, 0.46, 0xd0d8e0), turned(0, 1.3, 0, 0.32, 0.26, 0.32, WOOD, [[0.8, 0], [1, 1]])],
  relic: () => [turned(0, 0, 0, 0.85, 0.24, 0.85, GOLD, [[1, 0], [0.6, 1]]), ball(0, 0.18, 0, 0.85, 0.94, 0.85, 0xff7a4a, true), turned(0, 1.02, 0, 0.62, 0.24, 0.62, GOLD, [[1, 0], [0.2, 1]]), ball(0, 1.2, 0, 0.2, 0.2, 0.2, GOLD)],
  flare: () => [...lamp(0, 0, 0, 0.8, 0xffc04a), ...Array.from({ length: 8 }, (_, i) => i * 0.785).map((a) => path([[Math.cos(a) * 0.62, 0.55 + Math.sin(a) * 0.62, 0, 0.055], [Math.cos(a) * 0.95, 0.55 + Math.sin(a) * 0.95, 0, 0.015]], 0xffe08a, true))],
  fury: () => flask(0xffa030),
  ward: () => flask(0xe8dcc4),
  haste: () => flask(0x6ad85a),
  gleam: () => flask(0xffe060),
  lance: () => [turned(0, 0.3, 0.1, 0.62, 0.62, 1.5, 0xff8a2c, [[0, 0], [0.45, 0.35], [1, 0.8], [0.6, 1]], { lying: true, glow: true }), ball(0, 0.36, 0.55, 0.5, 0.5, 0.5, 0xffe08a, true)],
  rime: () => [0, 1.047, 2.094].map((a) => path([[Math.cos(a) * 0.8, 0.8 + Math.sin(a) * 0.8, 0, 0.07], [-Math.cos(a) * 0.8, 0.8 - Math.sin(a) * 0.8, 0, 0.07]], 0x9ae0ff, true)).concat(ball(0, 0.62, 0, 0.36, 0.36, 0.3, 0xe8f8ff, true)),
  storm: () => [path([[0.3, 1.7, 0, 0.11], [-0.18, 0.95, 0, 0.13]], 0xffe26a, true), path([[-0.18, 0.95, 0, 0.13], [0.28, 0.9, 0, 0.12]], 0xffe26a, true), path([[0.28, 0.9, 0, 0.12], [-0.22, 0, 0, 0.02]], 0xffe26a, true)],
  aim: () => [...[0, 1, 2, 3].map((i) => path([0.35, 0.785, 1.22].map((a) => [Math.cos(a + i * 1.571) * 0.7, 0.8 + Math.sin(a + i * 1.571) * 0.7, 0, 0.09] as const), 0xff6a4a, true)), ball(0, 0.68, 0, 0.24, 0.24, 0.24, 0xffe0c0, true)],
  auto: () => [...weaponBoxes('sword', 3), path([0.4, 1.3, 2.2, 3.1, 4].map((a) => [Math.cos(a) * 0.62, -0.5 + Math.sin(a) * 0.62, 0.45, 0.06] as const), GOLD, true)],
  rally: () => pennant(0x5a8a3c, 0xfff0c8),
  builder: () => [path([[0, 0, 0, 0.09], [0, 1.2, 0, 0.075]], WOOD), slab(0, 1.05, 0, 0.36, 0.36, 0.8, 0x9a90a8, 0.9)],
  lock: () => [soft(0, 0, 0, 1, 0.8, 0.45, 0x7a6a56), path([[-0.3, 0.7, 0, 0.085], [-0.3, 1.1, 0, 0.085], [0, 1.36, 0, 0.085], [0.3, 1.1, 0, 0.085], [0.3, 0.7, 0, 0.085]], 0xa89c88), ball(0, 0.34, 0.2, 0.24, 0.24, 0.07, 0x1d1824), mid(0, 0.18, 0.21, 0.1, 0.24, 0.04, 0x1d1824)],
} satisfies Record<string, () => Box[]>
export type Sign = keyof typeof SIGNS | OreKind

const oreBoxes = (ore: OreKind): Box[] => {
  const c = hexOf(GEAR_TIERS[ORES.indexOf(ore)]!.color)
  const glow = ORES.indexOf(ore) >= 3
  return [rock(0, 0, 0, 1.2, 0.62, 1.1, mixHex(c, 0x2a2430, 0.45)), crystal(-0.1, 0.34, 0, 0.46, 0.8, c, { glow, tilt: [0, 0, 0.12] }), crystal(0.3, 0.3, 0.12, 0.34, 0.56, mixHex(c, 0xffffff, 0.15), { glow, tilt: [0.15, 0, -0.45] }), crystal(-0.24, 0.26, 0.38, 0.28, 0.46, mixHex(c, 0xffffff, 0.15), { glow, tilt: [0.5, 0, 0.3] })]
}

const RELICS: Record<string, () => Box[]> = {
  nova: () => [turned(0, 0, 0, 0.8, 0.18, 0.8, DARK, [[1, 0], [0.7, 1]]), ball(0, 0.12, 0, 0.8, 0.8, 0.8, 0xff8a2c, true), ...[0, 1, 2, 3].map((i) => path([[Math.cos(i * 1.571) * 0.34, 0.14, Math.sin(i * 1.571) * 0.34, 0.035], [Math.cos(i * 1.571) * 0.44, 0.52, Math.sin(i * 1.571) * 0.44, 0.035], [Math.cos(i * 1.571) * 0.24, 0.92, Math.sin(i * 1.571) * 0.24, 0.035]], GOLD)), turned(0, 0.86, 0, 0.56, 0.24, 0.56, GOLD, [[1, 0], [0.2, 1]]), ball(0, 1.04, 0, 0.2, 0.2, 0.2, GOLD)],
  banner: () => pennant(0x3fae6a, 0xe8f4ff),
  frost: () => [crystal(0, 0, 0, 0.5, 1.3, 0xaee6ff, { glow: true }), crystal(0.36, 0, 0.06, 0.34, 0.85, 0x8ad4ff, { glow: true, tilt: [0, 0, -0.3] }), crystal(-0.08, 0, 0.38, 0.32, 0.66, 0x5ab4e8, { glow: true, tilt: [0.35, 0, 0.1] })],
  storm: () => [turned(0, 0, 0, 0.8, 0.66, 0.8, IRON, [[1, 0], [0.8, 0.16], [0.3, 0.32], [0.3, 0.75], [0.66, 1]]), ball(0, 0.58, 0, 0.78, 0.78, 0.78, 0x8affc8, true), ...[0.8, 2.4, 4].map((a) => path([[Math.cos(a) * 0.24, 0.6, Math.sin(a) * 0.24, 0.04], [Math.cos(a) * 0.46, 0.92, Math.sin(a) * 0.46, 0.035], [Math.cos(a) * 0.34, 1.3, Math.sin(a) * 0.34, 0.01]], GOLD))],
}

const BEND = 2.8
const UPRIGHT = new Set(['shortbow', 'longbow', 'snarebow'])
/** Seen from this corner an upright bow is hardly more than a line, so an icon bends it more. Only its line: the pieces on it stay round. */
const bent = (boxes: Box[]): Box[] => boxes.map((b) => (b.points
  ? { ...b, z: b.z * BEND, points: b.points.map(([x, y, z, r]) => [x!, y!, z! * BEND, r!]) }
  : { ...b, z: (b.z + b.d / 2) * BEND - b.d / 2 }))
function itemBoxes(base: string, tier: number): Box[] {
  const slot = ITEM_BASES[base]!.slot
  if (slot === 'relic') return (RELICS[base] ?? SIGNS.relic)()
  if (UPRIGHT.has(base)) return bent(weaponBoxes(base, tier))
  if (slot !== 'armour') return weaponBoxes(base, tier)
  const worn = armourParts(base, tier)
  // An empty coat: chest and short sleeves.
  return [...torso(worn.cloth, 0xc99a3f), ...worn.body, ...[0.32, -0.32].flatMap((x) => moved([path([[0, 0, 0, 0.1], [Math.sign(x) * 0.05, -0.24, 0, 0.09]], worn.cloth), ...worn.shoulder], x, 0.49, 0))]
}

const jobs = new Set<() => void>()
let timer = 0
const work = () => {
  const end = performance.now() + 8
  for (const job of jobs) {
    jobs.delete(job)
    job()
    if (performance.now() > end) break
  }
  timer = jobs.size ? window.setTimeout(work, 4) : 0
}
/** Does the job in a moment, in small portions with the others: a menu full of new pictures must not stop the game. Gives back how to call it off. */
export function soon(job: () => void) {
  jobs.add(job)
  timer ||= window.setTimeout(work)
  return () => void jobs.delete(job)
}

const Drawn = memo(function Drawn({ boxes, name, className }: { boxes: () => Box[]; name: string; className: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    if (!('CanvasRenderingContext2D' in window)) return
    const show = () => {
      let image = painted.get(name)
      if (!image) painted.set(name, (image = new ImageData(paint(boxes(), PIXELS), PIXELS)))
      canvas.current?.getContext('2d')?.putImageData(image, 0, 0)
    }
    if (!painted.has(name)) return soon(show)
    show()
  }, [name, boxes])
  return (
    <span aria-hidden className={`lh-icon inline-block shrink-0 ${className}`}>
      <canvas ref={canvas} width={PIXELS} height={PIXELS} className="size-full" />
    </span>
  )
}, (a, b) => a.name === b.name && a.className === b.className)

type Size = { className?: string }
export const SignIcon = ({ of, className = 'size-5' }: { of: Sign } & Size) =>
  <Drawn name={`sign ${of}`} className={className} boxes={() => (isOre(of) ? oreBoxes(of) : SIGNS[of]())} />
export const ItemIcon = ({ base, tier, className = 'size-10' }: { base: string; tier: number } & Size) => <Drawn name={`item ${base} ${tier}`} className={className} boxes={() => itemBoxes(base, tier)} />
export const BuildingIcon = ({ kind, level = 1, className = 'size-14' }: { kind: BuildingKind; level?: number } & Size) => (
  <Drawn name={`building ${kind} ${level}`} className={className} boxes={() => {
    const { base, top } = structureBoxes(kind, level)
    const half = topAt(kind)
    return [...base, ...moved(top ?? [], half, 0, half)]
  }} />
)
export const TroopIcon = ({ kind, className = 'size-10' }: { kind: TroopKind } & Size) => <Drawn name={`troop ${kind}`} className={className} boxes={() => parts(figureFor(kind), ['head', 'body', 'wingL', 'wingR'])} />
export const BossIcon = ({ kind, className = 'size-10' }: { kind: BossKind } & Size) => <Drawn name={`boss ${kind}`} className={className} boxes={() => parts(figureFor(kind), ['head'])} />
