import {
  BUILDINGS, buildingCost, buildingTime, campHousing, collectorHold, collectorOf, collectorRate, GRID, hallCap, vaultCap, vaultOf,
} from './buildings'
import { fail, OK, type Building, type BuildingKind, type Cost, type ResourceKind, type Result, type SaveState } from './types'
import { GEAR_TIERS, isOre } from './tiers'
import { TROOPS } from './units'

export const RESOURCES: ResourceKind[] = ['stone', 'ember']

export const hallLevel = (s: SaveState) => s.buildings.find((b) => b.kind === 'hall')!.level
/** Highest finished level of a kind; 0 when there is none. */
export const levelOf = (s: SaveState, kind: BuildingKind) =>
  s.buildings.reduce((max, b) => (b.kind === kind ? Math.max(max, b.level) : max), 0)
export const countOf = (s: SaveState, kind: BuildingKind) => s.buildings.filter((b) => b.kind === kind).length

export function capacity(s: SaveState, resource: ResourceKind): number {
  return s.buildings.reduce(
    (sum, b) => sum + (b.kind === 'hall' ? hallCap(b.level) : vaultOf(b.kind) === resource ? vaultCap(b.level) : 0),
    0,
  )
}

/** Adds up to the cap and returns what was really added. */
export function addResource(s: SaveState, resource: ResourceKind, amount: number): number {
  const room = Math.max(0, capacity(s, resource) - s.resources[resource])
  const added = Math.min(room, Math.max(0, Math.floor(amount)))
  s.resources[resource] += added
  return added
}

const stock = (s: SaveState, key: keyof Cost) => (key === 'sigils' ? s.sigils : isOre(key) ? s.ores[key] : s.resources[key])
/** Names everything that is short at once, or the player learns of the second thing only after fetching the first. */
export function missing(s: SaveState, cost: Cost): Result {
  const short: string[] = []
  for (const [key, need] of Object.entries(cost) as [keyof Cost, number][]) {
    const have = stock(s, key)
    if (have >= need) continue
    if ((key === 'stone' || key === 'ember') && need > capacity(s, key)) return fail(`Your ${key} storage is too small. Build or upgrade a vault.`)
    short.push(`${(need - have).toLocaleString('en')} more ${isOre(key) ? GEAR_TIERS.find((t) => t.ore === key)!.name : key === 'sigils' && need - have === 1 ? 'sigil' : key}`)
  }
  if (!short.length) return OK
  const last = short.pop()!
  return fail(`You need ${short.length ? `${short.join(', ')} and ` : ''}${last}.`)
}
export function pay(s: SaveState, cost: Cost) {
  for (const [key, n] of Object.entries(cost) as [keyof Cost, number][]) {
    if (key === 'sigils') s.sigils -= n
    else if (isOre(key)) s.ores[key] -= n
    else s.resources[key] -= n
  }
}

export const builders = (s: SaveState) => s.buildings.filter((b) => b.kind === 'hut' && b.level > 0).length
export const busyBuilders = (s: SaveState) => s.buildings.filter((b) => b.work !== null).length

const ALWAYS_FREE = 1
/** One builder lives in the hall, the others in huts. */
export const totalBuilders = (s: SaveState) => ALWAYS_FREE + builders(s)
const freeBuilder = (s: SaveState): Result =>
  busyBuilders(s) < totalBuilders(s) ? OK : fail('All builders are busy.')

export function canPlaceAt(s: SaveState, kind: BuildingKind, x: number, y: number, ignore: readonly number[] = []): boolean {
  const size = BUILDINGS[kind].size
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x + size > GRID || y + size > GRID) return false
  return s.buildings.every((b) => {
    if (ignore.includes(b.id)) return true
    const other = BUILDINGS[b.kind].size
    return x >= b.x + other || b.x >= x + size || y >= b.y + other || b.y >= y + size
  })
}

export function canBuild(s: SaveState, kind: BuildingKind): Result {
  const limit = BUILDINGS[kind].limit
  const hall = hallLevel(s)
  if (countOf(s, kind) >= limit[hall - 1]!) {
    const next = limit.findIndex((n) => n > countOf(s, kind))
    return next < 0 ? fail('You have as many as the hold can take.') : fail(`Needs Lantern Hall level ${next + 1}.`)
  }
  const money = missing(s, buildingCost(kind, 1))
  if (!money.ok) return money
  return buildingTime(kind, 1) > 0 ? freeBuilder(s) : OK
}

export function build(s: SaveState, kind: BuildingKind, x: number, y: number): Result {
  const allowed = canBuild(s, kind)
  if (!allowed.ok) return allowed
  if (!canPlaceAt(s, kind, x, y)) return fail('There is no room there.')
  pay(s, buildingCost(kind, 1))
  const time = buildingTime(kind, 1)
  s.buildings.push({ id: s.nextId++, kind, level: time > 0 ? 0 : 1, x, y, work: time > 0 ? time : null, stored: 0 })
  return OK
}

export function move(s: SaveState, id: number, x: number, y: number): Result {
  const b = s.buildings.find((o) => o.id === id)
  if (!b) return fail('That building is gone.')
  if (!canPlaceAt(s, b.kind, x, y, [id])) return fail('There is no room there.')
  b.x = x
  b.y = y
  return OK
}

/** The straight row of walls without a gap that a wall stands in: the longer one where two cross. */
export function wallRow(s: SaveState, id: number): Building[] {
  const wall = s.buildings.find((b) => b.id === id && b.kind === 'wall')
  if (!wall) return []
  const at = new Map(s.buildings.filter((b) => b.kind === 'wall').map((b) => [`${b.x},${b.y}`, b]))
  const run = (dx: number, dy: number) => {
    const row = [wall]
    for (const way of [-1, 1]) for (let n = way; ; n += way) {
      const next = at.get(`${wall.x + dx * n},${wall.y + dy * n}`)
      if (!next) break
      row.push(next)
    }
    return row
  }
  const [along, across] = [run(1, 0), run(0, 1)]
  return across.length > along.length ? across : along
}
/** Where each wall of the row goes when the picked one goes to x, y. A turned row runs the other way. */
export const rowSpots = (s: SaveState, id: number, x: number, y: number, turned = false) => {
  const row = wallRow(s, id)
  return row.map((wall) => {
    const [dx, dy] = [wall.x - row[0]!.x, wall.y - row[0]!.y]
    return { wall, x: x + (turned ? dy : dx), y: y + (turned ? dx : dy) }
  })
}
/** Moves the whole row or nothing. */
export function moveRow(s: SaveState, id: number, x: number, y: number, turned = false): Result {
  const spots = rowSpots(s, id, x, y, turned)
  if (!spots.length) return fail('That building is gone.')
  const own = spots.map((p) => p.wall.id)
  if (!spots.every((p) => canPlaceAt(s, 'wall', p.x, p.y, own))) return fail('There is no room there for the whole row.')
  for (const p of spots) Object.assign(p.wall, { x: p.x, y: p.y })
  return OK
}

export function canUpgrade(s: SaveState, b: Building): Result {
  if (b.work !== null) return fail(b.level === 0 ? 'Still being built.' : 'Already being upgraded.')
  if (b.level >= BUILDINGS[b.kind].maxLevel) return fail('Fully upgraded.')
  if (b.kind !== 'hall' && b.level >= hallLevel(s)) return fail(`Needs Lantern Hall level ${b.level + 1}.`)
  const money = missing(s, buildingCost(b.kind, b.level + 1))
  if (!money.ok) return money
  return buildingTime(b.kind, b.level + 1) > 0 ? freeBuilder(s) : OK
}

export function upgrade(s: SaveState, id: number): Result {
  const b = s.buildings.find((o) => o.id === id)
  if (!b) return fail('That building is gone.')
  const allowed = canUpgrade(s, b)
  if (!allowed.ok) return allowed
  pay(s, buildingCost(b.kind, b.level + 1))
  const time = buildingTime(b.kind, b.level + 1)
  if (time > 0) b.work = time
  else b.level++
  return OK
}

/** The walls of one level and how many of them can be upgraded now, for which price. */
export function wallPlan(s: SaveState, level: number): { all: number; n: number; cost: Cost } {
  const walls = s.buildings.filter((b) => b.kind === 'wall' && b.level === level)
  const each = buildingCost('wall', level + 1).stone ?? 0
  const n = walls[0] && canUpgrade(s, walls[0]).ok ? Math.min(walls.length, Math.floor(s.resources.stone / each)) : 0
  return { all: walls.length, n, cost: { stone: n * each } }
}
/** Upgrades as many walls of the same level as the stone allows. */
export function upgradeWalls(s: SaveState, level: number): number {
  let done = 0
  for (const b of s.buildings) {
    if (b.kind !== 'wall' || b.level !== level) continue
    if (!upgrade(s, b.id).ok) break
    done++
  }
  return done
}

/** One sigil per started ten minutes. */
export const hurryCost = (seconds: number) => Math.max(1, Math.ceil(seconds / 600))
export function hurry(s: SaveState, id: number): Result {
  const b = s.buildings.find((o) => o.id === id)
  if (!b || b.work === null) return fail('Nothing to hurry here.')
  const cost = { sigils: hurryCost(b.work) }
  const money = missing(s, cost)
  if (!money.ok) return money
  pay(s, cost)
  finishWork(b)
  return OK
}
/** The whole price comes back, so there must be room for it. */
export function canCancelWork(s: SaveState, b: Building): Result {
  if (b.work === null) return fail('Nothing to cancel here.')
  const cost = buildingCost(b.kind, b.level + 1)
  const full = RESOURCES.find((r) => cost[r] && s.resources[r] + cost[r] > capacity(s, r))
  return full ? fail(`Your ${full} storage has no room for the refund. Spend some first.`) : OK
}
/** Stops a running job and gives the price back. A building that never stood goes away. */
export function cancelWork(s: SaveState, id: number): Result {
  const b = s.buildings.find((o) => o.id === id)
  if (!b) return fail('That building is gone.')
  const allowed = canCancelWork(s, b)
  if (!allowed.ok) return allowed
  const cost = buildingCost(b.kind, b.level + 1)
  for (const r of RESOURCES) s.resources[r] += cost[r] ?? 0
  s.sigils += cost.sigils ?? 0
  if (b.level === 0) s.buildings = s.buildings.filter((o) => o !== b)
  else b.work = null
  return OK
}
function finishWork(b: Building) {
  b.work = null
  b.level++
}

export function collect(s: SaveState, id: number): number {
  const b = s.buildings.find((o) => o.id === id)
  const resource = b && collectorOf(b.kind)
  if (!b || !resource) return 0
  const added = addResource(s, resource, b.stored)
  b.stored -= added
  s.stats.collected += added
  return added
}
export function collectAll(s: SaveState): Record<ResourceKind, number> {
  const out = { stone: 0, ember: 0 }
  for (const b of s.buildings) {
    const resource = collectorOf(b.kind)
    if (resource) out[resource] += collect(s, b.id)
  }
  return out
}

export const housingMax = (s: SaveState) =>
  s.buildings.reduce((sum, b) => sum + (b.kind === 'camp' ? campHousing(b.level) : 0), 0)

export const attacksEnabled = (s: SaveState) => s.stats.dungeonsCleared > 0

export interface Progress {
  built: { kind: BuildingKind; level: number }[]
  trained: number
}

/**
 * Moves the hold forward by `seconds`. Used every tick and once with the whole
 * absence after a reload, so both must give the same result: each building is
 * handled as production before and after its own upgrade, and training runs
 * one troop after the other.
 */
export function advance(s: SaveState, seconds: number): Progress {
  const progress: Progress = { built: [], trained: 0 }
  if (!(seconds > 0)) return progress
  for (const b of s.buildings) {
    let producing = seconds
    if (b.work !== null) {
      producing = Math.max(0, seconds - b.work)
      b.work -= seconds
      if (b.work <= 0) {
        finishWork(b)
        progress.built.push({ kind: b.kind, level: b.level })
      }
    }
    // A collector rests while it is being upgraded.
    if (collectorOf(b.kind) && b.level > 0 && producing > 0) {
      const hold = collectorHold(b.level)
      if (b.stored < hold) b.stored = Math.min(hold, b.stored + (collectorRate(b.level) / 3600) * producing)
    }
  }
  if (levelOf(s, 'barracks') > 0) {
    let left = seconds
    while (left > 0 && s.training.length) {
      const job = s.training[0]!
      const used = Math.min(left, job.remaining)
      job.remaining -= used
      left -= used
      if (job.remaining > 1e-9) break
      s.training.shift()
      s.army[job.kind]++
      s.stats.troopsTrained++
      progress.trained++
    }
  }
  if (attacksEnabled(s)) s.nextAttack -= seconds
  return progress
}

export const housingUsed = (s: SaveState) => {
  let sum = s.training.reduce((n, j) => n + TROOPS[j.kind].housing, 0)
  for (const [kind, n] of Object.entries(s.army)) sum += TROOPS[kind as keyof typeof TROOPS].housing * n
  return sum
}
