import { describe, expect, it } from 'vitest'
import { canTemper, craft, craftCost, dismiss, drill, drillCost, temper, temperCost, trainingCost } from '../rules/army'
import { BUILDINGS, hallCap, vaultCap } from '../rules/buildings'
import { canEnter } from '../rules/dungeon'
import { BAG_LIMIT, forgePowerCap, MAX_POWER } from '../rules/items'
import { createRng } from '../rules/rng'
import { newGame } from '../rules/state'
import type { Item, SaveState } from '../rules/types'
import { MAX_TIER, TROOP_KINDS, TROOPS } from '../rules/units'
import { makeCost, RECIPES } from '../rules/workbench'

const blade = (id: string, power = 2): Item => ({ id, base: 'maul', slot: 'blade', rarity: 'mythic', power, tier: 1, perks: [] })
function grown(level: number): SaveState {
  const s = newGame(0)
  for (const kind of ['barracks', 'forge'] as const) s.buildings.push({ id: s.nextId++, kind, level, x: 0, y: kind === 'forge' ? 4 : 0, work: null, stored: 0 })
  s.resources = { stone: 1e6, ember: 1e6 }
  return s
}

describe('limits', () => {
  it('drills, troops, gear and tempers can all be paid from full vaults', () => {
    for (let level = 1; level <= 5; level++) {
      const s = grown(level)
      const room = hallCap(level) + BUILDINGS.embervault.limit[level - 1]! * vaultCap(level)
      const ember = [craftCost(level).ember!, temperCost(blade('a', forgePowerCap(level) - 1)).ember!]
      for (const kind of TROOP_KINDS.filter((k) => TROOPS[k].unlock <= level)) {
        if (level > 1) {
          s.troopLevels[kind] = level - 1
          ember.push(drillCost(s, kind).ember!)
        }
        s.troopLevels[kind] = level
        ember.push(trainingCost(s, kind).ember!)
      }
      for (const [base, bench] of Object.entries(RECIPES)) if (bench <= level) ember.push(makeCost(base, level, level).ember!)
      expect(Math.max(...ember), `level ${level}`).toBeLessThanOrEqual(room)
    }
  })

  it('a forge with a full bag takes no payment and loses no piece', () => {
    const s = grown(5)
    while (s.hero.bag.length < BAG_LIMIT) s.hero.bag.push(blade(`m${s.hero.bag.length}`))
    const before = structuredClone(s)
    expect(craft(s, 'bow', createRng(1))).toMatch(/bag is full/)
    expect(s).toEqual(before)
  })

  it('tempering ends at the highest power and then costs nothing', () => {
    const s = grown(5)
    s.hero.bag.push(blade('top', MAX_POWER - 1))
    expect(temper(s, 'top').ok).toBe(true)
    const left = s.resources.ember
    expect(canTemper(s, s.hero.bag.at(-1)!)).toEqual({ ok: false, reason: 'This item cannot get any stronger.' })
    expect(temper(s, 'top').ok).toBe(false)
    expect(temper(s, 'nobody')).toEqual({ ok: false, reason: 'That item is gone.' })
    expect(s.resources.ember).toBe(left)
  })

  it('drills stop at the barracks and at level 5', () => {
    const s = grown(2)
    expect(drill(s, 'footman').ok).toBe(true)
    expect(drill(s, 'footman')).toEqual({ ok: false, reason: 'Needs Barracks level 3.' })
    s.buildings.find((b) => b.kind === 'barracks')!.level = 5
    for (let i = 0; i < 3; i++) expect(drill(s, 'footman').ok).toBe(true)
    const left = s.resources.ember
    expect(drill(s, 'footman')).toEqual({ ok: false, reason: 'Fully drilled.' })
    expect(s.resources.ember).toBe(left)
  })

  it('nobody can be dismissed who is not there', () => {
    const s = grown(1)
    s.army.footman = 1
    expect(dismiss(s, 'footman').ok).toBe(true)
    expect(dismiss(s, 'footman').ok).toBe(false)
    expect(s.army.footman).toBe(0)
  })

  it('difficulties open one after the other', () => {
    const s = newGame(0)
    expect(canEnter(s, 'mosscrypt', 1).ok).toBe(true)
    expect(canEnter(s, 'mosscrypt', 2)).toEqual({ ok: false, reason: 'Clear the difficulty before it first.' })
    s.dungeons.mosscrypt = 1
    expect(canEnter(s, 'mosscrypt', 2).ok).toBe(true)
    expect(canEnter(s, 'mosscrypt', 3).ok).toBe(false)
    s.dungeons.mosscrypt = MAX_TIER
    expect(canEnter(s, 'mosscrypt', MAX_TIER + 1).ok).toBe(false)
  })
})
