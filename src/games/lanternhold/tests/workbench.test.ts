import { describe, expect, it } from 'vitest'
import { addUnit, addHero, createWorld, FOE, HAZARD, hurtUnit, idleInput, PLAYER, step, WATER, wading, HERO_TAKES } from '../rules/battle'
import { BUILDINGS } from '../rules/buildings'
import { finishDungeon, finishRaid, raidOres } from '../rules/campaign'
import { createDungeon, runForOre } from '../rules/dungeon'
import { build } from '../rules/economy'
import { addToBag, BAG_LIMIT, gearLevel, statList, heroLoadout, ITEM_BASES, itemStats, RARITY_ORDER, rollItem, salvage, salvageOres, salvageValue } from '../rules/items'
import { campaignBase, createRaid } from '../rules/raid'
import { createRng } from '../rules/rng'
import { migrate, parse, serialize } from '../rules/save'
import { newGame } from '../rules/state'
import { GEAR_TIERS, gearTier, MAX_FOUND_TIER, MAX_GEAR_TIER, ORES, tierAtLevel } from '../rules/tiers'
import type { Item, SaveState } from '../rules/types'
import { DUNGEONS, dungeonLevel, MAX_TIER } from '../rules/units'
import { benchLevel, canMake, canRaise, make, makeCost, makePower, raise, raiseCost, RECIPES, sample, SMELT, smelt, smeltFor, smeltMax } from '../rules/workbench'
import { playDungeon } from './bots'

const piece = (o: Partial<Item> & Pick<Item, 'base'>): Item => ({ id: o.base, slot: ITEM_BASES[o.base]!.slot, rarity: 'fine', power: 5, tier: 1, perks: [], ...o })
const wear = (...items: Item[]) => {
  const s = newGame(0)
  for (const i of items) {
    s.hero.bag.push(i)
    s.hero.equipped[i.slot] = i.id
  }
  return s
}
const withBench = (level: number, rich = true): SaveState => {
  const s = newGame(0)
  s.buildings[0]!.level = Math.max(1, level)
  s.buildings.push({ id: s.nextId++, kind: 'workbench', level, x: 0, y: 0, work: null, stored: 0 }, { id: s.nextId++, kind: 'stonevault', level: 5, x: 4, y: 0, work: null, stored: 0 }, { id: s.nextId++, kind: 'embervault', level: 5, x: 8, y: 0, work: null, stored: 0 })
  if (rich) {
    s.resources = { stone: 1e5, ember: 1e5 }
    for (const ore of ORES) s.ores[ore] = 100
  }
  return s
}

describe('tiers', () => {
  it('each one beats the one below, for every weapon and armour', () => {
    for (const base of Object.keys(RECIPES)) for (let tier = 2; tier <= MAX_GEAR_TIER; tier++) {
      const low = heroLoadout(wear(piece({ base, tier: tier - 1 })))
      const high = heroLoadout(wear(piece({ base, tier })))
      const slot = ITEM_BASES[base]!.slot
      if (slot === 'armour') {
        expect(high.maxHp, base).toBeGreaterThan(low.maxHp)
        expect(high.guard, base).toBeGreaterThan(low.guard)
        expect(high.guard, base).toBeLessThan(0.5)
      } else if (slot === 'blade') expect(high.blade.damage, base).toBeGreaterThan(low.blade.damage)
      else expect(high.bow.damage, base).toBeGreaterThan(low.bow.damage)
      expect(itemStats(piece({ base, tier }))).not.toEqual(itemStats(piece({ base, tier: tier - 1 })))
    }
  })
  it('works together with rarity and power', () => {
    const damage = (o: Partial<Item>) => heroLoadout(wear(piece({ base: 'sword', ...o }))).blade.damage
    const all = damage({ tier: 3, rarity: 'runed', power: 8 })
    for (const less of [{ tier: 2, rarity: 'runed', power: 8 }, { tier: 3, rarity: 'fine', power: 8 }, { tier: 3, rarity: 'runed', power: 7 }] as const) expect(damage(less)).toBeLessThan(all)
  })
  it('found gear follows the depth and never is of the last tier', () => {
    const rng = createRng(4)
    const seen = new Map<number, Set<number>>()
    for (let power = 1; power <= 16; power++) for (let i = 0; i < 80; i++) {
      const item = rollItem(rng, power)
      if (item.slot === 'relic') expect(item.tier).toBe(1)
      else seen.set(power, (seen.get(power) ?? new Set()).add(item.tier))
    }
    expect([...seen.get(1)!]).toEqual([1])
    for (const tiers of seen.values()) expect(Math.max(...tiers)).toBeLessThanOrEqual(MAX_FOUND_TIER)
    expect([...seen.get(16)!].sort()).toEqual([MAX_FOUND_TIER - 1, MAX_FOUND_TIER])
  })
})

it('the numbers of a twinned bow count its second arrow, like the battle does', () => {
  const twin = piece({ base: 'shortbow', slot: 'bow', perks: ['multishot'] })
  const of = (i: Item, name: string) => statList(i).find((x) => x.name === name)!.value
  expect(of(twin, 'damage a second')).toBe(2 * of({ ...twin, perks: [] }, 'damage a second'))
  expect(heroLoadout(wear(twin)).bow.count).toBe(2)
})

it('sends the player to the easiest open run for an ore', () => {
  const s = newGame(0)
  expect(runForOre(s, 1)).toEqual({ id: 'mosscrypt', tier: 1 })
  expect(runForOre(s, 2)).toBeNull()
  s.dungeons = { mosscrypt: 3, embermine: 3, rimevault: 3, umbralkeep: 3 }
  s.buildings.find((b) => b.kind === 'hall')!.level = 5
  for (let ore = 1; ore <= 5; ore++) {
    const run = runForOre(s, ore)!
    expect(tierAtLevel(dungeonLevel(DUNGEONS.findIndex((d) => d.id === run.id), run.tier))).toBe(ore)
  }
  expect(runForOre(s, 5)).toEqual({ id: 'rimevault', tier: 3 })
})

describe('what gear is made for', () => {
  const all = (o: Partial<Item>) => gearLevel(wear(piece({ base: 'sword', ...o }), piece({ base: 'shortbow', ...o }), piece({ base: 'mail', ...o })))
  it('matches the runs the simulated heroes win with it', () => {
    expect(gearLevel(newGame(0))).toBe(1)
    // Won all of Rimefell at Dusk (5) and lost all of it at Midnight (7).
    const middle = all({ rarity: 'fine', power: 6, tier: 3 })
    expect(middle).toBeGreaterThanOrEqual(5)
    expect(middle).toBeLessThan(7)
    // Won most of the same run.
    expect(all({ rarity: 'runed', power: 8, tier: 3 })).toBeGreaterThanOrEqual(7)
    expect(all({ rarity: 'runed', power: 12, tier: 4 })).toBeGreaterThanOrEqual(11)
  })
  it('what the bench makes suits the place its ore comes from', () => {
    for (let tier = 1; tier <= 5; tier++) expect(all({ rarity: sample('sword', tier, tier).rarity, power: makePower(tier), tier }), `tier ${tier}`).toBeGreaterThanOrEqual(tier * 2 - 1)
  })
  it('a full bag gives up the weakest piece, not one raised to a rare ore', () => {
    const s = newGame(0)
    s.hero.bag.push(piece({ base: 'sword', id: 'raised', rarity: 'plain', power: 1, tier: 5 }))
    while (s.hero.bag.length < BAG_LIMIT) s.hero.bag.push(piece({ base: 'maul', id: `m${s.hero.bag.length}`, rarity: 'plain', power: 2 }))
    expect(addToBag(s, piece({ base: 'sword', id: 'new', power: 3 }), () => {})!.base).toBe('maul')
    expect(s.hero.bag.some((i) => i.id === 'raised')).toBe(true)
  })
})

describe('in battle', () => {
  const hit = (s: SaveState) => {
    const w = createWorld('dungeon', 20, 20, createRng(1))
    const hero = addHero(w, heroLoadout(s), 10, 10, 2)
    const full = hero.hp
    hurtUnit(w, hero, 50)
    return { lost: full - hero.hp, share: (full - hero.hp) / full }
  }
  it('armour takes damage away, and better ore more of it', () => {
    const bare = hit(newGame(0))
    const low = hit(wear(piece({ base: 'plate' })))
    const high = hit(wear(piece({ base: 'plate', tier: 5 })))
    expect(low.lost).toBeLessThan(bare.lost)
    expect(high.lost).toBeLessThan(low.lost)
    expect(high.share).toBeLessThan(low.share)
  })
  const fight = (blade: string, tier: number, seconds = 1.5) => {
    const w = createWorld('dungeon', 20, 20, createRng(1))
    addHero(w, heroLoadout(wear(piece({ base: blade, tier }))), 10, 10, 2)
    const foe = addUnit(w, 'stoneback', FOE, 'guard', 11.4, 10, { hp: 50, damage: 0, level: 1 })
    for (let i = 0; i < seconds * 60; i++) {
      foe.x = 11.4
      foe.y = 10
      step(w, { ...idleInput(), melee: true, aimX: 15, aimY: 10 })
    }
    return foe.maxHp - foe.hp
  }
  it('a better ore deals more damage to the same foe', () => {
    for (const blade of ['sword', 'glaive', 'cleaver', 'maul', 'knives']) expect(fight(blade, 5), blade).toBeGreaterThan(fight(blade, 1) * 1.3)
  })
  const shoot = (bow: string) => {
    const w = createWorld('dungeon', 30, 20, createRng(1))
    addHero(w, heroLoadout(wear(piece({ base: bow }))), 5, 10, 2)
    const foes = [9.4, 10, 10.6].map((y) => addUnit(w, 'husk', FOE, 'guard', 11, y, { hp: 50, damage: 0, level: 1 }))
    for (let i = 0; i < 60; i++) step(w, { ...idleInput(), ranged: i < 2, aimX: 11, aimY: 10 })
    return { hurt: foes.filter((f) => f.hp < f.maxHp).length, slowed: foes.filter((f) => f.slow > 0).length }
  }
  it('the firepot bursts, the snare bow slows, the short bow does neither', () => {
    expect(shoot('shortbow')).toEqual({ hurt: 1, slowed: 0 })
    expect(shoot('firepot').hurt).toBe(3)
    expect(shoot('snarebow')).toEqual({ hurt: 1, slowed: 1 })
  })
  it('cloak and coat shorten the waits', () => {
    const plain = heroLoadout(wear(piece({ base: 'leather' }), piece({ base: 'nova' })))
    const cloak = heroLoadout(wear(piece({ base: 'cloak' })))
    const coat = heroLoadout(wear(piece({ base: 'lampcoat' }), piece({ base: 'nova' })))
    expect(cloak.rollCooldown).toBeLessThan(plain.rollCooldown)
    expect(coat.potionCooldown).toBeLessThan(plain.potionCooldown)
    expect(coat.special.cooldown).toBeLessThan(plain.special.cooldown)
  })
  it('a burning rune bites even under a hail of fast hits', () => {
    const w = createWorld('dungeon', 20, 20, createRng(1))
    const knives = piece({ base: 'knives', perks: ['burning'] })
    addHero(w, heroLoadout(wear(knives)), 10, 10, 2)
    const foe = addUnit(w, 'stoneback', FOE, 'guard', 11, 10, { hp: 50, damage: 0, level: 1 })
    for (let i = 0; i < 90; i++) step(w, { ...idleInput(), melee: true, aimX: 15, aimY: 10 })
    const damage = heroLoadout(wear(knives)).blade.damage
    const bites = w.events.filter((e) => e.t === 'hit' && !e.hero && e.amount > 0 && e.amount < damage * 0.5)
    expect(foe.burn).toBeGreaterThan(0)
    expect(bites.length).toBeGreaterThanOrEqual(2)
  })
  it('water slows whoever wades, lava burns the hero only', () => {
    const walk = (ground: number) => {
      const w = createWorld('dungeon', 30, 5, createRng(1))
      w.solid.fill(ground)
      const hero = addHero(w, heroLoadout(newGame(0)), 3, 2.5, 2)
      for (let i = 0; i < 60; i++) step(w, { ...idleInput(), mx: 1 })
      const way = hero.x - 3
      // Whoever just arrived cannot be hurt for a moment.
      let lost = 0
      for (let i = 0; i < 180; i++) {
        step(w, idleInput())
        lost = Math.max(lost, hero.maxHp - hero.hp)
      }
      return { way, lost, wet: wading(w, hero) }
    }
    const dry = walk(0)
    const wet = walk(WATER)
    expect(wet.wet).toBe(true)
    expect(wet.way).toBeLessThan(dry.way * 0.8)
    expect(wet.way).toBeGreaterThan(dry.way * 0.4)
    expect(wet.lost).toBe(0)
    // About a sixth of all health each second, for as long as one stands in it.
    const lava = walk(HAZARD)
    expect(lava.lost).toBeGreaterThan(heroLoadout(newGame(0)).maxHp * 0.4 * HERO_TAKES)
  })
  it('each dungeon has its own pools', () => {
    for (const d of DUNGEONS) {
      const kinds = new Set([1, 2, 3, 4].flatMap((seed) => [...createDungeon(newGame(0), d.id, 1, seed).solid]))
      expect([kinds.has(WATER), kinds.has(HAZARD)], d.id).toEqual([d.pools === 'water', d.pools === 'lava'])
    }
  })
})

describe('the Workbench', () => {
  it('is built from the first hall level on and gates tiers and recipes', () => {
    const s = newGame(0)
    expect(canMake(s, 'sword', 1)).toMatchObject({ ok: false, reason: 'Build a Workbench first.' })
    s.resources.stone = 1000
    expect(build(s, 'workbench', 0, 0).ok).toBe(true)
    expect(BUILDINGS.workbench.limit[0]).toBe(1)
    for (let level = 1; level <= 5; level++) {
      const b = withBench(level)
      for (let tier = 1; tier <= MAX_GEAR_TIER; tier++) expect(canMake(b, 'sword', tier).ok, `${level} ${tier}`).toBe(tier <= level)
      for (const [base, from] of Object.entries(RECIPES)) expect(canMake(b, base, 1).ok, base).toBe(from <= level)
    }
  })
  it('knows every weapon and armour there is', () => {
    expect(Object.keys(RECIPES).sort()).toEqual(Object.keys(ITEM_BASES).filter((b) => ITEM_BASES[b]!.slot !== 'relic').sort())
    expect(Math.max(...Object.values(RECIPES))).toBeLessThanOrEqual(BUILDINGS.workbench.maxLevel)
  })
  it('takes exactly the price, and nothing when something is missing', () => {
    const s = withBench(2)
    const cost = makeCost('mail', 2, 2)
    const item = make(s, 'mail', 2, createRng(1)) as Item
    expect(item).toMatchObject({ base: 'mail', tier: 2, power: makePower(2), rarity: 'fine' })
    expect(item.perks).toHaveLength(1)
    expect(s.ores).toMatchObject({ kilnbronze: 100 - cost.kilnbronze!, bogiron: 100 })
    expect(s.resources).toEqual({ stone: 1e5 - cost.stone!, ember: 1e5 - cost.ember! })
    s.ores.kilnbronze = cost.kilnbronze! - 1
    const before = structuredClone(s)
    expect(make(s, 'mail', 2, createRng(1))).toMatch(/1 more Kilnbronze/)
    expect(s).toEqual(before)
  })
  it('does not make anything for a full bag', () => {
    const s = withBench(1)
    while (s.hero.bag.length < BAG_LIMIT) addToBag(s, piece({ base: 'maul', id: `m${s.hero.bag.length}` }), () => {})
    expect(canMake(s, 'sword', 1)).toMatchObject({ ok: false, reason: expect.stringMatching(/bag is full/) })
  })
  it('raises a piece step by step to the last tier and keeps the rest of it', () => {
    const s = withBench(5)
    const item = piece({ base: 'sword', rarity: 'runed', perks: ['crit', 'siege'] })
    s.hero.bag.push(item)
    for (let tier = 2; tier <= MAX_GEAR_TIER; tier++) {
      s.buildings.find((b) => b.kind === 'workbench')!.level = tier - 1
      expect(canRaise(s, item)).toMatchObject({ ok: false, reason: `Needs Workbench level ${tier}.` })
      s.buildings.find((b) => b.kind === 'workbench')!.level = tier
      const cost = raiseCost(item)
      const had = { ...s.ores }
      expect(raise(s, item.id).ok).toBe(true)
      expect(s.ores[gearTier(tier).ore]).toBe(had[gearTier(tier).ore] - cost[gearTier(tier).ore]!)
    }
    expect(item).toMatchObject({ tier: 5, power: 5, rarity: 'runed', perks: ['crit', 'siege'] })
    expect(canRaise(s, item).ok).toBe(false)
    expect(canRaise(s, piece({ base: 'nova' })).ok).toBe(false)
  })
  it('salvage gives ember and ore, but less than went in', () => {
    for (const base of Object.keys(RECIPES)) for (let bench = 1; bench <= 5; bench++) for (let tier = 1; tier <= bench; tier++) {
      const s = withBench(bench)
      const cost = makeCost(base, tier, bench)
      const back = sample(base, tier, bench)
      expect(salvageValue(back)).toBeLessThan(cost.ember!)
      expect(salvageOres(s, back)[gearTier(tier).ore]!).toBeLessThan(cost[gearTier(tier).ore]! / 2)
    }
    // Raising first does not help either, whatever the rarity.
    const s = withBench(5)
    for (const rarity of RARITY_ORDER) for (let tier = 1; tier < MAX_GEAR_TIER; tier++) {
      const item = piece({ base: 'sword', rarity, tier })
      expect(salvageOres(s, { ...item, tier: tier + 1 })[gearTier(tier + 1).ore]!).toBeLessThan(raiseCost(item)[gearTier(tier + 1).ore]!)
    }
  })
  it('making and salvaging over and over only loses', () => {
    const s = withBench(3)
    for (let i = 0; i < 6; i++) {
      const before = structuredClone(s)
      const item = make(s, 'mail', 3, createRng(i)) as Item
      salvage(s, item.id, (n) => (s.resources.ember += n))
      expect(s.ores.rimesteel).toBeLessThan(before.ores.rimesteel)
      expect(s.resources.ember).toBeLessThan(before.resources.ember)
    }
  })
  it('without one salvage gives ember only', () => {
    const s = newGame(0)
    expect(benchLevel(s)).toBe(0)
    expect(salvageOres(s, piece({ base: 'sword' }))).toEqual({})
    expect(salvageOres(withBench(1), piece({ base: 'nova' }))).toEqual({})
  })
})

describe('where ore comes from', () => {
  it('every ore lies somewhere open before the next hall level is needed', () => {
    for (let hall = 1; hall <= 5; hall++) {
      const deep = DUNGEONS.flatMap((d, i) => (d.hall <= hall ? Array.from({ length: MAX_TIER }, (_, t) => tierAtLevel(dungeonLevel(i, t + 1))) : []))
      for (let tier = 1; tier <= hall; tier++) expect([...deep, tierAtLevel(hall * 2 - 1)], `hall ${hall}`).toContain(tier)
    }
    expect(new Set(GEAR_TIERS.map((t) => t.name)).size).toBe(MAX_GEAR_TIER)
  })
  it('a dungeon run brings home its ore, also when it is lost', () => {
    const s = newGame(0)
    s.hero.level = 4
    const world = playDungeon(createDungeon(s, 'mosscrypt', 1, 3))
    const out = finishDungeon(s, 'mosscrypt', 'Mosswood', 1, world)
    expect(out.won).toBe(true)
    expect(out.ores.bogiron).toBeGreaterThanOrEqual(6)
    expect(s.ores.bogiron).toBe(out.ores.bogiron)
    const lost = createDungeon(s, 'embermine', 1, 3)
    lost.loot.ores = { kilnbronze: 3 }
    expect(finishDungeon(s, 'embermine', 'Ember Canyon', 1, lost).won).toBe(false)
    expect(s.ores.kilnbronze).toBe(3)
  })
  it('raids pay for new stars, and beaten camps only a crumb', () => {
    expect(raidOres(1, 2, 0)).toEqual({ bogiron: 6 })
    expect(raidOres(3, 3, 2)).toEqual({ rimesteel: 3 })
    expect(raidOres(5, 3, 3)).toEqual({ lanternsteel: 1 })
    expect(raidOres(5, 0, 0)).toEqual({})
    expect(raidOres(2, 3, null)).toEqual({ kilnbronze: 6 })
    const s = newGame(0)
    const raid = createRaid(s, campaignBase(s, 0), 5)
    for (const o of raid.structures) if (o.side !== PLAYER) o.hp = 0
    const out = finishRaid(s, 0, 'Gravel Ford', 1, raid, 1)
    expect(out.ores.bogiron).toBe(9)
    expect(s.ores.bogiron).toBe(9)
  })
})

describe('saves from before the tiers', () => {
  const old = (goal: number) => {
    const s = JSON.parse(serialize(newGame(0)))
    delete s.ores
    delete s.stats.crafted
    delete s.stats.raised
    s.version = 2
    s.goal = goal
    s.sigils = 9
    s.hero.bag = [1, 4, 7, 16].map((power) => ({ id: `p${power}`, base: 'sword', slot: 'blade', rarity: 'fine', power, perks: ['crit'] }))
    s.hero.bag.push({ id: 'relic', base: 'nova', slot: 'relic', rarity: 'fine', power: 9, perks: [] })
    s.hero.equipped = { blade: 'p16', bow: null, armour: null, relic: 'relic' }
    return s
  }
  it('keep every item, resource and building, and get a tier', () => {
    const before = old(12)
    const s = parse(JSON.stringify(before))
    expect(s.hero.bag.map((i) => i.tier)).toEqual([1, 2, 3, 4, 1])
    expect(s.hero.bag.map((i) => ({ ...i, tier: undefined }))).toEqual(before.hero.bag)
    expect([s.hero.equipped, s.buildings, s.resources, s.sigils]).toEqual([before.hero.equipped, before.buildings, before.resources, 9])
    expect(s.ores).toEqual({ bogiron: 0, kilnbronze: 0, rimesteel: 0, duskglass: 0, lanternsteel: 0 })
    expect([s.stats.crafted, s.stats.raised]).toEqual([0, 0])
  })
  it('stay at the goal they had, and skip none that is new and next', () => {
    const at = (goal: number) => migrate(old(goal)).goal
    expect([0, 3, 4, 5, 8, 9, 10, 14, 15].map(at)).toEqual([0, 3, 4, 7, 10, 11, 13, 17, 18])
  })
  it('the result of an interrupted fight comes along', () => {
    const raw = old(5)
    raw.cut = { title: 'Mosswood, Dusk', won: false, stars: null, destruction: null, stone: 5, ember: 5, overflow: 0, sigils: 0, xp: 1, levels: 0, items: [raw.hero.bag[1]], salvaged: 0, fallen: {} }
    const s = parse(JSON.stringify(raw))
    expect(s.cut!.items[0]!.tier).toBe(2)
    expect(s.cut!.ores).toEqual({})
  })
  it('broken tiers and ores are refused', () => {
    for (const spoil of [(s: SaveState) => (s.hero.bag[0]!.tier = 9), (s: SaveState) => (s.ores.bogiron = -1), (s: SaveState) => (s.ores.bogiron = 1.5)]) {
      const s = newGame(0)
      spoil(s)
      expect(() => parse(JSON.stringify(s))).toThrow()
    }
  })
})

describe('melting ore down', () => {
  it('takes five for one and needs the bench that works the better ore', () => {
    const s = withBench(2)
    expect(smeltMax(s, 2)).toBe(20)
    expect(smelt(s, 2, 20).ok).toBe(true)
    expect(s.ores).toMatchObject({ bogiron: 0, kilnbronze: 120 })
    expect(smelt(s, 2)).toEqual({ ok: false, reason: 'You need 5 more Bogiron.' })
    expect(smelt(s, 3)).toEqual({ ok: false, reason: 'Needs Workbench level 3.' })
    for (const [tier, n] of [[1, 1], [6, 1], [2, 0], [2, -1], [2, 0.5]] as const) expect(smelt(s, tier, n).ok).toBe(false)
    expect(s.ores).toMatchObject({ bogiron: 0, kilnbronze: 120, rimesteel: 100 })
  })
  it('never pays to make pieces only to salvage and melt them', () => {
    for (const base of Object.keys(RECIPES)) for (let tier = 1; tier < MAX_GEAR_TIER; tier++) {
      const s = withBench(5)
      const back = salvageOres(s, sample(base, tier, 5))[gearTier(tier).ore]!
      expect(back / SMELT).toBeLessThan(1)
      expect(makeCost(base, tier, 5)[gearTier(tier).ore]!).toBeGreaterThan(back)
    }
  })
  it('offers for a price only what leaves enough of the lower ore', () => {
    const s = withBench(5)
    const sword = piece({ base: 'sword', tier: 1 })
    Object.assign(s.ores, { bogiron: 33, kilnbronze: 0 })
    expect(smeltFor(s, raiseCost(sword), 2)).toBe(0)
    s.ores.bogiron = 34
    expect(smeltFor(s, raiseCost(sword), 2)).toBe(6)
    expect(smelt(s, 2, 6).ok && raise({ ...s, hero: { ...s.hero, bag: [sword] } }, 'sword').ok).toBe(true)
    expect(smeltFor(s, makeCost('sword', 1, 5), 1)).toBe(0)
  })
  it('a raid report keeps what it paid, and a damaged one is refused', () => {
    const s = newGame(0)
    const raid = createRaid(s, campaignBase(s, 0), 1)
    for (const b of raid.structures) b.hp = 0
    const out = finishRaid(s, 0, 'Gravel Ford', 1, raid, 1)
    expect(s.reports[0]).toMatchObject({ sigils: 2, ores: out.ores })
    expect(parse(serialize(s)).reports).toEqual(s.reports)
    s.reports[0]!.ores = { bogiron: -1 }
    expect(() => parse(serialize(s))).toThrow('damaged')
  })
  it('tells a fall from a flight', () => {
    const title = (lives: number) => {
      const s = newGame(0)
      const world = createDungeon(s, 'mosscrypt', 1, 1)
      world.outcome = 'lost'
      world.control!.lives = lives
      return finishDungeon(s, 'mosscrypt', 'Mosswood', 1, world).title
    }
    expect([title(-1), title(0)]).toEqual(['You fell in Mosswood', 'You fled from Mosswood'])
  })
})
