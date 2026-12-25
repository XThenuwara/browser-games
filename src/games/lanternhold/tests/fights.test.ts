import { expect, it } from 'vitest'
import { hurtUnit, idleInput, SOLID, step, type World } from '../rules/battle'
import { finishDungeon, takeTroops } from '../rules/campaign'
import { createDungeon } from '../rules/dungeon'
import { campaignBase, createDefence, createRaid } from '../rules/raid'
import { newGame } from '../rules/state'

const run = (w: World, seconds: number, input = idleInput()) => {
  for (let i = 0; i < seconds * 60; i++) step(w, input)
}
const arenaOf = (w: World) => w.dungeon!.rooms.find((r) => r.kind === 'boss')!
const bossOf = (w: World) => w.units.find((u) => u.id === w.dungeon!.bossId)!
const put = (u: { x: number; y: number; px: number; py: number }, x: number, y: number) => Object.assign(u, { x, y, px: x, py: y })

it('a rally sends companions and garrison to the pointer', () => {
  const s = newGame(0)
  s.army.footman = 1
  const dungeon = createDungeon(s, 'mosscrypt', 1, 3, { footman: 1 })
  const start = dungeon.dungeon!.rooms[0]!
  s.buildings.push({ id: 90, kind: 'camp', level: 1, x: 2, y: 2, work: null, stored: 0 })
  const defence = createDefence(s, 3, true)
  defence.spawns = [{ at: 999, kind: 'husk', level: 1, x: 1, y: 1 }]
  for (const [w, x, y] of [[dungeon, start.x + 1, start.y + 1], [defence, 3, 30]] as const) {
    const troop = w.units.find((u) => u.kind === 'footman')!
    put(w.hero!, w === dungeon ? start.x + start.w - 1 : w.hero!.x, w === dungeon ? start.y + start.h - 1 : w.hero!.y)
    step(w, { ...idleInput(), rally: true, aimX: x, aimY: y })
    let closest = Infinity
    for (let i = 0; i < 60 * 9; i++) {
      step(w, idleInput())
      closest = Math.min(closest, Math.hypot(troop.x - x, troop.y - y))
    }
    expect(closest, w.mode).toBeLessThan(2.5)
  }
})

it('the gate never locks the boss out of its arena', () => {
  const w = createDungeon(newGame(0), 'mosscrypt', 1, 3)
  const arena = arenaOf(w)
  const boss = bossOf(w)
  // Lured into the start room, and the hero slips past.
  boss.asleep = false
  put(boss, w.hero!.x, w.hero!.y)
  put(w.hero!, arena.x + 2.5, arena.y + arena.h / 2)
  run(w, 0.1)
  expect(w.dungeon!.gateClosed).toBe(true)
  expect(w.dungeon!.gate.every((t) => w.solid[t] === SOLID)).toBe(true)
  expect(boss.x > arena.x && boss.x < arena.x + arena.w && boss.y > arena.y && boss.y < arena.y + arena.h).toBe(true)
})

it('falling for the last time after the boss is dead still wins the run', () => {
  const s = newGame(0)
  takeTroops(s, {})
  const w = createDungeon(s, 'mosscrypt', 1, 3)
  hurtUnit(w, bossOf(w), 1e6)
  run(w, 0.1)
  w.control!.lives = 0
  hurtUnit(w, w.hero!, 1e6)
  expect(w.outcome).toBe('won')
  expect(finishDungeon(s, 'mosscrypt', 'Mosswood', 1, w).won).toBe(true)
  expect(s.dungeons.mosscrypt).toBe(1)
})

it('falling for the last time before that loses it', () => {
  const w = createDungeon(newGame(0), 'mosscrypt', 1, 3)
  w.control!.lives = 0
  hurtUnit(w, w.hero!, 1e6)
  expect(w.outcome).toBe('lost')
})

it('a roll pressed a moment too early still happens, an old press does not', () => {
  for (const [early, rolls] of [[0.1, true], [0.6, false]] as const) {
    const w = createDungeon(newGame(0), 'mosscrypt', 1, 3)
    w.control!.rollCooldown = early
    step(w, { ...idleInput(), roll: true, aimX: w.hero!.x + 1, aimY: w.hero!.y })
    let rolled = false
    for (let i = 0; i < 60; i++) {
      step(w, idleInput())
      rolled ||= w.control!.rollTime > 0
    }
    expect(rolled, `${early}`).toBe(rolls)
  }
})

it('burns end when the hero falls', () => {
  const w = createDungeon(newGame(0), 'mosscrypt', 1, 3)
  Object.assign(w.hero!, { burn: 3, burnDps: 50, slow: 5 })
  hurtUnit(w, w.hero!, 1e6)
  run(w, 5)
  expect(w.hero!.hp).toBeCloseTo(w.hero!.maxHp * 0.7)
})

it('the hero defends from open ground, also with a building right below the hall', () => {
  const s = newGame(0)
  s.buildings = s.buildings.filter((b) => b.kind !== 'hut')
  s.buildings.push({ id: s.nextId++, kind: 'stonevault', level: 1, x: 12, y: 15, work: null, stored: 0 })
  const w = createDefence(s, 3, true)
  const hero = w.hero!
  expect(w.structures[w.occ[Math.floor(hero.y) * w.w + Math.floor(hero.x)]!]).toBeUndefined()
  // Whoever stands up again does so there.
  expect([hero.homeX, hero.homeY]).toEqual([hero.x, hero.y])
})

it('a raid begins with the first blow between hero and guards, and its time only runs from then on', () => {
  const s = newGame(0)
  const w = createRaid(s, campaignBase(s, 0), 3)
  const limit = w.timeLimit
  step(w, { ...idleInput(), melee: true })
  run(w, 5)
  // A swing at nothing starts nothing, but it must come to its end on the screen.
  expect(w.started).toBe(false)
  expect(w.timeLimit - w.time).toBeCloseTo(limit)
  expect(w.time - w.hero!.attackAt).toBeGreaterThan(4)
  hurtUnit(w, w.units.find((u) => u.role === 'guard')!, 1, w.hero)
  expect(w.started).toBe(true)
  const left = w.timeLimit - w.time
  run(w, 2)
  expect(left - (w.timeLimit - w.time)).toBeCloseTo(2)
})
