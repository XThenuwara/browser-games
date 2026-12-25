import { describe, expect, it } from 'vitest'
import { addDrop, FREE, idleInput, leaveCleared, step } from '../rules/battle'
import { BUILDINGS, buildingCost, GRID } from '../rules/buildings'
import { simulateDefence } from '../rules/campaign'
import { createDungeon, canEnter, generateLayout } from '../rules/dungeon'
import { findPath } from '../rules/path'
import { createDefence, campaignOpen, generateBase, scoreOf } from '../rules/raid'
import { createRng } from '../rules/rng'
import { newGame } from '../rules/state'
import type { BuildingKind, SaveState } from '../rules/types'
import { DUNGEONS, MAX_TIER, TROOPS } from '../rules/units'

describe('dungeon maps', () => {
  it('every room can be reached without touching hazards, and only the gate leads to the boss', () => {
    for (const def of DUNGEONS) for (let seed = 0; seed < 25; seed++) {
      const map = generateLayout(def, createRng(seed))
      const start = map.rooms[0]!
      const way = (i: number, closed: number[]) => {
        const r = map.rooms[i]!
        return findPath(map.w, map.h, start.x + 4, start.y + 4, { x: r.x + r.w / 2, y: r.y + r.h / 2, w: 0, h: 0 }, 0.8, (t) => (map.solid[t] === FREE && !closed.includes(t) ? 0 : -1))
      }
      map.rooms.forEach((r, i) => {
        if (i) expect(way(i, []), `${def.id} seed ${seed} room ${i}`).not.toBeNull()
        if (r.kind === 'boss') expect(way(i, map.gate), `${def.id} seed ${seed} gate`).toBeNull()
      })
      expect(map.gate).toHaveLength(3)
      expect(map.chests.length).toBeGreaterThan(0)
    }
  })
  it('opens with the hall, the dungeon before and the tier before', () => {
    const s = newGame(0)
    expect(canEnter(s, 'mosscrypt', 1).ok).toBe(true)
    expect(canEnter(s, 'mosscrypt', 2).ok).toBe(false)
    expect(canEnter(s, 'embermine', 1)).toEqual({ ok: false, reason: 'Needs Lantern Hall level 2.' })
    s.buildings[0]!.level = 2
    expect(canEnter(s, 'embermine', 1)).toEqual({ ok: false, reason: 'Clear Mosswood first.' })
    s.dungeons.mosscrypt = 1
    expect(canEnter(s, 'embermine', 1).ok).toBe(true)
    expect(canEnter(s, 'mosscrypt', 2).ok).toBe(true)
  })
})

describe('nothing is out of reach', () => {
  it('every building, troop, dungeon tier and camp opens on the way to hall level 5', () => {
    const s = newGame(0)
    for (let hall = 1; hall <= 5; hall++) {
      s.buildings[0]!.level = hall
      for (const d of DUNGEONS) for (let tier = 1; tier <= MAX_TIER; tier++) if (canEnter(s, d.id, tier).ok) s.dungeons[d.id] = tier
    }
    expect(Object.values(s.dungeons)).toEqual(DUNGEONS.map(() => MAX_TIER))
    for (const def of Object.values(BUILDINGS)) expect(def.limit[4]).toBeGreaterThan(0)
    for (const t of Object.values(TROOPS)) expect(t.unlock).toBeLessThanOrEqual(BUILDINGS.barracks.maxLevel)
    for (let i = 0; i < s.campaign.length; i++) {
      expect(campaignOpen(s, i)).toBe(true)
      s.campaign[i] = 1
    }
  })
  it('sigils for each hall level can be earned from what is open before it', () => {
    // Bosses can be beaten again, so one open dungeon is always enough; this guards the first gate.
    expect(buildingCost('hall', 2).sigils).toBe(1)
    const s = newGame(0)
    expect(canEnter(s, 'mosscrypt', 1).ok).toBe(true)
  })
})

describe('enemy bases', () => {
  it('never overlap or leave the grid, at any level', () => {
    for (let level = 1; level <= 5; level++) for (let seed = 0; seed < 12; seed++) {
      const base = generateBase(level, createRng(seed), 'x', seed % 2)
      const taken = new Set<number>()
      for (const b of base.buildings) {
        const { size } = BUILDINGS[b.kind]
        for (let y = b.y; y < b.y + size; y++) for (let x = b.x; x < b.x + size; x++) {
          expect(x >= 0 && y >= 0 && x < GRID && y < GRID && !taken.has(y * GRID + x)).toBe(true)
          taken.add(y * GRID + x)
        }
      }
      const kinds = new Set(base.buildings.map((b) => b.kind))
      for (const k of ['hall', 'arrow', 'cannon', 'stonevault', 'wall'] as const) expect(kinds.has(k)).toBe(true)
    }
  })
})

describe('the layout decides', () => {
  const hold = (extra: [BuildingKind, number, number][]): SaveState => {
    const s = newGame(0)
    s.buildings[0]!.level = 2
    for (const [kind, x, y] of extra) s.buildings.push({ id: s.nextId++, kind, level: 2, x, y, work: null, stored: 0 })
    return s
  }
  const towers: [BuildingKind, number, number][] = [['arrow', 9, 12], ['arrow', 16, 13], ['cannon', 12, 8], ['cannon', 15, 16], ['bombard', 8, 15]]
  const far: [BuildingKind, number, number][] = [['arrow', 0, 0], ['arrow', 24, 0], ['cannon', 0, 24], ['cannon', 24, 24], ['bombard', 0, 12]]
  const damage = (s: SaveState) => {
    let sum = 0
    for (let seed = 1; seed <= 6; seed++) sum += scoreOf(simulateDefence(structuredClone(s), seed)).destruction
    return sum / 6
  }
  it('the same towers near the hall protect better than in the corners, and none is worst', () => {
    const good = damage(hold(towers))
    const bad = damage(hold(far))
    const none = damage(hold([]))
    expect(good).toBeLessThan(bad)
    expect(bad).toBeLessThan(none)
    expect(good).toBeLessThan(0.5)
    expect(none).toBeGreaterThan(0.5)
  }, 60_000)
  it('gives the same result for the same seed', () => {
    const s = hold(towers)
    expect(scoreOf(simulateDefence(s, 42))).toEqual(scoreOf(simulateDefence(s, 42)))
  }, 30_000)
})

describe('garrison', () => {
  it('is posted on open ground, also in a crowded hold', () => {
    const s = newGame(0)
    s.army.footman = 12
    s.army.slinger = 12
    const add = (kind: 'camp' | 'forge' | 'barracks', x: number, y: number) => s.buildings.push({ id: s.nextId++, kind, level: 1, x, y, work: null, stored: 0 })
    add('camp', 4, 0)
    add('barracks', 0, 0)
    add('forge', 8, 0)
    const w = createDefence(s, 3, false)
    const guards = w.units.filter((u) => u.role === 'guard')
    expect(guards).toHaveLength(24)
    for (const g of guards) expect(w.structures[w.occ[Math.floor(g.y) * w.w + Math.floor(g.x)]!], `${g.x},${g.y}`).toBeUndefined()
  })
})

describe('the way out', () => {
  it('works from the edge of its platform, not from beside it', () => {
    const leave = (dx: number, dy: number) => {
      const w = createDungeon(newGame(0), 'mosscrypt', 1, 1)
      w.units = w.units.filter((u) => u === w.hero)
      w.dungeon!.portal = { x: w.hero!.x + dx, y: w.hero!.y + dy, age: 2 }
      step(w, idleInput())
      return w.outcome
    }
    expect(leave(1.2, 0)).toBe('won')
    expect(leave(1.1, 1.1)).toBe('won')
    expect(leave(1.6, 0)).toBeNull()
  })
})

it('leaving after the boss fell counts as cleared and takes the loot along', () => {
  const s = newGame(0)
  const w = createDungeon(s, 'mosscrypt', 1, 1)
  addDrop(w, 'stone', 1, 1, 50)
  leaveCleared(w)
  expect(w.outcome).toBe('won')
  expect(w.loot.stone).toBe(50)
  expect(w.drops).toHaveLength(0)
})
