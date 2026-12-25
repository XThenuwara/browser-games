import {
  addHero, addStructure, addUnit, createWorld, destruction, FOE, hallDown, PLAYER, standing, worldStars, type Spawn, type World,
} from './battle'
import { BUILDINGS, GRID, vaultCap } from './buildings'
import { capacity, hallLevel } from './economy'
import { heroLoadout } from './items'
import { createRng, type Rng } from './rng'
import { CAMPAIGN_SIZE } from './state'
import type { Building, BuildingKind, SaveState, TroopKind, UnitKind } from './types'
import { mobDamageScale, mobHpScale, TROOP_KINDS } from './units'

export const MARGIN = 6
export const FIELD = GRID + MARGIN * 2
const RAID_TIME = 180
const DEFENCE_TIME = 180

export interface EnemyBase {
  name: string
  level: number
  buildings: Pick<Building, 'kind' | 'level' | 'x' | 'y'>[]
  stone: number
  ember: number
  guards: number
}

const CAMP_NAMES = [
  'Gravel Ford', 'Thornpost', 'The Sunk Mill', 'Cairn Watch', 'Ashfall Yard',
  'Old Tollgate', 'Winter Stockade', 'Redroot Fort', 'The Black Quay', 'Crown of Cinders',
]
const FIRST = ['Mud', 'Crow', 'Salt', 'Iron', 'Bracken', 'Hollow', 'Dusk', 'Flint', 'Ember', 'Bone']
const LAST = ['hollow', 'gate', 'stead', 'mark', 'fell', 'reach', 'moor', 'cross', 'pit', 'crag']

/** Base level per campaign camp: two camps for each hall level. */
export const campLevel = (index: number) => 1 + Math.floor(index / 2)

const PLAN: Partial<Record<BuildingKind, number[]>> = {
  stonevault: [1, 1, 2, 2, 3],
  embervault: [1, 1, 2, 2, 3],
  arrow: [1, 2, 2, 3, 4],
  cannon: [1, 1, 2, 2, 3],
  bombard: [0, 1, 1, 1, 2],
  frost: [0, 0, 1, 1, 2],
  quarry: [1, 2, 2, 3, 3],
  emberwell: [1, 1, 2, 3, 3],
  barracks: [1, 1, 1, 1, 1],
  camp: [1, 1, 1, 2, 2],
  hut: [1, 2, 2, 3, 3],
}
/** Closest to the hall first. */
const ORDER: BuildingKind[] = ['stonevault', 'embervault', 'bombard', 'frost', 'arrow', 'cannon', 'barracks', 'quarry', 'emberwell', 'camp', 'hut']

/**
 * Builds an enemy base: hall in the middle, treasure and defences packed
 * around it, a wall around the core and the cheap buildings outside.
 */
export function generateBase(level: number, rng: Rng, name: string, hardness = 0): EnemyBase {
  const taken = new Uint8Array(GRID * GRID)
  const buildings: EnemyBase['buildings'] = []
  const free = (x: number, y: number, size: number, gap: number) => {
    for (let j = y - gap; j < y + size + gap; j++) for (let i = x - gap; i < x + size + gap; i++) {
      if (i < 0 || j < 0 || i >= GRID || j >= GRID || taken[j * GRID + i]) return false
    }
    return true
  }
  const put = (kind: BuildingKind, x: number, y: number, lvl: number) => {
    const { size } = BUILDINGS[kind]
    for (let j = y; j < y + size; j++) for (let i = x; i < x + size; i++) taken[j * GRID + i] = 1
    buildings.push({ kind, level: Math.min(lvl, BUILDINGS[kind].maxLevel), x, y })
  }
  const cx = GRID / 2 + rng.int(-1, 1)
  const cy = GRID / 2 + rng.int(-1, 1)
  put('hall', cx - 2, cy - 2, level)
  // An outer radius limits the walled core; the shape makes bases differ.
  const stretch = rng.pick([[1, 1], [1.35, 0.8], [0.8, 1.35]] as const)
  const reach = (kind: BuildingKind, x: number, y: number) => {
    const s = BUILDINGS[kind].size / 2
    return Math.max(Math.abs(x + s - cx) / stretch[0], Math.abs(y + s - cy) / stretch[1])
  }
  let coreEdge = [cx - 2, cy - 2, cx + 1, cy + 1]
  for (const kind of ORDER) {
    const inner = ['stonevault', 'embervault', 'bombard', 'frost'].includes(kind)
    for (let n = 0; n < PLAN[kind]![level - 1]!; n++) {
      const spots: { x: number; y: number; score: number }[] = []
      const { size } = BUILDINGS[kind]
      const core = inner || ((kind === 'arrow' || kind === 'cannon') && n % 2 === 0)
      for (let y = 1; y < GRID - size; y++) for (let x = 1; x < GRID - size; x++) {
        if (!free(x, y, size, 1)) continue
        const d = reach(kind, x, y)
        // Outside buildings keep a lane between themselves and the wall.
        const want = core ? 0 : 7.5 + level * 0.5
        spots.push({ x, y, score: Math.abs(d - want) + rng.range(0, 1.6) })
      }
      const best = spots.sort((a, b) => a.score - b.score)[0]
      if (!best) continue
      put(kind, best.x, best.y, Math.max(1, level - (rng.chance(0.25) ? 1 : 0)))
      if (core) coreEdge = [Math.min(coreEdge[0]!, best.x), Math.min(coreEdge[1]!, best.y), Math.max(coreEdge[2]!, best.x + size - 1), Math.max(coreEdge[3]!, best.y + size - 1)]
    }
  }
  const [x0, y0, x1, y1] = [coreEdge[0]! - 1, coreEdge[1]! - 1, coreEdge[2]! + 1, coreEdge[3]! + 1]
  let walls = BUILDINGS.wall.limit[level - 1]! * 1.6
  const wall = (x: number, y: number) => {
    if (walls > 0 && x >= 0 && y >= 0 && x < GRID && y < GRID && !taken[y * GRID + x]) {
      put('wall', x, y, Math.max(1, level - (hardness ? 0 : 1)))
      walls--
    }
  }
  for (let x = x0; x <= x1; x++) {
    wall(x, y0)
    wall(x, y1)
  }
  for (let y = y0 + 1; y < y1; y++) {
    wall(x0, y)
    wall(x1, y)
  }
  const loot = Math.round(850 * 1.85 ** (level - 1) * (1 + hardness * 0.15))
  return { name, level, buildings, stone: loot, ember: loot, guards: 1 + level + hardness }
}

/** Only the first win pays in full; replaying a beaten camp gives a fifth. */
export function campaignBase(save: SaveState, index: number): EnemyBase {
  const base = generateBase(campLevel(index), createRng(7001 + index * 97), CAMP_NAMES[index]!, index % 2)
  if (save.campaign[index]! > 0) {
    base.stone = Math.round(base.stone / 5)
    base.ember = Math.round(base.ember / 5)
  }
  return base
}
export const campaignOpen = (save: SaveState, index: number) =>
  index < CAMPAIGN_SIZE && (index === 0 || save.campaign[index - 1]! > 0)

export function scoutBase(save: SaveState): EnemyBase {
  const rng = createRng(save.scoutSeed)
  const level = Math.max(1, Math.min(5, hallLevel(save) + (rng.chance(0.25) ? -1 : 0)))
  return generateBase(level, rng, rng.pick(FIRST) + rng.pick(LAST), rng.int(0, 1))
}
export const scoutCost = (save: SaveState) => ({ stone: 40 * hallLevel(save) })

/** On the scale of the foes in dungeons. */
export const guardLevel = (base: Pick<EnemyBase, 'level'>) => base.level * 2 - 1

const LOOT_WEIGHT: Partial<Record<BuildingKind, number>> = { hall: 3, stonevault: 5, embervault: 5, quarry: 2, emberwell: 2 }

export function createRaid(save: SaveState, base: EnemyBase, seed: number): World {
  const rng = createRng(seed)
  const world = createWorld('raid', FIELD, FIELD, rng)
  world.timeLimit = RAID_TIME
  world.reserve = { ...save.army }
  world.troopLevels = { ...save.troopLevels }
  const weight = (kind: BuildingKind, r: 'stone' | 'ember') =>
    kind === (r === 'stone' ? 'embervault' : 'stonevault') || kind === (r === 'stone' ? 'emberwell' : 'quarry') ? 0 : (LOOT_WEIGHT[kind] ?? 0)
  const total = (r: 'stone' | 'ember') => base.buildings.reduce((sum, b) => sum + weight(b.kind, r), 0)
  const all = { stone: total('stone'), ember: total('ember') }
  for (const b of base.buildings) {
    addStructure(world, b.kind, b.level, FOE, b.x + MARGIN, b.y + MARGIN, {
      stone: Math.round((base.stone * weight(b.kind, 'stone')) / all.stone),
      ember: Math.round((base.ember * weight(b.kind, 'ember')) / all.ember),
    })
  }
  const hall = world.structures.find((s) => s.kind === 'hall')!
  const mobLevel = guardLevel(base)
  const kinds: UnitKind[] = base.level >= 3 ? ['husk', 'quill', 'stoneback'] : ['husk', 'quill']
  for (let i = 0; i < base.guards; i++) {
    const a = (i / base.guards) * Math.PI * 2
    addUnit(world, rng.pick(kinds), FOE, 'guard', hall.x + 2 + Math.cos(a) * 3, hall.y + 2 + Math.sin(a) * 3, {
      hp: mobHpScale(mobLevel), damage: mobDamageScale(mobLevel), level: mobLevel,
    })
  }
  addHero(world, heroLoadout(save), MARGIN - 1, FIELD - MARGIN + 1, Infinity)
  return world
}

/** True when nobody is left to fight except a fallen or lone hero. */
export const armySpent = (world: World) =>
  standing(world, PLAYER) === 0 && Object.values(world.reserve).every((n) => !n)

// ---------------------------------------------------------------- defence

function raidingParty(hall: number, threat: number, rng: Rng): Spawn[] {
  const strength = Math.min(5, hall)
  let budget = 6 + strength * 5 + Math.min(20, threat)
  const pool: { kind: UnitKind; cost: number; from: number; weight: number }[] = [
    { kind: 'husk', cost: 1, from: 1, weight: 6 },
    { kind: 'quill', cost: 1, from: 1, weight: 4 },
    { kind: 'fusebug', cost: 2, from: 1, weight: 2 },
    { kind: 'magpie', cost: 1, from: 2, weight: 3 },
    { kind: 'stoneback', cost: 4, from: 2, weight: 2 },
    { kind: 'hexlight', cost: 2, from: 3, weight: 1 },
    { kind: 'emberwing', cost: 4, from: 4, weight: 2 },
  ]
  const open = pool.filter((p) => p.from <= strength)
  const picks: UnitKind[] = []
  while (budget > 0) {
    const fit = open.filter((p) => p.cost <= budget)
    let roll = rng.next() * fit.reduce((s, p) => s + p.weight, 0)
    const choice = fit.find((p) => (roll -= p.weight) < 0) ?? fit[0]!
    picks.push(choice.kind)
    budget -= choice.cost
  }
  // Three waves. The first comes from one side, later ones may come from another.
  const out: Spawn[] = []
  const waves = 3
  for (let w = 0; w < waves; w++) {
    const angle = rng.range(0, Math.PI * 2)
    picks.filter((_, i) => i % waves === w).forEach((kind, i) => {
      const a = angle + rng.range(-0.35, 0.35)
      const reach = FIELD / 2 - 1
      const square = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)))
      out.push({
        at: 3 + w * 22 + i * 0.35, kind, level: strength,
        x: FIELD / 2 + Math.cos(a) * reach * square, y: FIELD / 2 + Math.sin(a) * reach * square,
      })
    })
  }
  return out.sort((a, b) => a.at - b.at)
}

/** Garrison kinds that make sense at home; sappers would only blow themselves up. */
const GARRISON: TroopKind[] = TROOP_KINDS.filter((k) => k !== 'sapper')

/** The middle of the free tile closest to a point, so nobody is posted inside a building. */
function openGround(world: World, x: number, y: number): { x: number; y: number } {
  let best = { x, y }
  let bestD = Infinity
  for (let ty = 1; ty < world.h - 1; ty++) for (let tx = 1; tx < world.w - 1; tx++) {
    const tile = ty * world.w + tx
    if (world.solid[tile] !== 0 || world.structures[world.occ[tile]!]) continue
    const d = Math.hypot(tx + 0.5 - x, ty + 0.5 - y)
    if (d < bestD) {
      bestD = d
      best = { x: tx + 0.5, y: ty + 0.5 }
    }
  }
  return best
}

export function createDefence(save: SaveState, seed: number, withHero: boolean): World {
  const rng = createRng(seed)
  const world = createWorld('defence', FIELD, FIELD, rng)
  world.timeLimit = DEFENCE_TIME
  for (const b of save.buildings) {
    // Unfinished buildings stand empty and cannot be raided.
    if (b.level > 0) addStructure(world, b.kind, b.level, PLAYER, b.x + MARGIN, b.y + MARGIN)
  }
  const hall = world.structures.find((s) => s.kind === 'hall')!
  const camps = world.structures.filter((s) => s.kind === 'camp')
  if (camps.length) {
    let i = 0
    for (const kind of GARRISON) for (let n = 0; n < save.army[kind]; n++) {
      const camp = camps[i++ % camps.length]!
      const a = i * 2.4
      const scale = 1.32 ** (save.troopLevels[kind] - 1)
      const post = openGround(world, camp.x + 2 + Math.cos(a) * 3, camp.y + 2 + Math.sin(a) * 3)
      addUnit(world, kind, PLAYER, 'guard', post.x, post.y, { hp: scale, damage: scale, level: save.troopLevels[kind] })
    }
  }
  if (withHero) {
    // Right below the hall, unless something was built there.
    const post = openGround(world, hall.x + 2, hall.y + hall.h + 1)
    addHero(world, heroLoadout(save), post.x, post.y, Infinity)
  }
  world.spawns = raidingParty(hallLevel(save), save.threat, rng)
  return world
}

/** What raiders carry off: a share of each store, by how much of its storage fell. */
export function defenceLosses(save: SaveState, world: World): { stone: number; ember: number } {
  const out = { stone: 0, ember: 0 }
  for (const r of ['stone', 'ember'] as const) {
    const vault: BuildingKind = r === 'stone' ? 'stonevault' : 'embervault'
    const holders = world.structures.filter((s) => s.kind === vault || s.kind === 'hall')
    const total = capacity(save, r)
    const hall = total - holders.filter((s) => s.kind === vault).reduce((n, s) => n + vaultCap(s.level), 0)
    const lost = holders.filter((s) => s.hp <= 0).reduce((n, s) => n + (s.kind === 'hall' ? hall : vaultCap(s.level)), 0)
    out[r] = Math.floor(save.resources[r] * 0.2 * (total ? lost / total : 0))
  }
  return out
}

export interface RaidScore { stars: number; destruction: number; hall: boolean }
export const scoreOf = (world: World): RaidScore => ({ stars: worldStars(world), destruction: destruction(world), hall: hallDown(world) })
