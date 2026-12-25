import * as THREE from 'three'
import { canDeploy, FOE, FREE, HAZARD, lockMark, DRAUGHTS, wading, PLAYER, ROLL_TIME, type BattleEvent, type Drop, type Structure, type World, type Zone } from '../rules/battle'
import { equippedItem, RARITIES, type HeroLoadout } from '../rules/items'
import { GEAR_TIERS, gearTier, isOre, ORES } from '../rules/tiers'
import { helpWith, type Hue } from '../rules/puzzle'
import { FIELD, MARGIN } from '../rules/raid'
import type { DungeonId, OreKind, SaveState } from '../rules/types'
import type { Audio } from './audio'
import { heroFigure } from './figures'
import { Bars, cube, flatMaterial, gems, heroMark, lockRing, ring } from './marks'
import { dungeonScenery, fieldScenery, type Scenery } from './scenery'
import { release, type Stage } from './stage'
import { chestBoxes, rubble, structureBoxes, structureLamps, topAt } from './structures'
import { UnitRenderer } from './unitRenderer'
import { crystal, IRON } from './pieces'
import { GLOW, hexOf, merge, meshOf, mixHex, path, shared, tube, turned } from './voxels'

/** Our own arrows are cold light, so they stand out from what flies at us. */
const OUR_ARROW = 0x59dcff
const SHOT_COLORS = { arrow: 0xffe2a8, bolt: 0xc8b0ff, ball: 0x2a2c34, shard: 0x9af0d0, fire: 0xff7a2a, stone: 0xb8b4a8, axe: 0xc8d4e0, spark: 0x9ae8ff }
/** The red ground goes on this far outside the field, so its border shows. */
const EDGE = 6
const DROP_COLORS: Record<Exclude<Drop['kind'], 'item'>, number> = { stone: 0xc2c8d0, ember: 0xff8a36, heart: 0xff4a5a, ...(Object.fromEntries(GEAR_TIERS.map((t) => [t.ore, hexOf(t.color)])) as Record<OreKind, number>) }
const rarityHex = (r: keyof typeof RARITIES) => hexOf(RARITIES[r].color)

const BREWS = { fury: 0xffa030, ward: 0xf0e4c8, haste: 0x8af07a, gleam: 0xffe48a }
const SPELL_COLORS = { lance: 0xff8a30, rime: 0x9ae0ff, storm: 0xffe890 }

interface Built { group: THREE.Group; top: THREE.Object3D | null; broken: boolean }

/** With what is worn, or with the weapons in hand during a fight. */
export function heroLook(save: SaveState, held?: HeroLoadout) {
  const blade = held ? held.blade.item : equippedItem(save, 'blade')
  const armour = equippedItem(save, 'armour')
  const bow = held ? held.bow.item : equippedItem(save, 'bow')
  return heroFigure({ blade: blade?.base ?? null, bladeTier: blade?.tier ?? 1, bow: bow?.base ?? null, bowTier: bow?.tier ?? 1, armour: armour?.base ?? null, armourTier: armour?.tier ?? 1, rarity: armour ? rarityHex(armour.rarity) : 0xc99a3f })
}

/** The ground as it is once every maze is open: bars close the ways, not walls. */
function unsealed(world: World) {
  const solid = world.solid.slice()
  for (const p of world.dungeon?.puzzles ?? []) for (const tile of p.seal) solid[tile] = FREE
  return solid
}
const HUE_COLORS: Record<Hue, number> = { amber: 0xffa030, blue: 0x4a9aff, green: 0x5ae06a, rose: 0xff5aa8 }
/** A lantern on a post. Dark ones keep a hint of their colour, so that they can be told apart. */
const stoneBoxes = (hue: Hue, lit: boolean) => {
  const c = lit ? HUE_COLORS[hue] : mixHex(HUE_COLORS[hue], 0x1a1620, 0.4)
  return [
    turned(0, 0, 0, 0.8, 0.2, 0.8, 0x6a5e50, [[1, 0], [0.94, 0.5], [0.7, 1]], { sides: 8 }), turned(0, 0.18, 0, 0.36, 0.62, 0.36, 0x7c7060, [[1, 0], [0.7, 0.2], [0.62, 0.8], [1, 1]], { sides: 8 }), turned(0, 0.8, 0, 0.56, 0.08, 0.56, IRON, [[1, 0], [0.9, 1]], { sides: 8 }),
    turned(0, 0.88, 0, 0.4, 0.46, 0.4, c, [[0.7, 0], [1, 0.4], [0.8, 0.8], [0.4, 1]], { glow: lit }), ...[0.785, 2.356, 3.927, 5.498].map((a) => path([[Math.cos(a) * 0.23, 0.86, Math.sin(a) * 0.23, 0.02], [Math.cos(a) * 0.25, 1.1, Math.sin(a) * 0.25, 0.02], [Math.cos(a) * 0.12, 1.36, Math.sin(a) * 0.12, 0.02]], IRON)),
    turned(0, 1.32, 0, 0.42, 0.2, 0.42, IRON, [[1, 0], [0.6, 0.5], [0, 1]], { sides: 8 }), tube(0, 0.2, 0, 0.62, 0.05, 0.62, HUE_COLORS[hue], { glow: lit }),
  ]
}
/** Iron bars across one tile, with a light in each. */
const barBoxes = () => merge([...[0.17, 0.5, 0.83].flatMap((x) => [path([[x, 0, 0.5, 0.06], [x, 2, 0.5, 0.055]], IRON), turned(x, 1.98, 0.5, 0.17, 0.32, 0.17, 0xffa83c, [[0.6, 0], [1, 0.3], [0, 1]], { sides: 6, glow: true })]), ...[0.5, 1.5].map((y) => path([[0, y, 0.5, 0.05], [1, y, 0.5, 0.05]], IRON))])

export function buildStructure(kind: Structure['kind'], level: number): Built {
  const model = structureBoxes(kind, level)
  const group = meshOf(shared(`${kind}${level}`, () => model.base))
  let top: THREE.Object3D | null = null
  if (model.top) {
    top = meshOf(shared(`${kind}${level} top`, () => model.top!))
    const half = topAt(kind)
    top.position.set(half, 0, half)
    group.add(top)
  }
  return { group, top, broken: false }
}

/** Shows one battle world. Reads it, never changes it, and empties its event list. */
export class BattleView {
  private readonly stage: Stage
  private readonly audio: Audio
  private readonly world: World
  private readonly root = new THREE.Group()
  private readonly scenery: Scenery
  private readonly units: UnitRenderer
  private readonly bars = new Bars()
  private readonly bolts = gems(220, 'ball')
  private readonly drops = gems(160, 'soft')
  private readonly beams = cube(24, 0.28)
  private readonly red = cube((FIELD + EDGE * 2) ** 2, 0.24)
  private readonly built = new Map<number, Built>()
  private readonly zones = new Map<number, THREE.Group>()
  private readonly slashes: { mesh: THREE.Mesh; life: number }[] = []
  private readonly waves: { mesh: THREE.Mesh; life: number; grow: number }[] = []
  private readonly chests: { shut: THREE.Group; open: THREE.Group }[] = []
  private readonly gate = new THREE.Group()
  /** Bars and lanterns of each maze; the first of a pair burns. */
  private readonly seals: { seal: THREE.Group; stones: THREE.Group[][] }[] = []
  private readonly portal: THREE.Group
  private readonly mark = heroMark()
  private readonly rallyRing = ring(1.1, 0xffd070, 0.16)
  private readonly lock = lockRing()
  private readonly save: SaveState
  /** What the figure of the hero holds now. */
  private held: HeroLoadout | undefined
  private redKey = ''
  private rollAt = -9
  private readonly m = new THREE.Matrix4()
  private readonly q = new THREE.Quaternion()
  private readonly q2 = new THREE.Quaternion()
  private readonly up = new THREE.Vector3(0, 1, 0)
  private readonly side = new THREE.Vector3(1, 0, 0)
  private readonly p = new THREE.Vector3()
  private readonly s = new THREE.Vector3()

  constructor(stage: Stage, audio: Audio, world: World, save: SaveState, place: { dungeon?: DungeonId; look?: number }) {
    this.stage = stage
    this.audio = audio
    this.world = world
    this.save = save
    this.units = new UnitRenderer(place.dungeon)
    this.scenery = place.dungeon ? dungeonScenery(place.dungeon, world.w, world.h, unsealed(world)) : fieldScenery(FIELD, MARGIN, place.look ?? 0)
    this.root.add(this.scenery.root, this.units.root, this.bars.root, this.bolts.mesh, this.drops.mesh, this.beams.mesh, this.red.mesh, this.mark, this.lock)
    ;(this.bolts.mesh.material as THREE.MeshBasicMaterial).color.setScalar(GLOW)
    ;(this.drops.mesh.material as THREE.MeshBasicMaterial).color.setScalar(1.5)
    ;(this.beams.mesh.material as THREE.MeshBasicMaterial).color.setScalar(GLOW)
    for (const s of world.structures) {
      const b = buildStructure(s.kind, s.level)
      b.group.position.set(s.x, 0, s.y)
      this.built.set(s.id, b)
      this.root.add(b.group)
    }
    if (world.dungeon) {
      for (const c of world.dungeon.chests) {
        const shut = meshOf(merge(chestBoxes(false)))
        const open = meshOf(merge(chestBoxes(true)))
        shut.position.set(c.x, 0, c.y)
        open.position.set(c.x, 0, c.y)
        open.visible = false
        this.chests.push({ shut, open })
        this.root.add(shut, open)
      }
      for (const tile of world.dungeon.gate) {
        const bars = meshOf(barBoxes())
        bars.position.set(tile % world.w, 0, Math.floor(tile / world.w))
        this.gate.add(bars)
      }
      for (const p of world.dungeon.puzzles) {
        const seal = new THREE.Group()
        const upright = Math.abs(p.seal[1]! - p.seal[0]!) > 1
        for (const tile of p.seal) {
          const bars = meshOf(barBoxes())
          bars.position.set(tile % world.w, 0, Math.floor(tile / world.w) + (upright ? 1 : 0))
          // The bars run along the opening, whichever way it faces.
          if (upright) bars.rotation.y = Math.PI / 2
          seal.add(bars)
        }
        const stones = p.stones.map((s) => [true, false].map((lit) => {
          const g = meshOf(merge(stoneBoxes(s.hue, lit)))
          g.position.set(s.x, 0, s.y)
          this.root.add(g)
          return g
        }))
        this.seals.push({ seal, stones })
        this.root.add(seal)
      }
      this.gate.position.y = -3
      this.root.add(this.gate)
    }
    this.portal = meshOf(merge([
      turned(0, 0, 0, 2.7, 0.14, 2.7, 0x6a5e50, [[1, 0], [0.94, 1]], { sides: 16 }), tube(0, 0.14, 0, 1.9, 0.04, 1.9, 0xffd890, { glow: true }), tube(0, 0.17, 0, 1.5, 0.03, 1.5, 0x544a40), tube(0, 0.19, 0, 1.1, 0.03, 1.1, 0xffd890, { glow: true }),
      ...[0.785, 2.356, 3.927, 5.498].flatMap((a) => [turned(Math.cos(a) * 1.1, 0.1, Math.sin(a) * 1.1, 0.34, 0.24, 0.34, 0x7c7060, [[1, 0], [0.6, 1]], { sides: 8 }), crystal(Math.cos(a) * 1.1, 0.3, Math.sin(a) * 1.1, 0.24, 0.8, 0xffd890, { glow: true })]),
    ]))
    this.portal.visible = false
    this.rallyRing.position.y = 0.06
    this.rallyRing.visible = false
    this.root.add(this.portal, this.rallyRing)
    stage.scene.add(this.root)
    stage.setMood(this.scenery.mood, [...this.scenery.lamps, ...world.structures.flatMap((s) => structureLamps(s.kind, s.w, s.x, s.y))])
    stage.distance = world.mode === 'dungeon' ? 23 : 38
    const f = world.hero ?? { x: FIELD / 2, y: FIELD / 2 }
    stage.focus.set(f.x, 0.6, f.y)
  }

  frame(dt: number, alpha: number, aim: { x: number; y: number } | null, deploying: boolean) {
    const { world, stage } = this
    for (const e of world.events) this.show(e)
    world.events.length = 0

    const hero = world.hero
    const at = (u: { x: number; y: number; px: number; py: number }) => ({ x: u.px + (u.x - u.px) * alpha, z: u.py + (u.y - u.py) * alpha })
    if (hero) {
      const h = at(hero)
      // Look a little ahead of the hero, towards the pointer.
      const lead = aim ? { x: Math.max(-2.5, Math.min(2.5, (aim.x - h.x) * 0.16)), z: Math.max(-2.5, Math.min(2.5, (aim.y - h.z) * 0.16)) } : { x: 0, z: 0 }
      const k = 1 - Math.exp(-dt * 7)
      stage.focus.x += (h.x + lead.x - stage.focus.x) * k
      stage.focus.z += (h.z + lead.z - stage.focus.z) * k
      stage.heroLight(h.x, h.z, hero.hp > 0)
      this.mark.position.set(h.x, 0.05, h.z)
      this.mark.rotation.y = stage.time * 0.5
      this.mark.visible = hero.hp > 0
    }

    const L = world.control?.loadout
    if (L && (L.blade !== this.held?.blade || L.bow !== this.held.bow)) {
      this.held = L
      this.units.setHero(heroLook(this.save, L))
    }
    const mark = lockMark(world)
    this.lock.visible = !!mark
    if (mark) {
      this.lock.position.set(mark.x, 0.07, mark.y)
      this.lock.rotation.y = -stage.time * 1.6
      this.lock.scale.setScalar(mark.r * (1 + Math.sin(stage.time * 7) * 0.05))
    }
    const act = world.control?.act
    const style = act === 'spell' ? 'cast' : act === 'bow' ? 'shoot' : L?.blade.item?.base === 'glaive' ? 'thrust' : undefined

    const time = stage.time
    const clock = world.time
    this.units.begin()
    this.bars.begin()
    for (const u of world.units) {
      const p = at(u)
      const isHero = u === hero
      const rolling = isHero && world.control!.rollTime > 0 ? 1 - world.control!.rollTime / ROLL_TIME : 0
      const wet = wading(world, u)
      const y = u.def.flying ? 2 : wet ? -0.3 : isHero && world.solid[Math.floor(u.y) * world.w + Math.floor(u.x)] === HAZARD ? -0.25 : 0
      if (wet && u.moving && Math.random() < dt * 12) stage.spark(p.x, 0, p.z, 0xbfeaf4, 2, { speed: 1.2, up: 2.2, size: 0.09, life: 0.4 })
      this.units.draw({
        kind: u.kind, x: p.x, z: p.z, y, facing: u.facing, moving: u.moving, attack: clock - u.attackAt, hit: clock - u.hitAt,
        scale: u.elite ? 1.25 : 1, roll: rolling, down: u.hp <= 0, phase: u.id * 0.7, style: isHero ? style : undefined,
        tint: u.stun > 0 && u.slow > 0 ? 0x8fd8ff : u.slow > 0 ? 0xb8dcff : u.burn > 0 ? 0xffb890 : u.asleep ? 0xa8a8b8 : 0xffffff,
      }, time)
      if (isHero && u.hp > 0) {
        const { draughts } = world.control!
        for (const kind of ['fury', 'ward', 'haste', 'gleam'] as const) if (draughts[kind].left > 0 && Math.random() < dt * 16) stage.spark(p.x + (Math.random() - 0.5) * 0.8, 0.2 + y, p.z + (Math.random() - 0.5) * 0.8, BREWS[kind], 1, { speed: 0.3, up: 2, gravity: -1.5, size: 0.12, life: 0.6 })
      }
      if (u.burn > 0 && Math.random() < dt * 14) stage.spark(p.x, 0.8 + y, p.z, 0xff8a30, 1, { speed: 0.6, up: 1.6, gravity: -1, size: 0.12 })
      if (!isHero && !u.boss && u.hp < u.maxHp) this.bars.add(p.x, this.units.heightOf(u.kind) * (u.elite ? 1.25 : 1) + y + 0.35, p.z, u.hp / u.maxHp, u.elite ? 1.2 : 0.8, u.side === PLAYER ? 0x6ad07a : u.elite ? 0xffb040 : 0xf05a4a, stage.camera)
    }
    this.units.end()

    for (const s of world.structures) {
      const b = this.built.get(s.id)!
      if (s.hp <= 0) {
        if (!b.broken) {
          b.broken = true
          b.group.removeFromParent()
          release(b.group)
          b.group = meshOf(shared(`rubble${s.w}`, () => rubble(s.w)))
          b.group.position.set(s.x, 0, s.y)
          b.top = null
          this.root.add(b.group)
        }
        continue
      }
      if (b.top) b.top.rotation.y = Math.PI / 2 - s.aim
      const since = clock - s.hitAt
      b.group.position.x = s.x + (since < 0.12 ? Math.sin(since * 90) * 0.05 : 0)
      if (s.hp < s.maxHp) {
        this.bars.add(s.x + s.w / 2, s.kind === 'wall' ? 1.5 : 1.8 + s.w * 0.55, s.y + s.h / 2, s.hp / s.maxHp, s.kind === 'wall' ? 0.7 : 1.7, s.side === PLAYER ? 0x6ad07a : 0xf0b04a, stage.camera)
        if (s.hp < s.maxHp * 0.4 && s.kind !== 'wall' && Math.random() < dt * 5) stage.spark(s.x + s.w / 2, 1.6, s.y + s.h / 2, 0x4a4650, 1, { speed: 0.6, up: 1.5, gravity: -1.2, size: 0.3, life: 1.2 })
      }
    }
    this.bars.end()

    this.bolts.begin()
    for (const p of world.shots) {
      const length = p.kind === 'axe' || p.kind === 'spark' ? 0.34 : p.kind === 'ball' || p.kind === 'stone' ? 0.3 : p.kind === 'fire' ? 0.45 : 0.75
      const width = p.kind === 'axe' ? 0.12 : p.kind === 'spark' ? 0.24 : p.kind === 'ball' ? 0.34 : p.kind === 'stone' ? 0.24 : p.kind === 'fire' ? 0.36 : p.kind === 'shard' ? 0.2 : 0.09
      this.q.setFromAxisAngle(this.up, Math.PI / 2 - Math.atan2(p.vy, p.vx))
      if (p.kind === 'axe') {
        // Head over heels: a cross of two bars that turns.
        this.q.multiply(this.q2.setFromAxisAngle(this.side, p.life * 22))
        this.bolts.add(this.m.compose(this.p.set(p.x, p.z, p.y), this.q, this.s.set(0.1, 0.5, 0.1)), 0x8a6238)
      }
      this.bolts.add(this.m.compose(this.p.set(p.x, p.z, p.y), this.q, this.s.set(width, width, length)), p.side === PLAYER && p.kind === 'arrow' ? OUR_ARROW : SHOT_COLORS[p.kind])
      // A trail of light behind arrows and spells.
      if (p.kind !== 'ball' && p.kind !== 'stone' && Math.random() < dt * 45) stage.spark(p.x, p.z, p.y, p.side === PLAYER && p.kind === 'arrow' ? OUR_ARROW : SHOT_COLORS[p.kind], 1, { speed: 0.3, up: 0.3, gravity: 0, size: 0.11, life: 0.35 })
    }
    for (const z of world.zones) {
      if (!z.shell) continue
      const share = Math.min(1, z.delay / Math.min(1, z.total))
      this.bolts.add(this.m.compose(this.p.set(z.x, 0.3 + share * 11, z.y), this.q.setFromAxisAngle(this.up, time * 4), this.s.setScalar(0.55)), z.side === FOE && world.mode === 'dungeon' ? 0xff8a3a : 0x34363e)
    }
    this.bolts.end()

    this.drops.begin()
    this.beams.begin()
    for (const d of world.drops) {
      const y = 0.35 + Math.abs(Math.sin(time * 3 + d.id)) * 0.18 + Math.max(0, 0.45 - d.age) * 2
      const color = d.kind === 'item' ? rarityHex(d.item!.rarity) : DROP_COLORS[d.kind]
      const size = d.kind === 'item' ? 0.42 : d.kind === 'heart' ? 0.34 : isOre(d.kind) ? 0.32 : 0.26
      this.q.setFromAxisAngle(this.up, time * 2 + d.id)
      this.drops.add(this.m.compose(this.p.set(d.x, y, d.y), this.q, this.s.setScalar(size)), color)
      if (d.kind === 'item') this.beams.add(this.m.compose(this.p.set(d.x, 2, d.y), this.q, this.s.set(0.16, 4, 0.16)), color)
    }
    this.drops.end()
    this.beams.end()

    // Bubbles burst in the lava close to what is in view.
    const { vents } = this.scenery
    if (vents.length && Math.random() < dt * 26) {
      const v = vents[Math.floor(Math.random() * vents.length)]!
      if (Math.hypot(v.x - stage.focus.x, v.z - stage.focus.z) < 24) stage.spark(v.x + Math.random() - 0.5, v.y, v.z + Math.random() - 0.5, this.scenery.mood.air.specks[0]!.color, 3, { speed: 0.7, up: 3.4, gravity: 5, size: 0.13, life: 0.9 })
    }

    this.drawZones()
    this.drawFading(dt)
    this.rallyRing.visible = !!world.rally
    if (world.rally) {
      this.rallyRing.position.set(world.rally.x, 0.06, world.rally.y)
      this.rallyRing.scale.setScalar(1 + Math.sin(time * 6) * 0.12)
    }
    const d = world.dungeon
    if (d) {
      d.chests.forEach((c, i) => {
        this.chests[i]!.shut.visible = !c.open
        this.chests[i]!.open.visible = c.open
      })
      d.puzzles.forEach((p, i) => {
        const { seal, stones } = this.seals[i]!
        const help = helpWith(p)
        if (help && Math.random() < dt * 14) stage.spark(help.x, 0.3, help.y, 0xfff2c0, 1, { speed: 0.5, up: 3.4, gravity: -0.4, size: 0.14, life: 1.3 })
        seal.position.y += ((p.solved ? -3 : 0) - seal.position.y) * Math.min(1, dt * 4)
        p.stones.forEach((s, k) => {
          stones[k]![0]!.visible = s.lit
          stones[k]![1]!.visible = !s.lit
          if (s.lit && Math.random() < dt * 5) stage.spark(s.x, 1.2, s.y, HUE_COLORS[s.hue], 1, { speed: 0.3, up: 1.2, gravity: -0.6, size: 0.1, life: 0.9 })
        })
      })
      const shut = d.gateClosed && !d.portal
      this.gate.position.y += ((shut ? 0 : -3) - this.gate.position.y) * Math.min(1, dt * 9)
      if (d.portal) {
        this.portal.visible = true
        this.portal.position.set(d.portal.x, 0, d.portal.y)
        if (Math.random() < dt * 22) stage.spark(d.portal.x, 0.3, d.portal.y, 0xffe2a8, 1, { speed: 1, up: 3, gravity: -2, life: 0.9 })
      }
    }
    this.drawRed(deploying)
  }

  /** Tints every tile where troops may not land while a troop is selected. */
  private drawRed(on: boolean) {
    const key = on ? String(this.world.structures.filter((s) => s.hp > 0).length) : 'off'
    if (key === this.redKey) return
    this.redKey = key
    this.red.begin()
    if (on) for (let z = -EDGE; z < this.world.h + EDGE; z++) for (let x = -EDGE; x < this.world.w + EDGE; x++) {
      if (!canDeploy(this.world, x + 0.5, z + 0.5)) this.red.add(this.m.makeScale(0.94, 0.03, 0.94).setPosition(x + 0.5, 0.03, z + 0.5), 0xe0402a)
    }
    this.red.end()
  }

  private drawZones() {
    const seen = new Set<number>()
    for (const z of this.world.zones) {
      seen.add(z.id)
      let g = this.zones.get(z.id)
      if (!g) {
        g = this.zoneMark(z)
        this.zones.set(z.id, g)
        this.root.add(g)
      }
      const grow = 1 - Math.max(0, z.delay) / z.total
      const inner = g.children[1]!
      if (z.shape === 'circle') inner.scale.setScalar(Math.max(0.01, grow))
      else {
        inner.scale.x = Math.max(0.01, grow)
        inner.position.x = (z.length * grow) / 2
      }
    }
    for (const [id, g] of this.zones) if (!seen.has(id)) {
      release(g)
      this.zones.delete(id)
    }
  }
  private zoneMark(z: Zone): THREE.Group {
    const g = new THREE.Group()
    const color = z.side === FOE ? 0xff3a22 : 0x5ac8ff
    const shape = (opacity: number) => {
      const mesh = z.shape === 'circle'
        ? new THREE.Mesh(new THREE.CircleGeometry(z.r, 36), flatMaterial(color, opacity))
        : new THREE.Mesh(new THREE.PlaneGeometry(z.length, z.r * 2), flatMaterial(color, opacity))
      mesh.rotation.x = -Math.PI / 2
      if (z.shape === 'line') mesh.position.x = z.length / 2
      mesh.userData.ownMaterial = true
      return mesh
    }
    const inner = shape(0.35)
    inner.position.y = 0.01
    g.add(shape(0.22), inner)
    if (z.shape === 'circle') {
      const edge = ring(z.r, color, 0.09, 0.8)
      edge.position.y = 0.02
      g.add(edge)
    } else g.rotation.y = -z.angle
    g.position.set(z.x, 0.05, z.y)
    return g
  }

  private drawFading(dt: number) {
    const fade = (list: { mesh: THREE.Mesh; life: number; grow?: number }[], total: number) => {
      for (const s of list) {
        s.life -= dt
        ;(s.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, s.life / total) * 0.75
        if (s.grow) s.mesh.scale.setScalar(1 + s.grow * (1 - s.life / total))
        if (s.life <= 0) release(s.mesh)
      }
      for (let i = list.length - 1; i >= 0; i--) if (list[i]!.life <= 0) list.splice(i, 1)
    }
    fade(this.slashes, 0.16)
    fade(this.waves, 0.45)
  }
  private wave(x: number, z: number, radius: number, color: number) {
    const mesh = ring(Math.max(0.4, radius * 0.4), color, 0.22)
    mesh.position.set(x, 0.12, z)
    this.waves.push({ mesh, life: 0.45, grow: 1.5 })
    this.root.add(mesh)
  }

  /** A crooked line of light from the sky. */
  /** Kept thin and hardly brighter than white: five at once with a strong glow would blind the player. */
  private bolt(x: number, z: number) {
    const points: [number, number, number, number][] = []
    for (let i = 0; i <= 6; i++) points.push([i === 6 ? 0 : (Math.random() - 0.5) * 0.7, 4.8 - i * 0.8, i === 6 ? 0 : (Math.random() - 0.5) * 0.7, 0.045])
    const mesh = new THREE.Mesh(merge([path(points, 0xffffff, true)]).glow!, flatMaterial(SPELL_COLORS.storm, 1))
    ;(mesh.material as THREE.MeshBasicMaterial).color.multiplyScalar(1.15)
    mesh.userData.ownMaterial = true
    mesh.position.set(x, 0, z)
    this.slashes.push({ mesh, life: 0.2 })
    this.root.add(mesh)
  }

  private show(e: BattleEvent) {
    const { stage, audio } = this
    switch (e.t) {
      case 'hit': {
        if (e.hero) {
          stage.shake(0.22)
          audio.play('hurt')
          stage.text(e.x, 1.9, e.y, `-${Math.max(1, Math.round(e.amount))}`, 'hurt')
          return
        }
        const mine = e.side === FOE
        stage.spark(e.x, e.structure ? 1.1 : 0.9, e.y, e.structure ? 0xb8a890 : mine ? 0xffe0b0 : 0xff7a6a, e.crit ? 8 : 3, { size: 0.11, life: 0.35 })
        if (e.amount >= 1 && mine) stage.text(e.x, 1.9, e.y, String(Math.round(e.amount)), e.crit ? 'crit' : 'hit')
        if (mine) audio.play(e.crit ? 'crit' : 'hit')
        return
      }
      case 'heal':
        stage.text(e.x, 2, e.y, `+${Math.round(e.amount)}`, 'heal')
        return stage.spark(e.x, 0.8, e.y, 0x7af0a0, 4, { up: 2, gravity: -1, speed: 1 })
      case 'swing': {
        audio.play(e.heavy ? 'heavy' : 'swing')
        const arc = Math.min(e.arc, Math.PI * 2)
        const mesh = new THREE.Mesh(new THREE.RingGeometry(e.range * 0.84, e.range * 1.02, 26, 1, -arc / 2, arc), flatMaterial(e.heavy ? 0xffb050 : 0xffe6b8, 0.75))
        ;(mesh.material as THREE.MeshBasicMaterial).color.multiplyScalar(3)
        mesh.userData.ownMaterial = true
        mesh.rotation.set(-Math.PI / 2, 0, -e.angle)
        mesh.position.set(e.x, 0.75, e.y)
        this.slashes.push({ mesh, life: 0.16 })
        this.root.add(mesh)
        return
      }
      case 'shoot':
        if (e.kind === 'frost') {
          this.wave(e.x, e.y, e.range / 2.4, 0x9ae0ff)
          return audio.play('frost')
        }
        return audio.play(e.kind === 'ball' ? 'cannon' : 'shoot')
      case 'boom':
        stage.spark(e.x, 0.5, e.y, 0xff9a3a, 14, { speed: 5, up: 5, size: 0.24 })
        stage.spark(e.x, 0.4, e.y, 0x5a524e, 8, { speed: 3, up: 3, size: 0.32, life: 0.8 })
        this.wave(e.x, e.y, e.r, 0xffb45a)
        stage.shake(0.24)
        return audio.play('boom')
      case 'die':
        stage.spark(e.x, 0.8, e.y, e.elite ? 0xffb040 : 0x9a90a0, e.elite ? 20 : 11, { speed: 3.4, up: 4, size: 0.2, life: 0.7 })
        return audio.play('die')
      case 'break':
        stage.spark(e.x, 0.8, e.y, 0x9a8a78, 8 + e.size * 6, { speed: 4 + e.size, up: 6, size: 0.32, life: 0.9 })
        stage.shake(e.size > 1 ? 0.35 : 0.1)
        return audio.play('break')
      case 'roll':
        this.rollAt = stage.time
        stage.spark(e.x, 0.1, e.y, 0xa89a88, 6, { speed: 2, up: 1, size: 0.18 })
        return audio.play('roll')
      case 'dodge':
        if (stage.time - this.rollAt < 1) {
          this.rollAt = -9
          stage.text(e.x, 2, e.y, 'Dodged', 'info')
        }
        return
      case 'pickup':
        if (e.kind === 'item') stage.text(e.x, 1.8, e.y, `${RARITIES[e.item!.rarity].name} find`, e.item!.rarity)
        else if (e.kind !== 'heart') stage.text(e.x, 1.6, e.y, isOre(e.kind) ? `+${e.amount} ${gearTier(ORES.indexOf(e.kind) + 1).name}` : `+${e.amount}`, isOre(e.kind) ? 'info' : e.kind)
        return audio.play(e.kind === 'item' ? 'item' : 'pickup')
      case 'chest':
        stage.spark(e.x, 0.8, e.y, 0xffd870, 20, { speed: 2.6, up: 6 })
        return audio.play('chest')
      case 'relic':
        this.wave(e.x, e.y, e.r, e.power === 'nova' ? 0xff8a30 : e.power === 'frost' ? 0x9ae0ff : e.power === 'banner' ? 0x7af0a0 : e.power === 'flare' ? 0xffd070 : 0xff9ac0)
        if (e.r > 1) audio.play('relic')
        if (e.power === 'flare') stage.spark(e.x, 0.8, e.y, 0xffd070, 30, { speed: 7, up: 2, size: 0.16, life: 0.5 })
        return
      case 'spell':
        if (e.spell === 'storm') this.bolt(e.x, e.y)
        stage.spark(e.x, 0.5, e.y, SPELL_COLORS[e.spell], e.spell === 'rime' ? 26 : 9, { speed: e.r * 1.8, up: 3, size: 0.17, life: 0.6 })
        this.wave(e.x, e.y, e.r, SPELL_COLORS[e.spell])
        if (e.spell === 'storm') stage.shake(0.12)
        return audio.play(e.spell === 'rime' ? 'frost' : 'thunder')
      case 'draught':
        stage.text(e.x, 2.1, e.y, DRAUGHTS[e.draught].name, 'info')
        this.wave(e.x, e.y, 1.6, BREWS[e.draught])
        return audio.play('potion')
      case 'stone':
        this.wave(e.x, e.y, 1.4, HUE_COLORS[e.hue])
        // The name too, for whoever cannot tell the colours apart.
        stage.text(e.x, 2.1, e.y, e.hue[0]!.toUpperCase() + e.hue.slice(1), 'info')
        stage.spark(e.x, 1.1, e.y, HUE_COLORS[e.hue], 10, { speed: 1.6, up: 3, size: 0.13 })
        return audio.play('lock')
      case 'wrong':
        stage.text(e.x, 2, e.y, 'They all go dark', 'hurt')
        return audio.play('deny')
      case 'solved':
        stage.text(e.x, 2.2, e.y, 'The way on is open', 'info')
        stage.shake(0.25)
        audio.play('done')
        return audio.play('gate')
      case 'swap':
        if (e.text) stage.text(e.x, 2.1, e.y, e.text, 'info')
        return audio.play('click')
      case 'lock':
        return audio.play('lock')
      case 'refuse':
        stage.text(e.x, 2.1, e.y, e.text, 'info')
        return audio.play('deny')
      case 'potion':
        return audio.play('potion')
      case 'rally':
        this.wave(e.x, e.y, 3, 0xffd070)
        return audio.play('rally')
      case 'deploy':
        stage.spark(e.x, 0.1, e.y, 0xc8b890, 6, { speed: 2, up: 2 })
        return audio.play('deploy')
      case 'gate':
        stage.shake(0.4)
        return audio.play('gate')
      case 'bosswake':
        stage.shake(0.5)
        return audio.play('horn')
      case 'portal':
        return audio.play('portal')
      case 'down':
        stage.shake(0.5)
        return audio.play('down')
      case 'rise':
        this.wave(e.x, e.y, 3, 0xffe0a0)
        return audio.play('portal')
    }
  }

  dispose() {
    this.units.dispose()
    release(this.root)
    this.stage.clearEffects()
    this.stage.heroLight(0, 0, false)
  }
}
