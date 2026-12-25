import { addDrop, addHero, addUnit, createWorld, FOE, PLAYER, SOLID, FREE, HAZARD, WATER, type Chest, type Room, type World } from './battle'
import { hallLevel } from './economy'
import { heroLoadout, rollItem } from './items'
import { makePuzzle } from './puzzle'
import { createRng, type Rng } from './rng'
import { gearTier, tierAtLevel } from './tiers'
import { fail, OK, type DungeonId, type Result, type SaveState, type TroopKind } from './types'
import { DUNGEONS, dungeonLevel, isBoss, MAX_TIER, mobDamageScale, mobHpScale, troopScale, TROOP_KINDS, TROOPS, type DungeonDef } from './units'

const CELL = 17
export const COMPANION_HOUSING = (hall: number) => 2 + hall
export const DUNGEON_REVIVES = 2

const dungeonIndex = (id: DungeonId) => DUNGEONS.findIndex((d) => d.id === id)

/** A dungeon opens with the hall level and the one before it; a tier with the tier before it. */
export function canEnter(save: SaveState, id: DungeonId, tier: number): Result {
  const index = dungeonIndex(id)
  const def = DUNGEONS[index]!
  if (hallLevel(save) < def.hall) return fail(`Needs Lantern Hall level ${def.hall}.`)
  const before = DUNGEONS[index - 1]
  if (before && save.dungeons[before.id] < 1) return fail(`Clear ${before.name} first.`)
  if (tier < 1 || tier > MAX_TIER) return fail('No such difficulty.')
  if (tier > save.dungeons[id] + 1) return fail('Clear the difficulty before it first.')
  return OK
}

/** Paid each time the boss falls. */
export const bossSigils = (level: number) => 1 + Math.floor(level / 3)

export interface Run { id: DungeonId; tier: number }
/** The easiest open run where an ore lies, or null while there is none. */
export function runForOre(save: SaveState, ore: number): Run | null {
  const runs = DUNGEONS.flatMap((d, i) => Array.from({ length: MAX_TIER }, (_, t) => ({ id: d.id, tier: t + 1, level: dungeonLevel(i, t + 1) })))
  const best = runs.filter((r) => tierAtLevel(r.level) === ore && canEnter(save, r.id, r.tier).ok).sort((a, b) => a.level - b.level)[0]
  return best ? { id: best.id, tier: best.tier } : null
}

export interface Layout {
  w: number
  h: number
  solid: Uint8Array
  rooms: Room[]
  gate: number[]
  /** Free tiles of the corridor joining room i - 1 to its parent. */
  chests: { x: number; y: number; room: number }[]
  /** For each maze where its lanterns stand, and the tiles that keep the way on shut. */
  riddles: { room: number; spots: { x: number; y: number }[]; seal: number[] }[]
}

/** Rooms along a random walk that never crosses itself, plus dead ends with treasure. */
export function generateLayout(def: DungeonDef, rng: Rng): Layout {
  for (;;) {
    const cells = walk(def.rooms + MAZES, rng)
    if (!cells) continue
    const used = new Set(cells.map((c) => `${c.x},${c.y}`))
    const links: [number, number][] = cells.slice(1).map((_, i) => [i, i + 1])
    // The first room is always a plain fight, and no maze leads straight into the next.
    const kinds: Room['kind'][] = cells.map((_, i) => (i === 0 ? 'start' : i === cells.length - 1 ? 'boss' : 'fight'))
    for (const i of rng.shuffle(cells.slice(2, -1).map((_, k) => k + 2))) if (kinds.filter((k) => k === 'maze').length < MAZES && kinds[i - 1] !== 'maze' && kinds[i + 1] !== 'maze') kinds[i] = 'maze'
    if (kinds.filter((k) => k === 'maze').length < MAZES) continue
    // Treasure rooms hang off the fights, never off the boss, so the gate stays the only way in.
    let treasures = 0
    for (const from of rng.shuffle(cells.slice(1, -1).map((_, i) => i + 1))) {
      // Every maze hides a chest of its own.
      if (treasures === 1) break
      const spot = rng.shuffle(DIRS).map(([dx, dy]) => ({ x: cells[from]!.x + dx, y: cells[from]!.y + dy })).find((c) => !used.has(`${c.x},${c.y}`))
      if (!spot) continue
      used.add(`${spot.x},${spot.y}`)
      cells.push(spot)
      kinds.push('treasure')
      links.push([from, cells.length - 1])
      treasures++
    }
    if (!treasures) continue
    return carve(def, cells, kinds, links, rng)
  }
}

const MAZES = 2
/** Paths of a maze are two tiles wide with one tile of wall between them. */
const NODES = 5
const MAZE = NODES * 3 - 1
/** Cuts a maze into solid ground and gives back the middle of its nodes, the deepest dead ends first. */
function cutMaze(room: Room, open: (x: number, y: number, w: number, h: number) => void, rng: Rng): { x: number; y: number }[] {
  const id = (x: number, y: number) => y * NODES + x
  const joined = Array.from({ length: NODES * NODES }, () => new Set<number>())
  const join = (a: number, b: number) => {
    joined[a]!.add(b)
    joined[b]!.add(a)
    const [x, y] = [Math.min(a % NODES, b % NODES), Math.min(Math.floor(a / NODES), Math.floor(b / NODES))]
    const across = a % NODES !== b % NODES
    open(room.x + x * 3 + (across ? 2 : 0), room.y + y * 3 + (across ? 0 : 2), across ? 1 : 2, across ? 2 : 1)
  }
  const around = (n: number) => DIRS.map(([dx, dy]) => [(n % NODES) + dx, Math.floor(n / NODES) + dy] as const).filter(([x, y]) => x >= 0 && y >= 0 && x < NODES && y < NODES).map(([x, y]) => id(x, y))
  for (let y = 0; y < NODES; y++) for (let x = 0; x < NODES; x++) open(room.x + x * 3, room.y + y * 3, 2, 2)
  const middle = (NODES - 1) / 2
  const seen = new Set([id(middle, middle)])
  const trail = [...seen]
  while (trail.length) {
    const here = trail[trail.length - 1]!
    const next = rng.shuffle(around(here).filter((n) => !seen.has(n)))[0]
    if (next === undefined) trail.pop()
    else {
      join(here, next)
      seen.add(next)
      trail.push(next)
    }
  }
  // A few ways round, so that nobody has to walk the same path back all the time.
  for (let i = 0; i < 3; i++) {
    const a = rng.int(0, NODES * NODES - 1)
    const b = rng.pick(around(a))
    if (!joined[a]!.has(b)) join(a, b)
  }
  const far = new Map([[id(middle, middle), 0]])
  for (const n of far.keys()) for (const o of joined[n]!) if (!far.has(o)) far.set(o, far.get(n)! + 1)
  // Not where the ways in are: the middle of each side.
  const doors = [id(middle, 0), id(middle, NODES - 1), id(0, middle), id(NODES - 1, middle)]
  const deep = [...far.keys()].filter((n) => n !== id(middle, middle) && !doors.includes(n)).sort((a, b) => joined[a]!.size - joined[b]!.size || far.get(b)! - far.get(a)!)
  return deep.map((n) => ({ x: room.x + (n % NODES) * 3 + 1, y: room.y + Math.floor(n / NODES) * 3 + 1 }))
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const
function walk(n: number, rng: Rng): { x: number; y: number }[] | null {
  const out = [{ x: 0, y: 0 }]
  while (out.length < n) {
    const last = out[out.length - 1]!
    const options = DIRS.map(([dx, dy]) => ({ x: last.x + dx, y: last.y + dy })).filter((c) => !out.some((o) => o.x === c.x && o.y === c.y))
    if (!options.length) return null
    out.push(rng.pick(options))
  }
  return out
}

function carve(def: DungeonDef, cells: { x: number; y: number }[], kinds: Room['kind'][], links: [number, number][], rng: Rng): Layout {
  const minX = Math.min(...cells.map((c) => c.x))
  const minY = Math.min(...cells.map((c) => c.y))
  const w = (Math.max(...cells.map((c) => c.x)) - minX + 1) * CELL + 2
  const h = (Math.max(...cells.map((c) => c.y)) - minY + 1) * CELL + 2
  const solid = new Uint8Array(w * h).fill(SOLID)
  const rooms = cells.map((c, i): Room => {
    const kind = kinds[i]!
    const rw = kind === 'maze' ? MAZE : kind === 'boss' ? 15 : kind === 'fight' ? rng.int(10, 13) : kind === 'start' ? 9 : 7
    const rh = kind === 'maze' ? MAZE : kind === 'boss' ? 15 : kind === 'fight' ? rng.int(10, 13) : kind === 'start' ? 9 : 7
    return {
      x: (c.x - minX) * CELL + 1 + Math.floor((CELL - rw) / 2), y: (c.y - minY) * CELL + 1 + Math.floor((CELL - rh) / 2),
      w: rw, h: rh, kind, seen: false,
    }
  })
  const fill = (x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) solid[y * w + x] = FREE
  }
  for (const r of rooms) if (r.kind !== 'maze') fill(r.x, r.y, r.x + r.w - 1, r.y + r.h - 1)
  const mid = (r: Room) => ({ x: r.x + Math.floor(r.w / 2), y: r.y + Math.floor(r.h / 2) })
  const gate: number[] = []
  const riddles: Layout['riddles'] = []
  for (const [a, b] of links) {
    const from = mid(rooms[a]!)
    const to = mid(rooms[b]!)
    // A corridor stops at the edge of a maze instead of cutting through it.
    const [ra, r] = [rooms[a]!, rooms[b]!]
    const side = (o: Room, m: { x: number; y: number }, t: { x: number; y: number }) =>
      o.kind !== 'maze' ? m : { x: t.x > m.x ? o.x + o.w : t.x < m.x ? o.x - 1 : m.x, y: t.y > m.y ? o.y + o.h : t.y < m.y ? o.y - 1 : m.y }
    const [p, q] = [side(ra, from, to), side(r, to, from)]
    const flat = from.y === to.y
    fill(Math.min(p.x, q.x) - (flat ? 0 : 1), Math.min(p.y, q.y) - (flat ? 1 : 0), Math.max(p.x, q.x) + (flat ? 0 : 1), Math.max(p.y, q.y) + (flat ? 1 : 0))
    if (ra.kind === 'maze' && r.kind !== 'treasure') riddles.push({ room: a, spots: [], seal: [-1, 0, 1].map((k) => (flat ? (p.y + k) * w + p.x : p.y * w + p.x + k)) })
    if (r.kind !== 'boss') continue
    // The tiles just outside the arena on the side the corridor comes from.
    for (let k = -1; k <= 1; k++) {
      if (from.x < to.x && from.y === to.y) gate.push((to.y + k) * w + r.x - 1)
      else if (from.x > to.x && from.y === to.y) gate.push((to.y + k) * w + r.x + r.w)
      else if (from.y < to.y) gate.push((r.y - 1) * w + to.x + k)
      else gate.push((r.y + r.h) * w + to.x + k)
    }
  }
  // Pillars and hazards keep to the corners of the rooms, so no path is ever cut.
  for (const r of rooms) {
    if (r.kind !== 'fight' && r.kind !== 'boss') continue
    const inset = r.kind === 'boss' ? 3 : 2
    for (const [cx, cy] of [[r.x + inset, r.y + inset], [r.x + r.w - 1 - inset, r.y + inset], [r.x + inset, r.y + r.h - 1 - inset], [r.x + r.w - 1 - inset, r.y + r.h - 1 - inset]] as const) {
      const roll = rng.next()
      if (r.kind === 'boss' ? roll < 0.75 : roll < 0.4) solid[cy * w + cx] = SOLID
      else if (r.kind === 'fight' && roll < 0.85) {
        // Grows towards the corner of the room, away from where people walk.
        const sx = cx < r.x + r.w / 2 ? -1 : 1
        const sy = cy < r.y + r.h / 2 ? -1 : 1
        for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1], roll < 0.62 ? [2, 0] : [0, 2]] as const) solid[(cy + oy * sy) * w + cx + ox * sx] = def.pools === 'lava' ? HAZARD : WATER
      }
    }
  }
  const chests = rooms.flatMap((r, i) => {
    if (r.kind === 'treasure') return [{ x: mid(r).x + 0.5, y: mid(r).y + 0.5, room: i }]
    if (r.kind !== 'maze') return []
    const spots = cutMaze(r, (x, y, cw, ch) => fill(x, y, x + cw - 1, y + ch - 1), rng)
    // Deeper dungeons ask for one lantern more.
    riddles.find((o) => o.room === i)!.spots = spots.slice(1, def.hall > 2 ? 5 : 4)
    return [{ ...spots[0]!, room: i }]
  })
  return { w, h, solid, rooms, gate, chests, riddles }
}

export type Companions = Partial<Record<TroopKind, number>>
/** The part of a wanted party that is in camp and fits. */
export function availableParty(s: SaveState, wanted: Companions): Companions {
  const party: Companions = {}
  let room = COMPANION_HOUSING(hallLevel(s))
  for (const [kind, n] of Object.entries(wanted) as [TroopKind, number][]) {
    const come = Math.min(n, s.army[kind], Math.floor(room / TROOPS[kind].housing))
    if (come <= 0) continue
    party[kind] = come
    room -= come * TROOPS[kind].housing
  }
  return party
}
/** Keeps whoever is chosen and fills the places left with those in camp. */
export function fillParty(s: SaveState, chosen: Companions): Companions {
  const party = availableParty(s, chosen)
  let room = COMPANION_HOUSING(hallLevel(s)) - companionHousing(party)
  for (const kind of TROOP_KINDS) {
    const more = Math.min(s.army[kind] - (party[kind] ?? 0), Math.floor(room / TROOPS[kind].housing))
    if (more <= 0) continue
    party[kind] = (party[kind] ?? 0) + more
    room -= more * TROOPS[kind].housing
  }
  return party
}
export const companionHousing = (c: Companions) =>
  Object.entries(c).reduce((sum, [k, n]) => sum + TROOPS[k as TroopKind].housing * n, 0)

export function createDungeon(save: SaveState, id: DungeonId, tier: number, seed: number, companions: Companions = {}): World {
  const index = dungeonIndex(id)
  const def = DUNGEONS[index]!
  const level = dungeonLevel(index, tier)
  const rng = createRng(seed)
  const layout = generateLayout(def, rng)
  const world = createWorld('dungeon', layout.w, layout.h, rng)
  world.solid = layout.solid
  const puzzles = layout.riddles.map((r, i) => makePuzzle(i % 2 ? 'chain' : 'order', r.room, r.spots, r.seal, rng))
  for (const p of puzzles) for (const tile of p.seal) world.solid[tile] = SOLID
  const start = layout.rooms[0]!
  start.seen = true
  const sx = start.x + start.w / 2
  const sy = start.y + start.h / 2
  addHero(world, heroLoadout(save), sx, sy, DUNGEON_REVIVES)
  // Heroes that deep wear better ore, and the deep knows it.
  const scale = { hp: mobHpScale(level) * 1.05 ** (level - 1), damage: mobDamageScale(level) * 1.028 ** (level - 1), level }
  let bossId = -1
  let fights = 0
  layout.rooms.forEach((room, i) => {
    const spot = () => {
      for (;;) {
        const x = rng.int(room.x + 1, room.x + room.w - 2)
        const y = rng.int(room.y + 1, room.y + room.h - 2)
        if (world.solid[y * world.w + x] === FREE) return { x: x + 0.5, y: y + 0.5 }
      }
    }
    if (room.kind === 'boss') {
      bossId = addUnit(world, def.boss, FOE, 'guard', room.x + room.w / 2, room.y + room.h / 2, { ...scale, asleep: true, room: i }).id
      return
    }
    if (room.kind === 'start') return
    if (room.kind === 'fight') fights++
    const count = room.kind !== 'fight' ? 3 : 4 + Math.min(4, Math.floor(fights / 2) + Math.floor(level / 3)) + (level === 1 ? -1 : rng.int(0, 1))
    const elite = room.kind === 'maze' ? -1 : room.kind === 'treasure' || rng.chance(0.3 + level * 0.03) ? 0 : -1
    for (let n = 0; n < count; n++) {
      // The very first fight has no archers, so new players meet one thing at a time.
      const kind = level === 1 && i === 1 ? 'husk' : rng.pick(def.mobs)
      const p = spot()
      addUnit(world, kind, FOE, 'guard', p.x, p.y, { ...scale, asleep: true, room: i, elite: n === elite })
    }
  })
  for (const [kind, n] of Object.entries(companions) as [TroopKind, number][]) {
    const s = troopScale(save.troopLevels[kind])
    for (let k = 0; k < n; k++) {
      addUnit(world, kind, PLAYER, 'follower', sx + rng.range(-1.5, 1.5), sy + rng.range(-1.5, 1.5), { hp: s, damage: s, level: save.troopLevels[kind] })
    }
  }
  world.dungeon = {
    rooms: layout.rooms, level, gate: layout.gate, gateClosed: false, bossId, portal: null,
    chests: layout.chests.map((c) => ({ x: c.x, y: c.y, open: false, level, rich: true })),
    puzzles,
    known: new Uint8Array(layout.w * layout.h), at: -1,
  }
  world.onDeath = onDeath
  world.onChest = onChest
  return world
}

/** Resources a single ordinary mob is worth at a level. */
const mobValue = (level: number) => 15 * 1.31 ** (level - 1)

function onDeath(world: World, u: { kind: World['units'][number]['kind']; side: number; level: number; elite: boolean; x: number; y: number }) {
  if (u.side !== FOE) return
  const { rng } = world
  const value = mobValue(u.level)
  if (isBoss(u.kind)) {
    world.loot.xp += 60 * 1.22 ** (u.level - 1)
    world.loot.sigils += bossSigils(u.level)
    for (let i = 0; i < 5; i++) addDrop(world, i % 2 ? 'ember' : 'stone', u.x, u.y, Math.round(value * 5))
    addDrop(world, gearTier(tierAtLevel(u.level)).ore, u.x, u.y, 4)
    addDrop(world, 'item', u.x, u.y, 1, rollItem(rng, u.level + 1, { luck: 2 + u.level * 0.3 }))
    addDrop(world, 'item', u.x, u.y, 1, rollItem(rng, u.level + rng.int(0, 1), { luck: 1 }))
    return
  }
  world.loot.xp += (u.elite ? 14 : 5) * 1.22 ** (u.level - 1)
  addDrop(world, rng.chance(0.5) ? 'stone' : 'ember', u.x, u.y, Math.round(value * rng.range(0.8, 1.2) * (u.elite ? 3 : 1)))
  if (rng.chance(u.elite ? 0.5 : 0.05)) addDrop(world, 'item', u.x, u.y, 1, rollItem(rng, u.level + rng.int(-1, 1), { luck: u.elite ? 1 : 0 }))
  if (rng.chance(u.elite ? 1 : 0.1)) addDrop(world, gearTier(tierAtLevel(u.level)).ore, u.x, u.y, u.elite ? 2 : 1)
  if (rng.chance(0.14)) addDrop(world, 'heart', u.x, u.y, 1)
}

function onChest(world: World, c: Chest) {
  const value = Math.round(mobValue(c.level) * 6)
  addDrop(world, 'stone', c.x, c.y + 0.8, value)
  addDrop(world, 'ember', c.x, c.y + 0.8, value)
  addDrop(world, 'item', c.x, c.y + 0.8, 1, rollItem(world.rng, c.level + world.rng.int(0, 1), { luck: 1 }))
  addDrop(world, gearTier(tierAtLevel(c.level)).ore, c.x, c.y + 0.8, 2)
  addDrop(world, 'heart', c.x, c.y + 0.8, 1)
}
