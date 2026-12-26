import { heroLoadout, ITEM_BASES, MAX_POWER, SLOTS } from '../rules/items'
import { GOALS } from '../rules/goals'
import { describe, expect, it } from 'vitest'
import { applyAbsence, recallTroops, returnTroops, SHIELD, takeTroops } from '../rules/campaign'
import { BUILDING_KINDS, BUILDINGS, GRID, vaultCap } from '../rules/buildings'
import { createDungeon } from '../rules/dungeon'
import { build } from '../rules/economy'
import { BACKUP_KEY, load, migrate, parse, SAVE_KEY, serialize, store } from '../rules/save'
import { newGame, SAVE_VERSION } from '../rules/state'
import { MAX_GEAR_TIER } from '../rules/tiers'
import { MAX_TIER, TROOP_KINDS } from '../rules/units'

const HOUR = 3600_000

describe('saving', () => {
  it('comes back exactly as it was', () => {
    const s = newGame(1000)
    build(s, 'arrow', 0, 0)
    expect(store(localStorage, s)).toBe(true)
    expect(load(localStorage)).toEqual({ save: s, problem: null })
    // Only time that was played through moves the clock.
    expect(s.savedAt).toBe(1000)
  })
  it('a hold that has reached the top of everything still loads', () => {
    const s = newGame(1000)
    s.buildings = BUILDING_KINDS.flatMap((kind) => Array.from({ length: BUILDINGS[kind].limit.at(-1)! }, () => ({ kind, level: BUILDINGS[kind].maxLevel, x: 0, y: GRID - BUILDINGS[kind].size, work: null, stored: 0 })))
      .map((b) => ({ ...b, id: s.nextId++ }))
    s.resources = { stone: vaultCap(5) * 9, ember: vaultCap(5) * 9 }
    s.goal = GOALS.length
    s.campaign = s.campaign.map(() => 3)
    for (const kind of TROOP_KINDS) s.troopLevels[kind] = 5
    for (const id of Object.keys(s.dungeons) as (keyof typeof s.dungeons)[]) s.dungeons[id] = MAX_TIER
    s.hero.level = 200
    s.hero.bag = Object.entries(ITEM_BASES).map(([base, { slot }]) => ({ id: base, base, slot, rarity: 'mythic', power: MAX_POWER, tier: slot === 'relic' ? 1 : MAX_GEAR_TIER, perks: [] }))
    for (const slot of SLOTS) s.hero.equipped[slot] = s.hero.bag.find((i) => i.slot === slot)!.id
    expect(parse(serialize(s))).toEqual(s)
  })
  it('keeps chosen weapons, and drops the mark where it means nothing', () => {
    const s = newGame(1000)
    s.hero.bag.push({ ...s.hero.bag[0]!, id: 'm', base: 'maul', along: true })
    const odd = JSON.parse(serialize(s)) as { hero: { bag: Record<string, unknown>[] } }
    odd.hero.bag[1]!.along = 'yes'
    odd.hero.bag[2]!.along = true
    expect(parse(JSON.stringify(odd)).hero.bag.map((i) => i.along)).toEqual([undefined, undefined, undefined, true])
  })
  it('an empty storage is a new player, not a problem', () => {
    expect(load(localStorage)).toEqual({ save: null, problem: null })
  })
  it('migrates version 1', () => {
    const { settings: _s, reports: _r, threat: _t, ...rest } = newGame(1000)
    const old = { ...rest, version: 1, volume: 0.25, sigils: 7 }
    const save = parse(JSON.stringify(old))
    expect(save.version).toBe(SAVE_VERSION)
    expect(save.settings.master).toBe(0.25)
    expect([save.sigils, save.threat, save.reports]).toEqual([7, 0, []])
    expect('volume' in save).toBe(false)
  })
  it('refuses saves from the future and keeps broken ones aside', () => {
    expect(() => migrate({ version: SAVE_VERSION + 1 })).toThrow(/newer/)
    for (const bad of ['{oops', '{"version":2,"buildings":[]}', JSON.stringify({ ...newGame(0), resources: { stone: 'x' } })]) {
      localStorage.setItem(SAVE_KEY, bad)
      const result = load(localStorage)
      expect(result.save).toBeNull()
      expect(result.problem).toBeTruthy()
      expect(localStorage.getItem(BACKUP_KEY)).toBe(bad)
    }
  })
  it('refuses what would break a screen later', () => {
    const s = () => JSON.parse(serialize(newGame(0)))
    const bad: Record<string, (o: ReturnType<typeof s>) => void> = {
      'no work field': (o) => delete o.buildings[1].work,
      'level 99': (o) => (o.buildings[1].level = 99),
      'off the map': (o) => (o.buildings[1].x = 500),
      'two halls': (o) => o.buildings.push({ ...o.buildings[0], id: 50, x: 0, y: 0 }),
      'army text': (o) => (o.army.footman = 'x'),
      'unknown perk': (o) => (o.hero.bag[0].perks = ['nope']),
      'no experience': (o) => delete o.hero.xp,
    }
    expect(parse(serialize(newGame(0)))).toEqual(newGame(0))
    for (const [name, change] of Object.entries(bad)) {
      const o = s()
      change(o)
      expect(() => parse(JSON.stringify(o)), name).toThrow()
    }
  })
  it('puts small slips right instead of refusing the hold', () => {
    const s = newGame(0)
    s.nextId = 1
    s.hero.equipped.blade = 'start-bow'
    s.hero.bag.push({ ...s.hero.bag[2]! })
    const back = parse(serialize(s))
    expect(back.nextId).toBe(Math.max(...back.buildings.map((b) => b.id)) + 1)
    expect(back.hero.equipped).toEqual({ blade: null, bow: 'start-bow', armour: 'start-armour', relic: null })
    expect(back.hero.bag.map((i) => i.id)).toEqual(['start-blade', 'start-bow', 'start-armour'])
    expect(Object.values(heroLoadout(back).blade).some(Number.isNaN)).toBe(false)
  })
  it('leaves a save from a newer version alone', () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...newGame(0), version: SAVE_VERSION + 1 }))
    localStorage.setItem(BACKUP_KEY, 'older copy')
    expect(load(localStorage)).toMatchObject({ save: null, newer: true })
    expect(localStorage.getItem(BACKUP_KEY)).toBe('older copy')
  })
  it('survives a storage that refuses to write', () => {
    const full = { setItem: () => { throw new Error('quota') } }
    expect(store(full, newGame(0))).toBe(false)
  })
})

describe('coming back', () => {
  it('troops of an interrupted battle are home again, those of a finished one only once', () => {
    const s = newGame(0)
    s.army.footman = 5
    takeTroops(s, { footman: 2 })
    const reloaded = parse(serialize(s))
    expect(reloaded.army.footman).toBe(3)
    recallTroops(reloaded)
    recallTroops(reloaded)
    expect(reloaded.army.footman).toBe(5)

    returnTroops(s, createDungeon(s, 'mosscrypt', 1, 1, { footman: 2 }))
    recallTroops(s)
    expect(s.army.footman).toBe(5)
  })
  it('loads saves from before troops were tracked in battle', () => {
    const { marching: _m, ...old } = newGame(0)
    expect(parse(JSON.stringify(old)).marching.footman).toBe(0)
  })
  it('finishes work and fills collectors', () => {
    const s = newGame(0)
    build(s, 'arrow', 0, 0)
    const back = parse(serialize(s))
    const away = applyAbsence(back, HOUR)
    expect(away).toMatchObject({ seconds: 3600, built: 1, attack: null })
    expect(back.buildings.at(-1)).toMatchObject({ kind: 'arrow', level: 1, work: null })
    expect(back.buildings.find((b) => b.kind === 'quarry')!.stored).toBe(900)
    expect(back.savedAt).toBe(HOUR)
    // Loading again at once gives nothing twice.
    expect(applyAbsence(back, HOUR).seconds).toBe(0)
  })
  it('a clock set back changes nothing', () => {
    const s = newGame(HOUR)
    build(s, 'arrow', 0, 0)
    applyAbsence(s, 0)
    expect(s.buildings.at(-1)!.work).toBe(10)
  })
  it('raiders attack at most once per absence and then leave time to rebuild', () => {
    const s = newGame(0)
    s.stats.dungeonsCleared = 1
    const away = applyAbsence(s, HOUR * 24, 11)
    expect(away.attack).not.toBeNull()
    expect(s.stats.defencesPlayed).toBe(1)
    expect(s.reports).toHaveLength(1)
    expect(s.reports[0]).toMatchObject({ type: 'defence', heroPresent: false })
    expect(s.nextAttack).toBe(SHIELD)
    expect(s.resources.stone).toBeGreaterThan(0)
  })
  it('refuses a building without a proper number, which would leave every later one without', () => {
    for (const id of [undefined, null, '5', 1.5, -1]) {
      const s = newGame(0)
      s.buildings.at(-1)!.id = id as never
      expect(() => parse(serialize(s)), String(id)).toThrow('save is damaged')
    }
  })
  it('the log keeps what a defence was paid, and a damaged entry costs nobody the hold', () => {
    const s = newGame(0)
    s.stats.dungeonsCleared = 1
    const { attack } = applyAbsence(s, HOUR * 24, 11)
    expect(s.reports[0]!.reward).toEqual(attack!.reward)
    s.reports[0]!.reward = { stone: 300, ember: 250 }
    expect(parse(serialize(s)).reports[0]!.reward).toEqual({ stone: 300, ember: 250 })
    for (const wrong of [null, 5, {}, { stone: 'many', ember: 1 }]) {
      s.reports[0]!.reward = wrong as never
      const back = parse(serialize(s))
      expect(back.reports).toHaveLength(1)
      expect(back.reports[0]).not.toHaveProperty('reward')
    }
  })
})

it('a file with a broken list is refused instead of breaking the screens', () => {
  for (const wrong of [{ campaign: null }, { campaign: [1] }, { training: [{ kind: 'dragon', remaining: 1 }] }, { reports: {} }]) {
    expect(() => parse(JSON.stringify({ ...newGame(0), ...wrong }))).toThrow('damaged')
  }
})
