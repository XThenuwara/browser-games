import { BUILDINGS, buildingHp, weaponDamage } from './buildings'
import { ITEM_BASES, type HeroLoadout } from './items'
import { findPath, rectDistance, type Rect } from './path'
import { strikeStone, type Hue, type Puzzle } from './puzzle'
import type { Rng } from './rng'
import { addOres, isOre } from './tiers'
import type { BuildingKind, Item, OreKind, Ores, PerkId, ResourceKind, TroopKind, UnitKind } from './types'
import { BOSSES, isBoss, TROOPS, unitDef, type UnitDef } from './units'

/** Fixed step of the simulation, in seconds. */
export const STEP = 1 / 60
export type Side = 0 | 1
export const PLAYER: Side = 0
export const FOE: Side = 1

export const FREE = 0
export const SOLID = 1
/** Lava: burns the hero, everybody else keeps out of it. */
export const HAZARD = 2
/** Shallow water: whoever wades through it is slower. */
export const WATER = 3
const WADING = 0.65
export const wading = (world: World, u: Unit) => !u.def.flying && world.solid[Math.floor(u.y) * world.w + Math.floor(u.x)] === WATER

export type Role = 'hero' | 'raider' | 'guard' | 'follower'
type Target = { type: 'unit' | 'structure'; id: number }

export interface Unit {
  id: number
  kind: UnitKind
  def: UnitDef
  side: Side
  role: Role
  x: number
  y: number
  px: number
  py: number
  facing: number
  hp: number
  maxHp: number
  damage: number
  level: number
  elite: boolean
  radius: number
  asleep: boolean
  room: number
  homeX: number
  homeY: number
  target: Target | null
  path: number[] | null
  pathGoal: string
  pathWait: number
  think: number
  cooldown: number
  /** Time left before a started attack lands; -1 when not attacking. */
  windup: number
  slow: number
  stun: number
  burn: number
  burnDps: number
  kvx: number
  kvy: number
  moving: boolean
  /** Times of the last attack and the last hit taken, for animation. */
  attackAt: number
  hitAt: number
  boss: BossState | null
}

interface BossState {
  next: number
  state: 'idle' | 'cast' | 'charge'
  t: number
  move: (typeof BOSSES)['mossback']['moves'][number]
  dx: number
  dy: number
  hit: boolean
}

export interface Structure extends Rect {
  id: number
  kind: BuildingKind
  level: number
  side: Side
  hp: number
  maxHp: number
  cooldown: number
  aim: number
  hitAt: number
  loot: Record<ResourceKind, number>
}

export interface Shot {
  id: number
  kind: 'arrow' | 'bolt' | 'ball' | 'shard' | 'fire' | 'stone' | 'axe' | 'spark'
  x: number
  y: number
  z: number
  vx: number
  vy: number
  speed: number
  life: number
  damage: number
  side: Side
  target: Target | null
  pierce: number
  hit: number[]
  splash: number
  /** Seconds of slow for whoever is hit. */
  snare: number
  /** Radians a second it turns after the nearest foe. */
  seek: number
  perks: PerkId[]
  fromHero: boolean
  /** Who shot it, also when that one has fallen since. Null for towers. */
  by: Unit | null
}

export interface Zone {
  id: number
  shape: 'circle' | 'line'
  x: number
  y: number
  r: number
  angle: number
  length: number
  delay: number
  total: number
  damage: number
  side: Side
  slow: number
  /** Drawn as a falling shell instead of a boss marker. */
  shell: boolean
}

export interface Drop {
  id: number
  kind: ResourceKind | OreKind | 'item' | 'heart'
  amount: number
  item: Item | null
  x: number
  y: number
  age: number
}

export interface Chest { x: number; y: number; open: boolean; level: number; rich: boolean }

export type BattleEvent =
  | { t: 'hit'; x: number; y: number; amount: number; crit: boolean; side: Side; structure: boolean; hero: boolean }
  | { t: 'heal'; x: number; y: number; amount: number }
  | { t: 'swing'; x: number; y: number; angle: number; range: number; arc: number; heavy: boolean }
  | { t: 'shoot'; x: number; y: number; kind: Shot['kind'] | 'frost'; range: number }
  | { t: 'boom'; x: number; y: number; r: number }
  | { t: 'die'; x: number; y: number; kind: UnitKind; elite: boolean }
  | { t: 'break'; x: number; y: number; size: number; kind: BuildingKind }
  | { t: 'roll' | 'dodge' | 'down' | 'rise' | 'potion' | 'rally' | 'deploy' | 'gate' | 'portal' | 'bosswake'; x: number; y: number }
  | { t: 'pickup'; x: number; y: number; kind: Drop['kind']; amount: number; item: Item | null }
  | { t: 'chest'; x: number; y: number }
  | { t: 'relic'; x: number; y: number; power: string; r: number }
  | { t: 'spell'; x: number; y: number; spell: Spell; r: number }
  | { t: 'draught'; x: number; y: number; draught: Draught }
  | { t: 'swap' | 'lock' | 'wrong' | 'solved'; x: number; y: number; /** What is in the hand now. */ text?: string }
  | { t: 'refuse'; x: number; y: number; /** Why nothing happened. */ text: string }
  | { t: 'stone'; x: number; y: number; hue: Hue }

/** How much of a blow reaches the hero before armour. Troops take all of it. */
export const HERO_TAKES = 0.6

export type Draught = 'fury' | 'ward' | 'haste' | 'gleam'
/** Brews beside the healing potion: they work for a while, each with its own wait. */
export const DRAUGHTS: Record<Draught, { name: string; text: string; time: number; wait: number }> = {
  fury: { name: 'Fury Draught', text: 'Your hits are 40% harder for 8 seconds.', time: 8, wait: 40 },
  ward: { name: 'Ward Draught', text: 'You take half the damage for 8 seconds.', time: 8, wait: 40 },
  haste: { name: 'Haste Draught', text: 'You walk and strike a third faster for 8 seconds.', time: 8, wait: 40 },
  gleam: { name: 'Gleam Draught', text: 'Light for spells comes back three times as fast for 8 seconds.', time: 8, wait: 40 },
}
export type Spell = 'lance' | 'rime' | 'storm'
/** Magic is paid from the light of the lantern, which comes back by itself and with every hit of the blade. */
export const SPELLS: Record<Spell, { name: string; text: string; light: number; damage: number }> = {
  lance: { name: 'Ember Lance', text: 'A bolt of fire that bursts among foes.', light: 20, damage: 42 },
  rime: { name: 'Rime Burst', text: 'Freezes foes where you aim, or around you if nobody is there.', light: 30, damage: 20 },
  storm: { name: 'Storm Call', text: 'Lightning strikes up to five foes near your aim, or near you if nobody is there.', light: 40, damage: 34 },
}
export const LIGHT = 100
const LIGHT_BACK = 5
const LIGHT_PER_HIT = 3
const CAST_PAUSE = 0.45

/** What the player asks for once, by a key or a button. */
export const TAPS = ['roll', 'potion', 'special', 'rally', 'fury', 'ward', 'haste', 'gleam', 'lance', 'rime', 'storm', 'blade', 'bow', 'lock', 'blade1', 'blade2', 'blade3', 'blade4', 'blade5'] as const
export type Tap = (typeof TAPS)[number]
/** Takes the first, second and so on blade straight into the hand; `blade` and `bow` take the next one. */
export const BLADE_TAPS = ['blade1', 'blade2', 'blade3', 'blade4', 'blade5'] as const satisfies readonly Tap[]

export interface HeroInput extends Record<Tap, boolean> {
  mx: number
  my: number
  aimX: number
  aimY: number
  melee: boolean
  ranged: boolean
  /** Fight alone while neither weapon is asked for. */
  auto: boolean
  /** Nothing points at the ground, so the lock goes by distance to the hero. */
  free: boolean
}
/** What waits for the end of a roll. Weapons and the lock answer at once. */
const PATIENT = TAPS.filter((t) => !['roll', 'blade', 'bow', 'lock', ...BLADE_TAPS].includes(t))
export const idleInput = (): HeroInput => ({
  mx: 0, my: 0, aimX: 0, aimY: 0, melee: false, ranged: false, auto: false, free: false, ...(Object.fromEntries(TAPS.map((t) => [t, false])) as Record<Tap, boolean>),
})

export interface HeroControl {
  loadout: HeroLoadout
  rollTime: number
  rollCooldown: number
  /** Seconds for which a roll pressed too early is still wanted. */
  rollWish: number
  rollX: number
  rollY: number
  combo: number
  comboTimer: number
  swing: number
  swingCooldown: number
  swingAngle: number
  bowCooldown: number
  arrows: number
  arrowTimer: number
  potion: number
  /** Until the special ability is ready again. */
  special: number
  rallyCooldown: number
  downTimer: number
  lives: number
  /** Seconds each brew still works, and until it can be drunk again. */
  draughts: Record<Draught, { left: number; wait: number }>
  light: number
  castWait: number
  /** Pressed during a roll or right after another spell, and done as soon as it can be. */
  late: Set<Tap>
  /** Brews drunk and spells cast, for the advice after a defeat. */
  brews: number
  casts: number
  /** When the hero was last told that foes keep them from a lantern. */
  toldAt: number
  lock: Target | null
  /** What the last attack was, for the animation. */
  act: 'blade' | 'bow' | 'spell'
}
export const QUIVER = 12
export const ROLL_TIME = 0.32
const ROLL_PATIENCE = 0.18
export const RALLY_COOLDOWN = 12
const RALLY_TIME = 8
/** Companions and garrison fight whatever is this close to the rally point. */
const RALLY_REACH = 5

export interface Room extends Rect { kind: 'start' | 'fight' | 'maze' | 'treasure' | 'boss'; seen: boolean }

export interface DungeonState {
  rooms: Room[]
  level: number
  gate: number[]
  gateClosed: boolean
  bossId: number
  portal: { x: number; y: number; age: number } | null
  chests: Chest[]
  puzzles: Puzzle[]
  /** Tiles of the mazes the hero has seen, for the map. */
  known: Uint8Array
  /** Tile the hero stood on when `known` was last brought up to date. */
  at: number
}

export interface Spawn { at: number; kind: UnitKind; level: number; x: number; y: number }

export interface World {
  mode: 'dungeon' | 'raid' | 'defence'
  w: number
  h: number
  solid: Uint8Array
  occ: Int32Array
  units: Unit[]
  structures: Structure[]
  shots: Shot[]
  zones: Zone[]
  drops: Drop[]
  events: BattleEvent[]
  time: number
  timeLimit: number
  started: boolean
  hero: Unit | null
  control: HeroControl | null
  rng: Rng
  outcome: null | 'won' | 'lost' | 'done'
  nextId: number
  rally: { x: number; y: number; t: number } | null
  reserve: Partial<Record<TroopKind, number>>
  troopLevels: Partial<Record<TroopKind, number>>
  spawns: Spawn[]
  loot: { stone: number; ember: number; items: Item[]; ores: Ores; xp: number; sigils: number }
  kills: number
  /** Troops of the player that fell. */
  fallen: Partial<Record<TroopKind, number>>
  dungeon: DungeonState | null
  /** Filled by the dungeon rules: what a dead mob or a chest leaves behind. */
  onDeath: ((world: World, unit: Unit) => void) | null
  onChest: ((world: World, chest: Chest) => void) | null
}

export function createWorld(mode: World['mode'], w: number, h: number, rng: Rng): World {
  return {
    mode, w, h, rng,
    solid: new Uint8Array(w * h),
    occ: new Int32Array(w * h).fill(-1),
    units: [], structures: [], shots: [], zones: [], drops: [], events: [],
    time: 0, timeLimit: Infinity, started: mode !== 'raid',
    hero: null, control: null, outcome: null, nextId: 1, rally: null,
    reserve: {}, troopLevels: {}, spawns: [],
    loot: { stone: 0, ember: 0, items: [], ores: {}, xp: 0, sigils: 0 },
    kills: 0, fallen: {}, dungeon: null, onDeath: null, onChest: null,
  }
}

export function addUnit(
  world: World, kind: UnitKind, side: Side, role: Role, x: number, y: number,
  o: { hp?: number; damage?: number; level?: number; elite?: boolean; asleep?: boolean; room?: number } = {},
): Unit {
  const def = unitDef(kind)
  const elite = o.elite ?? false
  const hp = Math.round(def.hp * (o.hp ?? 1) * (elite ? 2.4 : 1))
  const unit: Unit = {
    id: world.nextId++, kind, def, side, role, x, y, px: x, py: y, facing: side === PLAYER ? 0 : Math.PI,
    hp, maxHp: hp, damage: def.damage * (o.damage ?? 1) * (elite ? 1.3 : 1), level: o.level ?? 1, elite,
    radius: Math.min(def.radius * (elite ? 1.2 : 1), 0.95),
    asleep: o.asleep ?? false, room: o.room ?? -1, homeX: x, homeY: y,
    target: null, path: null, pathGoal: '', pathWait: 0, think: world.rng.range(0, 0.25), cooldown: world.rng.range(0, 0.4),
    windup: -1, slow: 0, stun: 0, burn: 0, burnDps: 0, kvx: 0, kvy: 0, moving: false, attackAt: -9, hitAt: -9,
    boss: isBoss(kind) ? { next: 0, state: 'idle', t: 2, move: 'slam', dx: 0, dy: 0, hit: false } : null,
  }
  world.units.push(unit)
  return unit
}

export function addHero(world: World, loadout: HeroLoadout, x: number, y: number, lives: number): Unit {
  const hero = addUnit(world, 'hero', PLAYER, 'hero', x, y, { level: loadout.level })
  hero.hp = hero.maxHp = loadout.maxHp
  world.hero = hero
  world.control = {
    loadout, rollTime: 0, rollCooldown: 0, rollWish: 0, rollX: 1, rollY: 0, combo: 0, comboTimer: 0, swing: -1, swingCooldown: 0,
    swingAngle: 0, bowCooldown: 0, arrows: QUIVER, arrowTimer: 0, potion: 0, special: 0, rallyCooldown: 0, downTimer: 0, lives,
    draughts: { fury: { left: 0, wait: 0 }, ward: { left: 0, wait: 0 }, haste: { left: 0, wait: 0 }, gleam: { left: 0, wait: 0 } }, light: LIGHT, castWait: 0, late: new Set(), brews: 0, casts: 0, toldAt: -99, lock: null, act: 'blade',
  }
  return hero
}

export function addStructure(
  world: World, kind: BuildingKind, level: number, side: Side, x: number, y: number, loot = { stone: 0, ember: 0 },
): Structure {
  const size = BUILDINGS[kind].size
  const hp = buildingHp(kind, level)
  const s: Structure = {
    id: world.nextId++, kind, level, side, x, y, w: size, h: size, hp, maxHp: hp,
    cooldown: world.rng.range(0, 0.5), aim: 0, hitAt: -9, loot,
  }
  world.structures.push(s)
  for (let j = y; j < y + size; j++) for (let i = x; i < x + size; i++) world.occ[j * world.w + i] = world.structures.length - 1
  return s
}

const structureById = (w: World, id: number) => w.structures.find((s) => s.id === id)
const unitById = (w: World, id: number) => w.units.find((u) => u.id === id)
const alive = (u: Unit | undefined): u is Unit => !!u && u.hp > 0

// ---------------------------------------------------------------- scoring

export function destruction(world: World): number {
  const counted = world.structures.filter((s) => s.kind !== 'wall')
  if (!counted.length) return 0
  return counted.filter((s) => s.hp <= 0).length / counted.length
}
/** One star for half the base, one for the hall, one for everything. */
export function stars(share: number, hallDown: boolean): number {
  return (share >= 0.5 ? 1 : 0) + (hallDown ? 1 : 0) + (share >= 1 ? 1 : 0)
}
export const hallDown = (world: World) => world.structures.some((s) => s.kind === 'hall' && s.hp <= 0)
export const worldStars = (world: World) => stars(destruction(world), hallDown(world))

// --------------------------------------------------------------- targeting

/** Which building a raider goes for: its favourite kind first, then the nearest that counts. */
export function pickStructure(world: World, unit: Unit): Structure | null {
  let best: Structure | null = null
  let bestScore = Infinity
  const rallied = unit.side === PLAYER ? world.rally : null
  for (const s of world.structures) {
    if (s.hp <= 0 || s.side === unit.side) continue
    const category = BUILDINGS[s.kind].category
    const favourite = unit.def.prefers !== 'any' && category === unit.def.prefers
    if (category === 'wall' && !favourite) continue
    const d = rallied ? rectDistance(rallied.x, rallied.y, s) : rectDistance(unit.x, unit.y, s)
    // A favourite anywhere beats everything else, unless the hero calls a rally.
    const score = d + (favourite || rallied ? 0 : 1000)
    if (score < bestScore) {
      best = s
      bestScore = score
    }
  }
  return best
}

/** Which raider a defence shoots at. */
export function pickTarget(world: World, s: Structure): Unit | null {
  const weapon = BUILDINGS[s.kind].weapon
  if (!weapon) return null
  const cx = s.x + s.w / 2
  const cy = s.y + s.h / 2
  const inRange = world.units.filter((u) => {
    if (u.side === s.side || u.hp <= 0 || (u.def.flying && !weapon.air)) return false
    const d = Math.hypot(u.x - cx, u.y - cy)
    return d <= weapon.range && d >= (weapon.minRange ?? 0)
  })
  if (!inRange.length) return null
  const near = (u: Unit) => Math.hypot(u.x - cx, u.y - cy)
  const crowd = (u: Unit) => inRange.filter((o) => Math.hypot(o.x - u.x, o.y - u.y) <= (weapon.splash ?? 1)).length
  return inRange.reduce((a, b) => {
    if (weapon.prefers === 'strongest' && a.hp !== b.hp) return b.hp > a.hp ? b : a
    if (weapon.prefers === 'cluster') {
      const ca = crowd(a)
      const cb = crowd(b)
      if (ca !== cb) return cb > ca ? b : a
    }
    return near(b) < near(a) ? b : a
  })
}

const canHit = (a: Unit, b: Unit) => !b.def.flying || a.def.attack === 'ranged' || a.def.attack === 'heal' || !!a.def.flying

function nearestEnemy(world: World, u: Unit, reach: number, sight = false, from: { x: number; y: number } = u): Unit | null {
  let best: Unit | null = null
  let bestD = reach
  for (const o of world.units) {
    if (o.side === u.side || o.hp <= 0 || o.asleep || !canHit(u, o)) continue
    const d = Math.hypot(o.x - from.x, o.y - from.y)
    if (d < bestD && (!sight || seesThrough(world, u.x, u.y, o.x, o.y))) {
      best = o
      bestD = d
    }
  }
  return best
}

// ---------------------------------------------------------------- movement

function tileClosed(world: World, u: Unit, tile: number): boolean {
  const ground = world.solid[tile]!
  if (ground === SOLID || (ground === HAZARD && u.role !== 'hero')) return true
  const s = world.structures[world.occ[tile]!]
  return !!s && s.hp > 0 && (s.side !== u.side || s.kind !== 'wall')
}

function fits(world: World, u: Unit, x: number, y: number): boolean {
  const r = Math.min(u.radius, 0.45)
  if (x - r < 0 || y - r < 0 || x + r >= world.w || y + r >= world.h) return false
  if (u.def.flying) return true
  for (const cy of [y - r, y + r]) for (const cx of [x - r, x + r]) {
    if (tileClosed(world, u, Math.floor(cy) * world.w + Math.floor(cx))) return false
  }
  return true
}

/** How far a shoulder may overlap a corner and still be eased around it. */
const CORNER = 0.4

/** The sideways step that brings the hero past a corner they only just touch, or 0. */
function aroundCorner(world: World, u: Unit, dx: number, dy: number): number {
  const along = Math.abs(dx) + Math.abs(dy)
  for (let off = 0.05; off <= CORNER; off += 0.05) for (const side of [off, -off]) {
    const x = u.x + (dx ? 0 : side)
    const y = u.y + (dx ? side : 0)
    if (fits(world, u, x, y) && fits(world, u, x + dx, y + dy)) return Math.sign(side) * Math.min(along, off)
  }
  return 0
}

function shift(world: World, u: Unit, dx: number, dy: number) {
  if (wading(world, u)) {
    dx *= WADING
    dy *= WADING
  }
  // Walking straight at the edge of a doorway slips in instead of stopping dead.
  if (u.role === 'hero' && dx * dx + dy * dy > 0 && !fits(world, u, u.x + dx, u.y + dy) && fits(world, u, u.x, u.y)) {
    if (Math.abs(dy) < Math.abs(dx) * 0.2) dy = aroundCorner(world, u, dx, 0) || dy
    else if (Math.abs(dx) < Math.abs(dy) * 0.2) dx = aroundCorner(world, u, 0, dy) || dx
  }
  // Someone already caught inside something (a closing gate) may always walk out.
  const stuck = !fits(world, u, u.x, u.y)
  const inside = (v: number, max: number) => Math.min(max - 0.5, Math.max(0.5, v))
  if (dx && (stuck || fits(world, u, u.x + dx, u.y))) u.x = inside(u.x + dx, world.w)
  if (dy && (stuck || fits(world, u, u.x, u.y + dy))) u.y = inside(u.y + dy, world.h)
}

function seesThrough(world: World, x0: number, y0: number, x1: number, y1: number): boolean {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.4)
  for (let i = 1; i < n; i++) {
    const x = x0 + ((x1 - x0) * i) / n
    const y = y0 + ((y1 - y0) * i) / n
    if (world.solid[Math.floor(y) * world.w + Math.floor(x)] === SOLID) return false
  }
  return true
}

function clearWalk(world: World, u: Unit, x1: number, y1: number): boolean {
  const n = Math.ceil(Math.hypot(x1 - u.x, y1 - u.y) / 0.35)
  for (let i = 1; i <= n; i++) if (!fits(world, u, u.x + ((x1 - u.x) * i) / n, u.y + ((y1 - u.y) * i) / n)) return false
  return true
}

const speedOf = (u: Unit) => (u.stun > 0 ? 0 : u.def.speed * (u.slow > 0 ? 0.5 : 1))

function walkTo(world: World, u: Unit, x: number, y: number, dt: number): boolean {
  const dx = x - u.x
  const dy = y - u.y
  const d = Math.hypot(dx, dy)
  const stride = speedOf(u) * dt
  if (d <= Math.max(stride, 0.08)) return true
  u.facing = Math.atan2(dy, dx)
  u.moving = stride > 0
  const ox = u.x
  const oy = u.y
  shift(world, u, (dx / d) * stride, (dy / d) * stride)
  // Blocked: look for another way soon, but not on every step. A search that fails visits the whole map.
  if (stride > 0 && Math.hypot(u.x - ox, u.y - oy) < stride * 0.1) u.pathWait = Math.min(u.pathWait, 0.25)
  return false
}

/**
 * Walks towards a rectangle until within `reach`. Raiders may route through
 * hostile walls when that is shorter; the wall in the way is then returned so
 * that the caller attacks it.
 */
function approach(world: World, u: Unit, goal: Rect, reach: number, key: string, dt: number): Structure | null {
  const gx = Math.min(goal.x + goal.w, Math.max(goal.x, u.x))
  const gy = Math.min(goal.y + goal.h, Math.max(goal.y, u.y))
  if (u.def.flying) {
    walkTo(world, u, gx, gy, dt)
    return null
  }
  u.pathWait -= dt
  if (u.pathGoal !== key || u.pathWait <= 0) {
    u.pathGoal = key
    u.pathWait = (goal.w ? 3 : 0.7) - world.rng.range(0, 0.3)
    // The straight line is checked first, which avoids most searches.
    const d = Math.hypot(gx - u.x, gy - u.y) || 1
    const stop = Math.max(0, d - Math.max(0.1, reach * 0.8))
    if (clearWalk(world, u, u.x + ((gx - u.x) / d) * stop, u.y + ((gy - u.y) / d) * stop)) u.path = null
    else {
      u.path = findPath(world.w, world.h, Math.floor(u.x), Math.floor(u.y), goal, Math.max(0.75, reach), (tile) => {
        const ground = world.solid[tile]!
        if (ground === SOLID || (ground === HAZARD && u.role !== 'hero')) return -1
        const s = world.structures[world.occ[tile]!]
        if (!s || s.hp <= 0) return 0
        if (s.side === u.side) return s.kind === 'wall' ? 0 : -1
        // Breaking through a building is possible, but only as a last resort.
        return (s.kind === 'wall' ? 4 : 14) + 6 * (s.hp / s.maxHp)
      })
    }
  }
  if (!u.path) {
    walkTo(world, u, gx, gy, dt)
    return null
  }
  const next = u.path[0]
  if (next === undefined) {
    // Arrived on the last tile: close the remaining gap directly.
    walkTo(world, u, gx, gy, dt)
    return null
  }
  const s = world.structures[world.occ[next]!]
  if (s && s.hp > 0 && s.side !== u.side) return s
  if (walkTo(world, u, (next % world.w) + 0.5, Math.floor(next / world.w) + 0.5, dt)) u.path.shift()
  return null
}

// ----------------------------------------------------------------- damage

export function hurtUnit(world: World, u: Unit, amount: number, by: Unit | null = null, crit = false) {
  if (u.hp <= 0 || amount <= 0) return
  const control = u === world.hero ? world.control : null
  if (control) {
    if (control.rollTime > 0) {
      world.events.push({ t: 'dodge', x: u.x, y: u.y })
      return
    }
    amount *= 1 - control.loadout.guard
    if (control.loadout.thorns && by && by.def.attack === 'melee') hurtUnit(world, by, amount * 0.4)
    amount *= HERO_TAKES * (control.draughts.ward.left > 0 ? 0.5 : 1)
  }
  // A raid also begins with the guards, or they could be beaten before the clock runs.
  world.started = true
  u.hp -= amount
  u.hitAt = world.time
  if (u.asleep) wakeRoom(world, u)
  world.events.push({ t: 'hit', x: u.x, y: u.y, amount, crit, side: u.side, structure: false, hero: u === world.hero })
  if (u.hp <= 0) die(world, u)
}

/** Sets on fire, or keeps a fire going. Burns bite every half second, so a new one must not start that wait again. */
function ignite(u: Unit, seconds: number, dps: number) {
  u.burn = Math.max(u.burn, seconds - 0.5 + (u.burn % 0.5 || 0.5))
  u.burnDps = Math.max(u.burnDps, dps)
}

function die(world: World, u: Unit) {
  u.hp = 0
  if (u === world.hero && world.control) {
    const c = world.control
    c.rollTime = 0
    c.swing = -1
    world.events.push({ t: 'down', x: u.x, y: u.y })
    c.lives--
    // What burned the hero must not go on burning after standing up.
    u.burn = u.burnDps = u.slow = c.rollWish = 0
    c.lock = null
    for (const d of Object.values(c.draughts)) d.left = 0
    if (c.lives < 0) {
      // With the boss dead the run is won, whatever a last straggler does.
      if (world.dungeon && !alive(unitById(world, world.dungeon.bossId))) leaveCleared(world)
      else world.outcome = 'lost'
    } else c.downTimer = world.mode === 'dungeon' ? 2.5 : world.mode === 'raid' ? 18 : 10
    return
  }
  world.events.push({ t: 'die', x: u.x, y: u.y, kind: u.kind, elite: u.elite })
  if (u.side === FOE) world.kills++
  else if (u.kind in TROOPS) world.fallen[u.kind as TroopKind] = (world.fallen[u.kind as TroopKind] ?? 0) + 1
  world.onDeath?.(world, u)
}

function wakeRoom(world: World, u: Unit) {
  // In a maze each one waits behind its own corner.
  if (world.dungeon?.rooms[u.room]?.kind === 'maze') {
    u.asleep = false
    return
  }
  for (const o of world.units) if (o.room === u.room) o.asleep = false
  u.asleep = false
}

export function hurtStructure(world: World, s: Structure, amount: number, crit = false) {
  if (s.hp <= 0 || amount <= 0) return
  world.started = true
  s.hp -= amount
  s.hitAt = world.time
  const cx = s.x + s.w / 2
  const cy = s.y + s.h / 2
  world.events.push({ t: 'hit', x: cx, y: cy, amount, crit, side: s.side, structure: true, hero: false })
  if (s.hp > 0) return
  s.hp = 0
  world.loot.stone += s.loot.stone
  world.loot.ember += s.loot.ember
  world.events.push({ t: 'break', x: cx, y: cy, size: s.w, kind: s.kind })
  // Every route may have changed.
  for (const u of world.units) u.pathWait = 0
}

/** Damage of a unit against a building, with its bonus for walls and favourites. */
function structureDamage(u: Unit, s: Structure, base = u.damage): number {
  const category = BUILDINGS[s.kind].category
  if (category === 'wall') return base * (u.def.wallBonus ?? 1)
  return category === u.def.prefers ? base * (u.def.preferBonus ?? 1) : base
}

function explode(world: World, x: number, y: number, r: number, damage: number, side: Side, by: Unit | null, slow = 0) {
  world.events.push({ t: 'boom', x, y, r })
  for (const o of world.units) {
    if (o.side === side || o.hp <= 0 || Math.hypot(o.x - x, o.y - y) > r + o.radius) continue
    if (o.def.flying && by && !by.def.flying) continue
    if (slow) o.slow = Math.max(o.slow, slow)
    hurtUnit(world, o, damage, null)
  }
  if (by) for (const s of world.structures) {
    if (s.side !== side && s.hp > 0 && rectDistance(x, y, s) <= r) hurtStructure(world, s, structureDamage(by, s, damage))
  }
}

export function heal(world: World, u: Unit, amount: number) {
  const real = Math.min(amount, u.maxHp - u.hp)
  if (u.hp <= 0 || real <= 0) return
  u.hp += real
  if (real >= 1) world.events.push({ t: 'heal', x: u.x, y: u.y, amount: real })
}

function addShot(world: World, s: Partial<Shot> & Pick<Shot, 'kind' | 'x' | 'y' | 'damage' | 'side' | 'speed'>, angle: number) {
  world.shots.push({
    id: world.nextId++, z: 0.8, vx: Math.cos(angle) * s.speed, vy: Math.sin(angle) * s.speed, life: 1.4, target: null,
    pierce: 0, hit: [], splash: 0, snare: 0, seek: 0, perks: [], fromHero: false, by: null, ...s,
  })
  world.events.push({ t: 'shoot', x: s.x, y: s.y, kind: s.kind, range: 0 })
}

function addZone(world: World, z: Partial<Zone> & Pick<Zone, 'x' | 'y' | 'delay' | 'damage' | 'side'>) {
  world.zones.push({
    id: world.nextId++, shape: 'circle', r: 1.5, angle: 0, length: 0, total: z.delay, slow: 0, shell: false, ...z,
  })
}

// ------------------------------------------------------------------- hero

function heroHit(world: World, target: Unit | Structure, damage: number, perks: PerkId[], melee: boolean) {
  const hero = world.hero!
  const { loadout } = world.control!
  const crit = perks.includes('crit') && world.rng.chance(0.15)
  const amount = damage * (crit ? 2 : 1) * (world.control!.draughts.fury.left > 0 ? 1.4 : 1)
  if (!('def' in target)) {
    const siege = Math.max(loadout.siege, melee && perks.includes('siege') ? 1.6 : 1)
    hurtStructure(world, target, amount * 0.9 * siege * (melee ? loadout.blade.breaks : 1), crit)
    return
  }
  hurtUnit(world, target, amount, hero, crit)
  if (melee && perks.includes('leech')) heal(world, hero, amount * 0.06)
  if (perks.includes('burning')) {
    ignite(target, 3, damage * 0.22)
  }
  if (perks.includes('chill')) target.slow = Math.max(target.slow, 2)
  if (perks.includes('chain') && world.rng.chance(0.25)) {
    world.units
      .filter((o) => o !== target && o.side === FOE && o.hp > 0 && Math.hypot(o.x - target.x, o.y - target.y) < 3.5)
      .slice(0, 2)
      .forEach((o) => hurtUnit(world, o, amount * 0.6, hero))
  }
}

const angleGap = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

function stepHero(world: World, input: HeroInput, dt: number) {
  const hero = world.hero!
  const c = world.control!
  const L = c.loadout
  const pace = c.draughts.haste.left > 0 ? 4 / 3 : 1
  c.rollCooldown -= dt
  c.swingCooldown -= dt * pace
  c.bowCooldown -= dt * pace
  c.castWait -= dt
  c.light = Math.min(LIGHT, c.light + LIGHT_BACK * (c.draughts.gleam.left > 0 ? 3 : 1) * dt)
  for (const d of Object.values(c.draughts)) {
    d.left -= dt
    d.wait -= dt
  }
  c.potion -= dt
  c.special -= dt
  c.rallyCooldown -= dt
  c.comboTimer -= dt
  if (c.arrows < QUIVER) {
    c.arrowTimer += dt
    if (c.arrowTimer >= 1.1) {
      c.arrowTimer = 0
      c.arrows++
    }
  }
  if (hero.hp <= 0) {
    c.downTimer -= dt
    if (c.downTimer <= 0 && !world.outcome) {
      hero.hp = hero.maxHp * (world.mode === 'dungeon' ? 0.7 : 1)
      if (world.mode !== 'dungeon') {
        hero.x = hero.px = hero.homeX
        hero.y = hero.py = hero.homeY
      }
      // Room to breathe after standing up again.
      for (const o of world.units) {
        const d = Math.hypot(o.x - hero.x, o.y - hero.y)
        if (o.side === FOE && o.hp > 0 && d < 3.5) {
          o.stun = Math.max(o.stun, 1.2)
          o.kvx += ((o.x - hero.x) / (d || 1)) * 6
          o.kvy += ((o.y - hero.y) / (d || 1)) * 6
        }
      }
      world.events.push({ t: 'rise', x: hero.x, y: hero.y })
    }
    return
  }

  if (input.lock) nextLock(world, hero, input)
  const marked = keepLock(world, hero)
  const alone = input.auto && !input.melee && !input.ranged ? autoTarget(world, hero, marked) : null
  const spot = marked ?? alone ?? { x: input.aimX, y: input.aimY }
  const melee = input.melee || !!alone?.near
  const ranged = input.ranged || (!!alone && !alone.near && alone.shoot)
  // Spells go to the locked foe; the auto attack may be busy with one that stands in the way.
  const blow = alone ?? spot
  const aim = Math.atan2(blow.y - hero.y, blow.x - hero.x)
  if (input.blade) swap(world, hero, 'blade')
  BLADE_TAPS.forEach((t, i) => input[t] && swap(world, hero, 'blade', i))
  if (input.bow) swap(world, hero, 'bow')
  const wish = Math.hypot(input.mx, input.my)
  c.rollWish = input.roll ? ROLL_PATIENCE : c.rollWish - dt
  if (c.rollWish > 0 && c.rollCooldown <= 0 && c.rollTime <= 0) {
    c.rollWish = 0
    c.rollTime = ROLL_TIME
    c.rollCooldown = L.rollCooldown
    c.rollX = wish > 0.1 ? input.mx / wish : Math.cos(aim)
    c.rollY = wish > 0.1 ? input.my / wish : Math.sin(aim)
    c.swing = -1
    world.events.push({ t: 'roll', x: hero.x, y: hero.y })
  }
  if (c.rollTime > 0) {
    c.rollTime -= dt
    hero.facing = Math.atan2(c.rollY, c.rollX)
    hero.moving = true
    shift(world, hero, c.rollX * 11.5 * dt, c.rollY * 11.5 * dt)
    for (const t of PATIENT) if (input[t]) c.late.add(t)
    return
  }
  const late = new Set(c.late)
  c.late.clear()
  const wants = (t: Tap) => input[t] || late.has(t)
  const refuse = (text: string) => world.events.push({ t: 'refuse', x: hero.x, y: hero.y, text })

  const attacking = c.swing >= 0 || c.bowCooldown > L.bow.interval - 0.2
  if (wish > 0.1) {
    const speed = L.speed * pace * (attacking ? (alone ? AUTO_PACE : 0.6) : 1) * (hero.slow > 0 ? 0.6 : 1) * Math.min(1, wish)
    shift(world, hero, (input.mx / wish) * speed * dt, (input.my / wish) * speed * dt)
    hero.facing = Math.atan2(input.my, input.mx)
    hero.moving = true
  }
  if (attacking || marked) hero.facing = c.swing >= 0 ? c.swingAngle : aim

  if (melee && c.swing < 0 && c.swingCooldown <= 0) {
    if (c.comboTimer <= 0) c.combo = 0
    c.swing = 0.08
    c.swingAngle = aim
    c.swingCooldown = L.blade.interval
    c.comboTimer = L.blade.interval + 0.5
    c.act = 'blade'
    hero.attackAt = world.time
    const heavy = c.combo === 2
    world.events.push({ t: 'swing', x: hero.x, y: hero.y, angle: aim, range: L.blade.range, arc: L.blade.arc, heavy })
  }
  if (c.swing >= 0) {
    c.swing -= dt
    if (c.swing < 0) {
      const heavy = c.combo === 2
      if (world.dungeon) strikeNear(world, world.dungeon, hero)
      const damage = L.blade.damage * (heavy ? L.blade.finisher : 1)
      for (const o of world.units) {
        if (o.side === PLAYER || o.hp <= 0) continue
        const d = Math.hypot(o.x - hero.x, o.y - hero.y)
        if (d > L.blade.range + o.radius) continue
        const to = Math.atan2(o.y - hero.y, o.x - hero.x)
        if (d > 0.7 && angleGap(to, c.swingAngle) > L.blade.arc / 2) continue
        heroHit(world, o, damage, L.blade.perks, true)
        c.light = Math.min(LIGHT, c.light + LIGHT_PER_HIT)
        if (!o.boss) {
          if (heavy && L.blade.stun) o.stun = Math.max(o.stun, L.blade.stun)
          const push = L.blade.knock * (heavy ? 2 : 1) * 10
          o.kvx += Math.cos(to) * push
          o.kvy += Math.sin(to) * push
        }
      }
      for (const s of world.structures) {
        if (s.side === PLAYER || s.hp <= 0 || rectDistance(hero.x, hero.y, s) > L.blade.range * 0.8) continue
        const to = Math.atan2(Math.min(s.y + s.h, Math.max(s.y, hero.y)) - hero.y, Math.min(s.x + s.w, Math.max(s.x, hero.x)) - hero.x)
        if (angleGap(to, c.swingAngle) <= L.blade.arc / 2) heroHit(world, s, damage, L.blade.perks, true)
      }
      c.combo = (c.combo + 1) % 3
    }
  }

  if (ranged && c.bowCooldown <= 0 && c.arrows > 0) {
    c.bowCooldown = L.bow.interval
    c.arrows--
    c.act = 'bow'
    hero.attackAt = world.time
    for (let i = 0; i < L.bow.count; i++) {
      const a = aim + (L.bow.count > 1 ? (i / (L.bow.count - 1) - 0.5) * L.bow.spread : 0)
      addShot(world, {
        kind: L.bow.shot, x: hero.x + Math.cos(a) * 0.4, y: hero.y + Math.sin(a) * 0.4, damage: L.bow.damage, side: PLAYER,
        speed: L.bow.speed, life: 0.85, pierce: L.bow.pierce, splash: L.bow.splash, snare: L.bow.snare, seek: L.bow.seek, perks: L.bow.perks, fromHero: true, by: hero,
      }, a)
    }
  }

  if (wants('potion') && c.potion <= 0 && hero.hp >= hero.maxHp) refuse('Full health')
  else if (wants('potion') && c.potion <= 0) {
    c.potion = L.potionCooldown
    heal(world, hero, hero.maxHp * L.potionHeal)
    world.events.push({ t: 'potion', x: hero.x, y: hero.y })
  }
  for (const kind of Object.keys(DRAUGHTS) as Draught[]) {
    const d = c.draughts[kind]
    if (!wants(kind) || d.wait > 0) continue
    d.left = DRAUGHTS[kind].time
    c.brews++
    d.wait = draughtWait(L, kind)
    world.events.push({ t: 'draught', x: hero.x, y: hero.y, draught: kind })
  }
  for (const spell of Object.keys(SPELLS) as Spell[]) if (wants(spell)) {
    if (c.castWait > 0) {
      c.late.add(spell)
      continue
    }
    if (c.light < SPELLS[spell].light) {
      refuse('Not enough light')
      continue
    }
    if (!cast(world, hero, spell, spot)) {
      refuse('Nobody there')
      continue
    }
    c.light -= SPELLS[spell].light
    c.castWait = CAST_PAUSE
    c.casts++
    c.act = 'spell'
    hero.attackAt = world.time
    hero.facing = aim
  }
  if (wants('special') && c.special <= 0) {
    c.special = L.special.cooldown
    castSpecial(world, hero, L.special)
  }
  if (wants('rally') && c.rallyCooldown <= 0 && world.units.some((u) => u.side === PLAYER && u !== hero && u.hp > 0)) {
    c.rallyCooldown = RALLY_COOLDOWN
    world.rally = { x: Math.min(world.w - 1, Math.max(1, input.aimX)), y: Math.min(world.h - 1, Math.max(1, input.aimY)), t: RALLY_TIME }
    for (const u of world.units) if (u.side === PLAYER) u.think = 0
    world.events.push({ t: 'rally', x: hero.x, y: hero.y })
  }

  if (world.solid[Math.floor(hero.y) * world.w + Math.floor(hero.x)] === HAZARD) {
    ignite(hero, 1, hero.maxHp * 0.16)
  }
}

/** Rested brews come sooner with the same runes and coat as the potion. */
export const draughtWait = (L: HeroLoadout, kind: Draught) => (DRAUGHTS[kind].wait * L.potionCooldown) / 22

/** The next weapon of the belt goes into the hand, or the blade at place `to`. */
function swap(world: World, hero: Unit, slot: 'blade' | 'bow', to?: number) {
  const c = world.control!
  const L = c.loadout
  if (slot === 'blade') {
    const next = L.blades[to ?? (L.blades.indexOf(L.blade) + 1) % L.blades.length]
    if (!next || next === L.blade) return
    c.loadout = { ...L, blade: next }
    c.swing = -1
    c.combo = 0
    // Changing weapons must not be a way around a slow swing.
    c.swingCooldown = Math.max(c.swingCooldown, 0.2)
  } else {
    if (L.bows.length < 2) return
    c.loadout = { ...L, bow: L.bows[(L.bows.indexOf(L.bow) + 1) % L.bows.length]! }
    c.bowCooldown = Math.max(c.bowCooldown, 0.2)
  }
  const now = c.loadout[slot].item
  world.events.push({ t: 'swap', x: hero.x, y: hero.y, text: now ? ITEM_BASES[now.base]!.name : 'Bare hands' })
}

/** How far a spell reaches from the hero. */
const CAST_REACH = 9
/** False when there is nothing for the spell to do; then it costs nothing. */
function cast(world: World, hero: Unit, spell: Spell, spot: { x: number; y: number }): boolean {
  const damage = SPELLS[spell].damage * world.control!.loadout.magic
  const d = Math.hypot(spot.x - hero.x, spot.y - hero.y) || 1
  const reach = Math.min(1, CAST_REACH / d)
  let x = hero.x + (spot.x - hero.x) * reach
  let y = hero.y + (spot.y - hero.y) * reach
  const foes = () => world.units.filter((u) => u.side === FOE && u.hp > 0 && (world.mode !== 'dungeon' || seesThrough(world, hero.x, hero.y, u.x, u.y)))
  if (spell === 'lance') {
    const a = Math.atan2(y - hero.y, x - hero.x)
    addShot(world, { kind: 'fire', x: hero.x + Math.cos(a) * 0.4, y: hero.y + Math.sin(a) * 0.4, damage, side: PLAYER, speed: 15, life: 0.8, splash: 1.7, fromHero: true, by: hero }, a)
    return true
  }
  if (spell === 'rime') {
    const r = 2.8
    const inside = (at: { x: number; y: number }) => foes().some((u) => Math.hypot(u.x - at.x, u.y - at.y) <= r + u.radius)
    // Aimed at nobody in the middle of a fight, it bursts around the hero.
    if (!inside({ x, y })) {
      if (!inside(hero)) return false
      x = hero.x
      y = hero.y
    }
    world.events.push({ t: 'spell', x, y, spell, r })
    for (const u of foes()) if (Math.hypot(u.x - x, u.y - y) <= r + u.radius) {
      u.stun = Math.max(u.stun, u.boss ? 0.4 : 1.2)
      u.slow = Math.max(u.slow, 4)
      heroHit(world, u, damage, [], false)
    }
    return true
  }
  // Lightning jumps from foe to foe, first to the one nearest to the aim.
  const left = foes()
  const target = () => world.structures.find((o) => o.side === FOE && o.hp > 0 && rectDistance(x, y, o) < 1)
  const anyBy = (at: { x: number; y: number }) => left.some((u) => Math.hypot(u.x - at.x, u.y - at.y) < 4.5)
  // Aimed at nobody, it starts from the hero.
  let from = anyBy({ x, y }) || target() ? { x, y } : { x: hero.x, y: hero.y }
  let struck = 0
  for (; struck < 5; struck++) {
    const near = left.filter((u) => Math.hypot(u.x - from.x, u.y - from.y) < 4.5).sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))[0]
    if (!near) break
    left.splice(left.indexOf(near), 1)
    world.events.push({ t: 'spell', x: near.x, y: near.y, spell, r: 1 })
    from = { x: near.x, y: near.y }
    heroHit(world, near, damage, [], false)
  }
  if (struck) return true
  const s = target()
  if (!s) return false
  world.events.push({ t: 'spell', x: s.x + s.w / 2, y: s.y + s.h / 2, spell, r: 1 })
  heroHit(world, s, damage * 2, [], false)
  return true
}

/** What the worn relic does, or the flare of the hero's own lantern. */
function castSpecial(world: World, hero: Unit, relic: HeroLoadout['special']) {
  const r = relic.power === 'nova' || relic.power === 'flare' ? 3.4 : relic.power === 'banner' ? 6 : 4
  world.events.push({ t: 'relic', x: hero.x, y: hero.y, power: relic.power, r })
  if (relic.power === 'storm') {
    for (let i = 0; i < 12; i++) {
      addShot(world, { kind: 'shard', x: hero.x, y: hero.y, damage: relic.amount, side: PLAYER, speed: 13, life: 0.8, pierce: 1, fromHero: true, by: hero }, (i / 12) * Math.PI * 2)
    }
    return
  }
  if (relic.power === 'banner') {
    for (const u of world.units) if (u.side === PLAYER && Math.hypot(u.x - hero.x, u.y - hero.y) <= r) heal(world, u, relic.amount)
    return
  }
  for (const u of world.units) {
    if (u.side === PLAYER || u.hp <= 0 || Math.hypot(u.x - hero.x, u.y - hero.y) > r + u.radius) continue
    if (relic.power === 'frost') {
      u.stun = Math.max(u.stun, u.boss ? 0.6 : 2.2)
      u.slow = Math.max(u.slow, 4)
    } else if (relic.power === 'flare') {
      // The light blinds for a moment and pushes them off.
      const d = Math.hypot(u.x - hero.x, u.y - hero.y) || 1
      u.stun = Math.max(u.stun, u.boss ? 0.2 : 0.8)
      if (!u.boss) {
        u.kvx += ((u.x - hero.x) / d) * 7
        u.kvy += ((u.y - hero.y) / d) * 7
      }
    } else {
      ignite(u, 3, relic.amount * 0.12)
    }
    hurtUnit(world, u, relic.amount, hero)
  }
  if (relic.power === 'nova') for (const s of world.structures) {
    if (s.side !== PLAYER && rectDistance(hero.x, hero.y, s) <= r) hurtStructure(world, s, relic.amount * 0.7)
  }
}

// ----------------------------------------------------------- other fighters

function strike(world: World, u: Unit) {
  const t = u.target
  if (!t) return
  const boost = u.side === PLAYER && world.control ? world.control.loadout.troopDamage : 1
  const damage = u.damage * boost
  const unit = t.type === 'unit' ? unitById(world, t.id) : undefined
  const s = t.type === 'structure' ? structureById(world, t.id) : undefined
  const tx = unit ? unit.x : s ? s.x + s.w / 2 : u.x
  const ty = unit ? unit.y : s ? s.y + s.h / 2 : u.y
  if (u.def.attack === 'burst') {
    explode(world, u.x, u.y, u.def.splash!, damage, u.side, u)
    if (u.hp > 0) die(world, u)
    return
  }
  if (u.def.attack === 'ranged' || u.def.attack === 'heal') {
    // Mob shots fly straight so the hero can step aside. Everything else homes in.
    const straight = u.role === 'guard' && u.side === FOE
    addShot(world, {
      kind: u.kind === 'emberwing' ? 'fire' : u.kind === 'slinger' ? 'stone' : u.kind === 'hexlight' ? 'shard' : 'bolt',
      x: u.x, y: u.y, z: u.def.flying ? 2.2 : 0.8, damage, side: u.side, speed: straight ? 8.5 : 11, life: straight ? 1.2 : 3,
      target: straight ? null : t, splash: u.def.splash ?? 0, by: u,
    }, Math.atan2(ty - u.y, tx - u.x))
    return
  }
  if (alive(unit) && Math.hypot(unit.x - u.x, unit.y - u.y) <= u.def.range + u.radius + unit.radius + 0.35) hurtUnit(world, unit, damage, u)
  else if (s && s.hp > 0) hurtStructure(world, s, structureDamage(u, s, damage))
}

function stepUnit(world: World, u: Unit, dt: number) {
  const hero = world.hero
  if (u.asleep) {
    if (!hero || hero.hp <= 0) return
    const room = world.dungeon?.rooms[u.room]
    const inRoom = room && room.kind !== 'maze' && hero.x > room.x && hero.y > room.y && hero.x < room.x + room.w && hero.y < room.y + room.h
    if (inRoom || (Math.hypot(hero.x - u.x, hero.y - u.y) < 6.5 && seesThrough(world, u.x, u.y, hero.x, hero.y))) {
      wakeRoom(world, u)
      if (u.boss) world.events.push({ t: 'bosswake', x: u.x, y: u.y })
    }
    return
  }
  u.cooldown -= dt * (u.slow > 0 ? 0.6 : 1)
  if (u.stun > 0) return
  if (u.boss && stepBoss(world, u, u.boss, dt)) return

  if (u.windup >= 0) {
    u.windup -= dt
    if (u.windup < 0) strike(world, u)
    return
  }

  u.think -= dt
  if (u.think <= 0) {
    u.think = 0.25
    decide(world, u)
  }

  if (u.side === PLAYER && u.role !== 'raider' && !u.target && world.rally) {
    if (Math.hypot(world.rally.x - u.x, world.rally.y - u.y) > 1.6) approach(world, u, { x: world.rally.x, y: world.rally.y, w: 0, h: 0 }, 1.4, 'rally', dt)
    return
  }
  if (u.role === 'follower' && !u.target) {
    const lead = hero && hero.hp > 0 ? hero : null
    if (!lead) return
    const d = Math.hypot(lead.x - u.x, lead.y - u.y)
    if (d > 13) {
      u.x = u.px = lead.x
      u.y = u.py = lead.y
      u.path = null
    } else if (d > 2.4) approach(world, u, { x: lead.x, y: lead.y, w: 0, h: 0 }, 2, 'hero', dt)
    return
  }

  const t = u.target
  if (!t) {
    if (u.role === 'guard' && Math.hypot(u.homeX - u.x, u.homeY - u.y) > 1) approach(world, u, { x: u.homeX, y: u.homeY, w: 0, h: 0 }, 0.6, 'home', dt)
    return
  }
  const unit = t.type === 'unit' ? unitById(world, t.id) : undefined
  const s = t.type === 'structure' ? structureById(world, t.id) : undefined
  if ((!alive(unit) && !s) || (s && s.hp <= 0)) {
    u.target = null
    u.think = 0
    return
  }
  const goal: Rect = unit ? { x: unit.x, y: unit.y, w: 0, h: 0 } : s!
  const reach = u.def.range + u.radius + (unit ? unit.radius : 0)
  const near = rectDistance(u.x, u.y, goal) <= reach
  const sight = !unit || world.mode !== 'dungeon' || u.def.attack === 'melee' || seesThrough(world, u.x, u.y, unit.x, unit.y)
  if (near && sight) return beginAttack(world, u, goal)
  const wall = approach(world, u, goal, sight ? reach : 1, `${t.type}${t.id}`, dt)
  if (wall && u.role !== 'follower') {
    if (rectDistance(u.x, u.y, wall) <= u.def.range + u.radius) {
      u.target = { type: 'structure', id: wall.id }
      // Stay on the wall until it falls instead of thinking again.
      u.think = 1.5
      beginAttack(world, u, wall)
    } else walkTo(world, u, wall.x + wall.w / 2, wall.y + wall.h / 2, dt)
  }
}

function beginAttack(world: World, u: Unit, goal: Rect) {
  u.facing = Math.atan2(goal.y + goal.h / 2 - u.y, goal.x + goal.w / 2 - u.x)
  if (u.cooldown > 0) return
  u.cooldown = u.def.interval
  // Foes of the hero show their attack a little earlier.
  u.windup = u.def.attack === 'burst' ? 0.45 : u.boss ? 0.45 : u.side === FOE ? 0.32 : 0.15
  u.attackAt = world.time
}

function decide(world: World, u: Unit) {
  if (u.def.attack === 'heal') {
    const hurt = world.units.find((o) => o !== u && o.side === u.side && !o.asleep && o.hp > 0 && o.hp < o.maxHp * 0.8 && Math.hypot(o.x - u.x, o.y - u.y) < 7)
    if (hurt && u.cooldown <= 0) {
      u.cooldown = u.def.interval
      u.attackAt = world.time
      heal(world, hurt, Math.max(u.damage * 2, hurt.maxHp * 0.08))
      world.events.push({ t: 'relic', x: hurt.x, y: hurt.y, power: 'banner', r: 0.8 })
    }
  }
  if (u.role === 'raider') {
    // Those without a favourite also turn on anyone who gets close.
    const foe = u.def.prefers === 'any' ? nearestEnemy(world, u, 3.2) : null
    if (foe) {
      u.target = { type: 'unit', id: foe.id }
      return
    }
    const s = pickStructure(world, u)
    u.target = s ? { type: 'structure', id: s.id } : null
    return
  }
  if (u.side === PLAYER && world.rally) {
    // Called to a spot: fight what stands there, and leave the rest alone on the way.
    const foe = nearestEnemy(world, u, RALLY_REACH, false, world.rally)
    u.target = foe ? { type: 'unit', id: foe.id } : null
    return
  }
  const sight = u.role === 'follower' ? 7.5 : u.boss ? 40 : world.mode === 'dungeon' ? 16 : 9
  const foe = nearestEnemy(world, u, sight, u.role === 'follower')
  u.target = foe ? { type: 'unit', id: foe.id } : null
}

function stepBoss(world: World, u: Unit, b: BossState, dt: number): boolean {
  const hero = world.hero
  if (!hero) return false
  const angry = u.hp < u.maxHp * 0.5
  b.t -= dt
  const to = Math.atan2(hero.y - u.y, hero.x - u.x)
  if (b.state === 'idle') {
    if (b.t > 0 || hero.hp <= 0 || u.windup >= 0) return false
    const moves = BOSSES[u.kind as keyof typeof BOSSES].moves
    b.move = moves[b.next++ % moves.length]!
    b.state = 'cast'
    b.hit = false
    u.attackAt = world.time
    u.facing = to
    const wait = angry ? 0.75 : 1
    b.t = b.move === 'charge' || b.move === 'slam' ? wait : 0.6
    const base = { side: u.side, damage: u.damage * 1.5 }
    if (b.move === 'slam') addZone(world, { ...base, x: u.x, y: u.y, r: 3.4, delay: wait })
    if (b.move === 'charge') {
      b.dx = Math.cos(to)
      b.dy = Math.sin(to)
      addZone(world, { ...base, damage: 0, shape: 'line', x: u.x, y: u.y, r: u.radius, angle: to, length: 8.5, delay: wait })
    }
    if (b.move === 'rain') {
      const n = angry ? 8 : 6
      for (let i = 0; i < n; i++) {
        addZone(world, {
          ...base, x: hero.x + (i ? world.rng.range(-4, 4) : 0), y: hero.y + (i ? world.rng.range(-4, 4) : 0),
          r: 1.4, delay: 1 + i * 0.12, shell: true, slow: u.kind === 'rimecaller' ? 1.5 : 0,
        })
      }
    }
    return true
  }
  if (b.state === 'cast') {
    if (b.t > 0) return true
    if (b.move === 'volley') {
      const n = angry ? 16 : 11
      for (let i = 0; i < n; i++) {
        addShot(world, { kind: 'shard', x: u.x, y: u.y, damage: u.damage, side: u.side, speed: 7, life: 1.7, by: u }, to + (i / n) * Math.PI * 2)
      }
    }
    if (b.move === 'summon') {
      const near = world.units.filter((o) => o.side === u.side && o.hp > 0 && !o.asleep).length
      for (let i = 0; i < 3 && near + i < 9; i++) {
        const scale = { hp: (u.maxHp / u.def.hp) * 0.7, damage: u.damage / u.def.damage, level: u.level, room: u.room }
        const a = to + Math.PI / 2 + i * 1.6
        const m = addUnit(world, 'husk', u.side, 'guard', u.x, u.y, scale)
        shift(world, m, Math.cos(a) * 1.4, Math.sin(a) * 1.4)
        m.px = m.x
        m.py = m.y
      }
    }
    if (b.move === 'charge') {
      b.state = 'charge'
      b.t = 0.6
      return true
    }
    b.state = 'idle'
    b.t = angry ? 1.4 : 2.3
    return true
  }
  // Charging: nothing turns it, only the wall ends it.
  u.moving = true
  u.facing = Math.atan2(b.dy, b.dx)
  shift(world, u, b.dx * 14 * dt, b.dy * 14 * dt)
  for (const o of world.units) {
    if (o.side === u.side || o.hp <= 0 || Math.hypot(o.x - u.x, o.y - u.y) > u.radius + o.radius + 0.25) continue
    if (o === hero && b.hit) continue
    if (o === hero) b.hit = true
    hurtUnit(world, o, u.damage * 1.6)
  }
  if (b.t <= 0) {
    b.state = 'idle'
    b.t = angry ? 1.4 : 2.2
  }
  return true
}

function stepStructure(world: World, s: Structure, dt: number) {
  const weapon = BUILDINGS[s.kind].weapon
  if (!weapon || s.hp <= 0) return
  s.cooldown -= dt
  if (s.cooldown > 0) return
  const target = pickTarget(world, s)
  if (!target) {
    s.cooldown = 0.15
    return
  }
  world.started = true
  s.cooldown = weapon.interval
  const cx = s.x + s.w / 2
  const cy = s.y + s.h / 2
  s.aim = Math.atan2(target.y - cy, target.x - cx)
  const damage = weaponDamage(s.kind, s.level)
  if (weapon.prefers === 'all') {
    world.events.push({ t: 'shoot', x: cx, y: cy, kind: 'frost', range: weapon.range })
    for (const u of world.units) {
      if (u.side === s.side || u.hp <= 0 || Math.hypot(u.x - cx, u.y - cy) > weapon.range) continue
      u.slow = Math.max(u.slow, weapon.interval + 0.3)
      hurtUnit(world, u, damage)
    }
  } else if (weapon.splash) {
    world.events.push({ t: 'shoot', x: cx, y: cy, kind: 'ball', range: 0 })
    addZone(world, { x: target.x, y: target.y, r: weapon.splash, delay: 1, damage, side: s.side, shell: true })
  } else {
    addShot(world, {
      kind: s.kind === 'cannon' ? 'ball' : 'arrow', x: cx, y: cy, z: s.kind === 'cannon' ? 1.2 : 2.6, damage, side: s.side,
      speed: s.kind === 'cannon' ? 12 : 16, life: 3, target: { type: 'unit', id: target.id },
    }, s.aim)
  }
}

/** A pot of the hero breaks: everybody around is hit once, with all its runes. */
function burst(world: World, p: Shot) {
  world.events.push({ t: 'boom', x: p.x, y: p.y, r: p.splash })
  for (const o of world.units) if (o.side !== p.side && o.hp > 0 && Math.hypot(o.x - p.x, o.y - p.y) <= p.splash + o.radius) heroHit(world, o, p.damage, p.perks, false)
  for (const s of world.structures) if (s.side !== p.side && s.hp > 0 && rectDistance(p.x, p.y, s) <= p.splash) heroHit(world, s, p.damage, p.perks, false)
}

/** Bends the flight towards the nearest foe that lies ahead. */
function chase(world: World, p: Shot, dt: number) {
  const angle = Math.atan2(p.vy, p.vx)
  let best = 5
  let to: number | null = null
  for (const u of world.units) {
    if (u.side === p.side || u.hp <= 0 || p.hit.includes(u.id)) continue
    const d = Math.hypot(u.x - p.x, u.y - p.y)
    const a = Math.atan2(u.y - p.y, u.x - p.x)
    if (d < best && angleGap(a, angle) < 1.6) {
      best = d
      to = a
    }
  }
  if (to === null) return
  const turn = Math.atan2(Math.sin(to - angle), Math.cos(to - angle))
  const a = angle + Math.max(-p.seek * dt, Math.min(p.seek * dt, turn))
  p.vx = Math.cos(a) * p.speed
  p.vy = Math.sin(a) * p.speed
}

function stepShots(world: World, dt: number) {
  for (const p of world.shots) {
    p.life -= dt
    if (p.target) {
      const unit = p.target.type === 'unit' ? unitById(world, p.target.id) : undefined
      const s = p.target.type === 'structure' ? structureById(world, p.target.id) : undefined
      if (!alive(unit) && !(s && s.hp > 0)) {
        p.life = 0
        continue
      }
      const tx = unit ? unit.x : s!.x + s!.w / 2
      const ty = unit ? unit.y : s!.y + s!.h / 2
      const d = Math.hypot(tx - p.x, ty - p.y)
      if (d <= p.speed * dt + 0.25) {
        p.life = 0
        const { by } = p
        if (p.splash) explode(world, tx, ty, p.splash, p.damage, p.side, by)
        else if (unit) hurtUnit(world, unit, p.damage)
        else hurtStructure(world, s!, by ? structureDamage(by, s!, p.damage) : p.damage)
        continue
      }
      p.vx = ((tx - p.x) / d) * p.speed
      p.vy = ((ty - p.y) / d) * p.speed
      p.x += p.vx * dt
      p.y += p.vy * dt
      continue
    }
    if (p.seek) chase(world, p, dt)
    p.x += p.vx * dt
    p.y += p.vy * dt
    const tile = Math.floor(p.y) * world.w + Math.floor(p.x)
    if (p.x < 0 || p.y < 0 || p.x >= world.w || p.y >= world.h || world.solid[tile] === SOLID) {
      p.life = 0
      continue
    }
    for (const u of world.units) {
      if (u.side === p.side || u.hp <= 0 || p.hit.includes(u.id)) continue
      if (Math.hypot(u.x - p.x, u.y - p.y) > u.radius + 0.22) continue
      p.hit.push(u.id)
      if (p.fromHero && p.splash) burst(world, p)
      else if (p.fromHero) heroHit(world, u, p.damage, p.perks, false)
      else hurtUnit(world, u, p.damage)
      if (p.snare) u.slow = Math.max(u.slow, p.snare)
      if (p.pierce-- <= 0) {
        p.life = 0
        break
      }
    }
    // Arrows clear walls and strike the first real building.
    const s = world.structures[world.occ[tile]!]
    if (p.life > 0 && p.fromHero && s && s.hp > 0 && s.side !== p.side && s.kind !== 'wall') {
      if (p.splash) burst(world, p)
      else heroHit(world, s, p.damage, p.perks, false)
      p.life = 0
    }
  }
  if (world.shots.some((p) => p.life <= 0)) world.shots = world.shots.filter((p) => p.life > 0)
}

function stepZones(world: World, dt: number) {
  for (const z of world.zones) {
    z.delay -= dt
    if (z.delay <= 0 && z.shape === 'circle') explode(world, z.x, z.y, z.r, z.damage, z.side, null, z.slow)
  }
  if (world.zones.some((z) => z.delay <= 0)) world.zones = world.zones.filter((z) => z.delay > 0)
}

function stepDrops(world: World, dt: number) {
  const hero = world.hero
  for (const d of world.drops) {
    d.age += dt
    if (!hero || hero.hp <= 0 || d.age < 0.45) continue
    const dist = Math.hypot(hero.x - d.x, hero.y - d.y)
    if (d.kind === 'heart' && hero.hp >= hero.maxHp) continue
    if (dist < 2.8 && dist > 0.01) {
      const pull = Math.min(dist, 9 * dt)
      d.x += ((hero.x - d.x) / dist) * pull
      d.y += ((hero.y - d.y) / dist) * pull
    }
    if (dist < 0.6) takeDrop(world, d)
  }
  if (world.drops.some((d) => d.age < 0)) world.drops = world.drops.filter((d) => d.age >= 0)
}

function takeDrop(world: World, d: Drop) {
  d.age = -1
  if (d.kind === 'item') world.loot.items.push(d.item!)
  else if (d.kind === 'heart') heal(world, world.hero!, world.hero!.maxHp * 0.15)
  else if (isOre(d.kind)) addOres(world.loot.ores, { [d.kind]: d.amount })
  else world.loot[d.kind] += d.amount
  world.events.push({ t: 'pickup', x: d.x, y: d.y, kind: d.kind, amount: d.amount, item: d.item })
}

export function addDrop(world: World, kind: Drop['kind'], x: number, y: number, amount: number, item: Item | null = null) {
  world.drops.push({ id: world.nextId++, kind, amount, item, x: x + world.rng.range(-0.5, 0.5), y: y + world.rng.range(-0.5, 0.5), age: 0 })
}

/** A lantern of a maze answers to a blade this close, wherever the blow points. */
export const STONE_REACH = 1.7
/** Seconds without a blow before the same lantern answers again, so that holding the button counts once. */
const STONE_REST = 0.9
function strikeNear(world: World, d: DungeonState, hero: Unit) {
  // Nobody solves riddles with a foe at the throat, and stray blows must not spoil one.
  const c = world.control!
  const guarded = world.units.some((u) => u.side === FOE && u.hp > 0 && !u.asleep && Math.hypot(u.x - hero.x, u.y - hero.y) < 4 && seesThrough(world, hero.x, hero.y, u.x, u.y))
  for (const p of d.puzzles) {
    const far = (s: Puzzle['stones'][number]) => Math.hypot(s.x - hero.x, s.y - hero.y)
    const near = p.stones.filter((s) => far(s) < STONE_REACH && seesThrough(world, hero.x, hero.y, s.x, s.y)).sort((a, b) => far(a) - far(b))[0]
    if (!near || p.solved) continue
    if (guarded) {
      if (world.time - c.toldAt > 6) world.events.push({ t: 'refuse', x: near.x, y: near.y, text: 'First the foes' })
      c.toldAt = world.time
      continue
    }
    const rested = world.time - near.at > STONE_REST
    near.at = world.time
    const what = rested ? strikeStone(p, p.stones.indexOf(near)) : null
    if (!what) continue
    world.events.push(what === 'wrong' ? { t: 'wrong', x: near.x, y: near.y } : { t: 'stone', x: near.x, y: near.y, hue: near.hue })
    if (what !== 'solved') continue
    for (const tile of p.seal) world.solid[tile] = FREE
    for (const u of world.units) u.pathWait = 0
    world.events.push({ t: 'solved', x: near.x, y: near.y })
  }
}

const SIGHT = 5
/** Remembers what the hero has seen of a maze. */
function look(world: World, d: DungeonState, hero: Unit) {
  const [tx, ty] = [Math.floor(hero.x), Math.floor(hero.y)]
  const at = ty * world.w + tx
  if (at === d.at) return
  d.at = at
  for (let y = Math.max(0, ty - SIGHT); y <= Math.min(world.h - 1, ty + SIGHT); y++) for (let x = Math.max(0, tx - SIGHT); x <= Math.min(world.w - 1, tx + SIGHT); x++) {
    if (!d.known[y * world.w + x] && seesThrough(world, hero.x, hero.y, x + 0.5, y + 0.5)) d.known[y * world.w + x] = 1
  }
}

function stepDungeon(world: World, d: DungeonState, dt: number) {
  const hero = world.hero!
  for (const room of d.rooms) {
    if (!room.seen && hero.x > room.x && hero.y > room.y && hero.x < room.x + room.w && hero.y < room.y + room.h) room.seen = true
  }
  look(world, d, hero)
  for (const chest of d.chests) {
    if (chest.open || hero.hp <= 0 || Math.hypot(hero.x - chest.x, hero.y - chest.y) > 1.4) continue
    chest.open = true
    world.events.push({ t: 'chest', x: chest.x, y: chest.y })
    world.onChest?.(world, chest)
  }
  const boss = unitById(world, d.bossId)
  const arena = d.rooms.find((r) => r.kind === 'boss')!
  const insideArena = hero.x > arena.x + 1 && hero.y > arena.y + 1 && hero.x < arena.x + arena.w - 1 && hero.y < arena.y + arena.h - 1
  if (alive(boss) && !d.gateClosed && insideArena) {
    d.gateClosed = true
    for (const tile of d.gate) world.solid[tile] = SOLID
    for (const u of world.units) if (u.role === 'follower' && u.hp > 0) {
      u.x = u.px = hero.x
      u.y = u.py = hero.y
      u.path = null
    }
    // Whoever was lured out comes back in, or the gate would part them from the hero for good.
    const inside = (u: Unit) => u.x > arena.x && u.y > arena.y && u.x < arena.x + arena.w && u.y < arena.y + arena.h
    for (const u of world.units) if (u.side === FOE && u.hp > 0 && u.room === arenaIndex(d) && !inside(u)) {
      u.x = u.px = u.homeX = arena.x + arena.w / 2
      u.y = u.py = u.homeY = arena.y + arena.h / 2
      u.kvx = u.kvy = 0
      u.path = null
    }
    world.events.push({ t: 'gate', x: hero.x, y: hero.y })
  }
  if (!alive(boss) && !d.portal) {
    for (const tile of d.gate) world.solid[tile] = FREE
    for (const u of world.units) if (u.side === FOE && u.hp > 0 && u.room === arenaIndex(d)) hurtUnit(world, u, u.hp + 1)
    d.portal = { x: arena.x + arena.w / 2, y: arena.y + arena.h / 2, age: 0 }
    world.zones = []
    world.events.push({ t: 'portal', x: d.portal.x, y: d.portal.y })
  }
  if (d.portal) stepPortal(world, d.portal, hero, dt)
}

/** The platform is square, and all of it counts, edge included. */
const PORTAL_HALF = 1.25
/** Ends the run once the hero stands in the portal; anything left lying around comes along. */
function stepPortal(world: World, portal: NonNullable<DungeonState['portal']>, hero: Unit, dt: number) {
  portal.age += dt
  // The boss often falls right here, so give the player a moment to see it.
  if (portal.age < 2 || hero.hp <= 0 || Math.max(Math.abs(hero.x - portal.x), Math.abs(hero.y - portal.y)) > PORTAL_HALF) return
  leaveCleared(world)
}
/** The boss is beaten: whatever lies around comes along, and the run counts. */
export function leaveCleared(world: World) {
  for (const drop of world.drops) if (drop.kind !== 'heart') takeDrop(world, drop)
  world.drops = []
  world.outcome = 'won'
}
const arenaIndex = (d: DungeonState) => d.rooms.findIndex((r) => r.kind === 'boss')

// ------------------------------------------------------------------ deploy

/** Troops may only be dropped on open ground, two tiles away from any standing building. */
export function canDeploy(world: World, x: number, y: number): boolean {
  if (world.mode !== 'raid' || x < 0.5 || y < 0.5 || x > world.w - 0.5 || y > world.h - 0.5) return false
  if (world.solid[Math.floor(y) * world.w + Math.floor(x)] !== FREE) return false
  return world.structures.every((s) => s.hp <= 0 || rectDistance(x, y, s) >= 2)
}

export function deploy(world: World, kind: TroopKind, x: number, y: number, scale: number): boolean {
  if (world.outcome || (world.reserve[kind] ?? 0) <= 0 || !canDeploy(world, x, y)) return false
  world.reserve[kind]!--
  world.started = true
  addUnit(world, kind, PLAYER, 'raider', x, y, { hp: scale, damage: scale, level: world.troopLevels[kind] ?? 1 })
  world.events.push({ t: 'deploy', x, y })
  return true
}

// -------------------------------------------------------- lock and auto attack

const LOCK_REACH = 14
/** A lock holds a little further than it can be set, so it does not flicker at the edge. */
const LOCK_HOLD = 18
/** The point of a building the hero faces, or its middle when standing in it. */
function edgeOf(s: Structure, from: { x: number; y: number }) {
  const x = Math.min(s.x + s.w, Math.max(s.x, from.x))
  const y = Math.min(s.y + s.h, Math.max(s.y, from.y))
  return Math.hypot(x - from.x, y - from.y) > 0.01 ? { x, y } : { x: s.x + s.w / 2, y: s.y + s.h / 2 }
}
export interface Mark { x: number; y: number; r: number }
/** Middle and size of what is locked, for the ring on the ground. */
export function lockMark(world: World): Mark | null {
  const t = world.control?.lock
  if (!t) return null
  const u = t.type === 'unit' ? unitById(world, t.id) : undefined
  if (alive(u)) return { x: u.x, y: u.y, r: u.radius + 0.35 }
  const s = t.type === 'structure' ? structureById(world, t.id) : undefined
  return s && s.hp > 0 ? { x: s.x + s.w / 2, y: s.y + s.h / 2, r: s.w * 0.75 } : null
}
function lockable(world: World, hero: Unit, reach: number, units = true) {
  const inReach = (x: number, y: number) => Math.hypot(x - hero.x, y - hero.y) <= reach
  return [
    ...(units ? world.units.filter((u) => u.side !== hero.side && u.hp > 0 && inReach(u.x, u.y) && (world.mode !== 'dungeon' || seesThrough(world, hero.x, hero.y, u.x, u.y))).map((u) => ({ type: 'unit' as const, id: u.id, x: u.x, y: u.y })) : []),
    ...world.structures.filter((s) => s.side !== hero.side && s.hp > 0 && s.kind !== 'wall' && rectDistance(hero.x, hero.y, s) <= reach).map((s) => ({ type: 'structure' as const, id: s.id, x: s.x + s.w / 2, y: s.y + s.h / 2 })),
  ]
}
/** With a pointer: the foe under it, or off. Without one: the nearest, then the next further away, then off. */
function nextLock(world: World, hero: Unit, input: HeroInput) {
  const c = world.control!
  const from = input.free ? hero : { x: input.aimX, y: input.aimY }
  const far = (t: { x: number; y: number }) => Math.hypot(t.x - from.x, t.y - from.y)
  // Foes before buildings, as they fight back.
  const list = lockable(world, hero, LOCK_REACH).sort((a, b) => (input.free && a.type !== b.type ? (a.type === 'unit' ? -1 : 1) : far(a) - far(b)))
  const at = c.lock ? list.findIndex((t) => t.type === c.lock!.type && t.id === c.lock!.id) : -1
  const next = !c.lock ? list[0] : input.free ? list[at + 1] : list[0] && at !== 0 && far(list[0]) < 2.5 ? list[0] : undefined
  c.lock = next ? { type: next.type, id: next.id } : null
  if (next) world.events.push({ t: 'lock', x: hero.x, y: hero.y })
  else world.events.push({ t: 'refuse', x: hero.x, y: hero.y, text: list.length ? 'Lock off' : 'Nobody to lock on' })
}
/** Where the locked foe stands. When it falls the lock goes to the nearest one left. */
function keepLock(world: World, hero: Unit): { x: number; y: number } | null {
  const c = world.control!
  if (!c.lock) return null
  if (!lockMark(world)) {
    const kind = c.lock.type
    const near = lockable(world, hero, LOCK_REACH * 0.7).filter((t) => t.type === kind).sort((a, b) => Math.hypot(a.x - hero.x, a.y - hero.y) - Math.hypot(b.x - hero.x, b.y - hero.y))[0]
    c.lock = near ? { type: near.type, id: near.id } : null
  }
  const mark = lockMark(world)
  if (!mark || Math.hypot(mark.x - hero.x, mark.y - hero.y) > LOCK_HOLD) {
    c.lock = null
    return null
  }
  return c.lock!.type === 'structure' ? edgeOf(structureById(world, c.lock!.id)!, hero) : mark
}
/** Walking pace during a blow of the auto attack. Nobody asked for that blow, so it must not keep the hero from getting away. */
const AUTO_PACE = 0.88
/** What the hero attacks alone. Sleepers are left alone unless locked, and no building is struck before the raid began. */
function autoTarget(world: World, hero: Unit, marked: { x: number; y: number } | null): { x: number; y: number; near: boolean; shoot: boolean } | null {
  const c = world.control!
  const { blade, bow } = c.loadout
  const flight = Math.min(9, bow.speed * 0.8)
  if (marked) {
    const u = c.lock!.type === 'unit' ? unitById(world, c.lock!.id) : undefined
    const d = Math.hypot(marked.x - hero.x, marked.y - hero.y) - (u?.radius ?? 0)
    const seen = world.mode !== 'dungeon' || seesThrough(world, hero.x, hero.y, marked.x, marked.y)
    const near = d < blade.range * (u ? 0.95 : 0.78)
    // Out of reach or behind a wall: then whoever is close gets it, or the hero would stand there and be beaten.
    if (near || (seen && d < flight && c.arrows > 0)) return { ...marked, near, shoot: true }
  }
  let best: Unit | null = null
  let bestD = flight
  for (const u of world.units) {
    if (u.side === hero.side || u.hp <= 0 || u.asleep) continue
    const d = Math.hypot(u.x - hero.x, u.y - hero.y) - u.radius
    if (d < bestD && (world.mode !== 'dungeon' || seesThrough(world, hero.x, hero.y, u.x, u.y))) {
      best = u
      bestD = d
    }
  }
  if (best) return { x: best.x, y: best.y, near: bestD < blade.range * 0.95, shoot: true }
  if (!world.started) return null
  const s = world.structures.filter((o) => o.side !== hero.side && o.hp > 0 && rectDistance(hero.x, hero.y, o) < blade.range * 0.78).sort((a, b) => Number(a.kind === 'wall') - Number(b.kind === 'wall'))[0]
  return s ? { ...edgeOf(s, hero), near: true, shoot: false } : null
}

/** Where a hero without a pointer aims: whatever is in reach first, then the nearest foe in sight, else straight ahead. */
export function autoAim(world: World, hero: Unit): { x: number; y: number } {
  let foe: Unit | null = null
  let foeD = 11
  for (const u of world.units) {
    if (u.side === hero.side || u.hp <= 0) continue
    const d = Math.hypot(u.x - hero.x, u.y - hero.y)
    if (d < foeD && (world.mode !== 'dungeon' || seesThrough(world, hero.x, hero.y, u.x, u.y))) {
      foe = u
      foeD = d
    }
  }
  let near: { x: number; y: number } | null = null
  let nearD = 11
  for (const s of world.structures) {
    if (s.side === hero.side || s.hp <= 0) continue
    const x = Math.min(s.x + s.w, Math.max(s.x, hero.x))
    const y = Math.min(s.y + s.h, Math.max(s.y, hero.y))
    const d = Math.hypot(x - hero.x, y - hero.y)
    // Walls only matter when they are in the way.
    if (d < nearD && (s.kind !== 'wall' || d < 1.5)) {
      near = { x: d > 0.01 ? x : s.x + s.w / 2, y: d > 0.01 ? y : s.y + s.h / 2 }
      nearD = d
    }
  }
  if (foe && (foeD < 4 || !near || nearD > 2.2)) return { x: foe.x, y: foe.y }
  return near ?? { x: hero.x + Math.cos(hero.facing) * 4, y: hero.y + Math.sin(hero.facing) * 4 }
}

export const standing = (world: World, side: Side) => world.units.filter((u) => u.side === side && u.hp > 0 && u.role !== 'hero').length

// -------------------------------------------------------------------- step

export function step(world: World, input: HeroInput, dt = STEP) {
  if (world.outcome) return
  world.time += dt
  // Until a raid begins its end moves along, so blows and swings still play out on the screen.
  if (!world.started) world.timeLimit += dt
  for (const u of world.units) {
    u.px = u.x
    u.py = u.y
    u.moving = false
  }
  if (world.rally && (world.rally.t -= dt) <= 0) world.rally = null

  while (world.spawns.length && world.spawns[0]!.at <= world.time) {
    const s = world.spawns.shift()!
    const scale = 1.42 ** (s.level - 1)
    addUnit(world, s.kind, FOE, 'raider', s.x, s.y, { hp: scale, damage: scale, level: s.level })
  }

  if (world.hero) stepHero(world, input, dt)
  // The list may grow while bosses summon, so take the length first.
  for (let i = 0, n = world.units.length; i < n; i++) {
    const u = world.units[i]!
    if (u.hp <= 0) continue
    if (u.slow > 0) u.slow -= dt
    if (u.stun > 0) u.stun -= dt
    if (u.burn > 0) {
      const before = Math.ceil(u.burn * 2)
      u.burn -= dt
      if (Math.ceil(u.burn * 2) < before) hurtUnit(world, u, u.burnDps / 2)
      if (u.burn <= 0) u.burnDps = 0
      if (u.hp <= 0) continue
    }
    if (u.kvx || u.kvy) {
      shift(world, u, u.kvx * dt, u.kvy * dt)
      u.kvx *= 1 - 9 * dt
      u.kvy *= 1 - 9 * dt
      if (Math.abs(u.kvx) + Math.abs(u.kvy) < 0.1) u.kvx = u.kvy = 0
    }
    if (u !== world.hero) stepUnit(world, u, dt)
  }
  separate(world)
  for (const s of world.structures) stepStructure(world, s, dt)
  stepShots(world, dt)
  stepZones(world, dt)
  if (world.hero) stepDrops(world, dt)
  if (world.dungeon) stepDungeon(world, world.dungeon, dt)
  if (world.units.some((u) => u.hp <= 0 && u !== world.hero)) world.units = world.units.filter((u) => u.hp > 0 || u === world.hero)

  if (world.outcome) return
  if (world.mode !== 'dungeon' && (world.time >= world.timeLimit || destruction(world) >= 1)) world.outcome = 'done'
  if (world.mode === 'defence' && !world.spawns.length && standing(world, FOE) === 0) world.outcome = 'done'
}

/** Keeps bodies from standing inside each other. */
function separate(world: World) {
  const list = world.units
  for (let i = 0; i < list.length; i++) {
    const a = list[i]!
    if (a.hp <= 0 || a.asleep) continue
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j]!
      if (b.hp <= 0 || b.asleep || !!a.def.flying !== !!b.def.flying) continue
      const dx = b.x - a.x
      const dy = b.y - a.y
      const gap = a.radius + b.radius
      if (Math.abs(dx) > gap || Math.abs(dy) > gap) continue
      const d = Math.hypot(dx, dy)
      if (d >= gap) continue
      const push = (gap - d) * 0.18
      const nx = d > 0.001 ? dx / d : Math.cos(i)
      const ny = d > 0.001 ? dy / d : Math.sin(i)
      // Friends make way for the hero instead of blocking.
      const wa = a === world.hero ? (b.side === PLAYER ? 0 : 0.5) : a.boss ? 0.1 : 1
      const wb = b === world.hero ? (a.side === PLAYER ? 0 : 0.5) : b.boss ? 0.1 : 1
      if (wa) shift(world, a, -nx * push * wa, -ny * push * wa)
      if (wb) shift(world, b, nx * push * wb, ny * push * wb)
    }
  }
}
