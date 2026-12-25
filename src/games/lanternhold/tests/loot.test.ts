import { describe, expect, it } from 'vitest'
import { craft, temper } from '../rules/army'
import { finishDungeon } from '../rules/campaign'
import { bossSigils, createDungeon } from '../rules/dungeon'
import { build, advance, capacity } from '../rules/economy'
import { addToBag, BAG_LIMIT, betterInBag, equip, forgePowerCap, gainXp, heroLoadout, ITEM_BASES, PERKS, RARITIES, RARITY_ORDER, rollItem, rollRarity, salvage, salvageOres, salvageValue, xpForNext } from '../rules/items'
import { createRng } from '../rules/rng'
import { newGame } from '../rules/state'
import { dungeonLevel, DUNGEONS, TIERS } from '../rules/units'

describe('loot', () => {
  it('rolls valid items with as many perks as the rarity gives', () => {
    const rng = createRng(3)
    for (let i = 0; i < 400; i++) {
      const item = rollItem(rng, rng.int(1, 20), { luck: 2 })
      expect(ITEM_BASES[item.base]!.slot).toBe(item.slot)
      expect(item.perks).toHaveLength(RARITIES[item.rarity].perks)
      expect(new Set(item.perks).size).toBe(item.perks.length)
      expect(item.perks.every((p) => PERKS[p].slots.includes(item.slot))).toBe(true)
      expect(item.power).toBeLessThanOrEqual(16)
    }
  })
  it('makes better rarities rarer, luck helps and limits hold', () => {
    const count = (luck: number, best: 'mythic' | 'fine' = 'mythic') => {
      const rng = createRng(9)
      const n = { plain: 0, fine: 0, runed: 0, mythic: 0 }
      for (let i = 0; i < 4000; i++) n[rollRarity(rng, luck, best)]++
      return n
    }
    const normal = count(0)
    expect(RARITY_ORDER.every((r, i) => i === 0 || normal[r] < normal[RARITY_ORDER[i - 1]!])).toBe(true)
    expect(count(3).mythic).toBeGreaterThan(normal.mythic * 2)
    expect(count(3, 'fine')).toMatchObject({ runed: 0, mythic: 0 })
  })
  it('equipment changes the numbers the battle uses', () => {
    const s = newGame(0)
    const before = heroLoadout(s)
    s.hero.bag.push(
      { id: 'a', base: 'maul', slot: 'blade', rarity: 'runed', power: 5, tier: 1, perks: ['siege', 'crit'] },
      { id: 'b', base: 'plate', slot: 'armour', rarity: 'fine', power: 3, tier: 1, perks: ['captain'] },
    )
    expect(equip(s, 'a').ok && equip(s, 'b').ok).toBe(true)
    const after = heroLoadout(s)
    expect(after.blade.damage).toBeGreaterThan(before.blade.damage * 2)
    expect(after.maxHp).toBeGreaterThan(before.maxHp)
    expect([after.siege, after.troopDamage]).toEqual([1.6, 1.2])
  })
  it('salvages, but not what is worn, and a full bag salvages by itself', () => {
    const s = newGame(0)
    let ember = 0
    const add = (n: number) => (ember += n)
    expect(salvage(s, 'start-blade', add).ok).toBe(false)
    const rng = createRng(1)
    while (s.hero.bag.length < BAG_LIMIT) addToBag(s, rollItem(rng, 2), add)
    expect(ember).toBe(0)
    expect(addToBag(s, rollItem(rng, 2), add)).not.toBeNull()
    // The best find of the run stays, junk goes, and nothing that is worn is touched.
    const worn = { ...s.hero.equipped }
    const great = rollItem(rng, 9, { rarity: 'mythic' })
    expect(addToBag(s, great, add)).not.toBe(great)
    expect(s.hero.bag).toContain(great)
    expect(s.hero.bag).toHaveLength(BAG_LIMIT)
    const junk = rollItem(rng, 1, { rarity: 'plain' })
    for (const i of s.hero.bag) if (i.rarity === 'plain' && !Object.values(worn).includes(i.id)) i.power = 5
    expect(addToBag(s, junk, add)).toBe(junk)
    for (const id of Object.values(worn)) if (id) expect(s.hero.bag.some((i) => i.id === id)).toBe(true)
    expect(ember).toBeGreaterThan(0)
    expect(salvage(s, s.hero.bag.at(-1)!.id, add).ok).toBe(true)
  })
  it('the forge crafts up to its rarity and tempers up to its power', () => {
    const s = newGame(0)
    const rng = createRng(4)
    expect(craft(s, 'blade', rng)).toBe('Build a Runeforge first.')
    build(s, 'forge', 0, 0)
    advance(s, 60)
    for (let i = 0; i < 20; i++) {
      s.resources = { stone: 2000, ember: 2000 }
      const item = craft(s, 'relic', rng)
      if (typeof item === 'string') throw new Error(item)
      expect(item.slot).toBe('relic')
      expect(['plain', 'fine']).toContain(item.rarity)
    }
    for (let i = 0; i < 9; i++) {
      s.resources.ember = 2000
      temper(s, 'start-blade')
    }
    expect(s.hero.bag[0]!.power).toBe(forgePowerCap(1))
  })
  it('experience carries over several levels', () => {
    const s = newGame(0)
    expect(gainXp(s, xpForNext(1) + xpForNext(2) + 7)).toBe(2)
    expect([s.hero.level, s.hero.xp]).toEqual([3, 7])
  })
})

it('knows when the bag holds something better than what is worn', () => {
  const s = newGame(0)
  expect(betterInBag(s)).toBe(false)
  s.hero.bag.push({ id: 'new', base: 'sword', slot: 'blade', rarity: 'fine', power: 4, tier: 1, perks: [] })
  expect(betterInBag(s)).toBe(true)
  equip(s, 'new')
  expect(betterInBag(s)).toBe(false)
})

describe('what a run pays', () => {
  it('a full bag: the result tells the ore and the lost ember of the piece that went', () => {
    const s = newGame(0)
    s.buildings.push({ id: s.nextId++, kind: 'workbench', level: 1, x: 0, y: 0, work: null, stored: 0 })
    while (s.hero.bag.length < BAG_LIMIT) s.hero.bag.push({ id: `b${s.hero.bag.length}`, base: 'maul', slot: 'blade', rarity: 'runed', power: 9, tier: 2, perks: [] })
    const junk = { id: 'junk', base: 'sword', slot: 'blade' as const, rarity: 'plain' as const, power: 1, tier: 1, perks: [] }
    const world = createDungeon(s, 'mosscrypt', 1, 4)
    world.loot = { ...world.loot, stone: 0, ember: 0, ores: {}, items: [junk] }
    world.outcome = 'won'
    s.resources.ember = capacity(s, 'ember')
    const before = { ...s.ores }
    const out = finishDungeon(s, 'mosscrypt', 'Mosswood', 1, world)
    expect(out).toMatchObject({ salvaged: 1, ores: salvageOres(s, junk), ember: 0, overflow: salvageValue(junk) })
    expect(s.ores.bogiron - before.bogiron).toBe(out.ores.bogiron)
  })
  it('bosses pay the sigils the Dungeons panel promises', () => {
    const s = newGame(0)
    DUNGEONS.forEach((d, i) => TIERS.forEach((_, t) => {
      const boss = createDungeon(s, d.id, t + 1, 3).units.find((u) => u.boss)!
      expect(bossSigils(boss.level), `${d.id} ${t + 1}`).toBe(bossSigils(dungeonLevel(i, t + 1)))
    }))
  })
})
