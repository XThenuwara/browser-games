import { describe, expect, it } from 'vitest'
import { train } from '../rules/army'
import { finishDefence, finishDungeon, finishRaid, takeTroops } from '../rules/campaign'
import { createDungeon } from '../rules/dungeon'
import { advance, build, capacity, collectAll, hallLevel, upgrade } from '../rules/economy'
import { checkGoals, GOALS } from '../rules/goals'
import { equip, isEquipped, itemScore, SLOTS } from '../rules/items'
import { campaignBase, createDefence, createRaid } from '../rules/raid'
import { parse, serialize } from '../rules/save'
import { createRng } from '../rules/rng'
import { newGame } from '../rules/state'
import type { Result, SaveState } from '../rules/types'
import { make } from '../rules/workbench'
import { playDefence, playDungeon, playRaid } from './bots'

const must = (r: Result) => {
  if (!r.ok) throw new Error(r.reason)
}
const wearBest = (s: SaveState) => {
  for (const slot of SLOTS) {
    const best = s.hero.bag.filter((i) => i.slot === slot).sort((a, b) => itemScore(b) - itemScore(a))[0]
    if (best && !isEquipped(s, best)) must(equip(s, best.id))
  }
}

describe('a whole evening from a fresh save', () => {
  it('base, dungeon, loot, army, raid, defence and the next hall level', () => {
    let s = newGame(0)
    // Economy.
    collectAll(s)
    checkGoals(s)
    must(build(s, 'arrow', 9, 12))
    must(build(s, 'stonevault', 6, 14))
    advance(s, 60)
    checkGoals(s)
    expect(s.goal).toBe(2)

    // Dungeon with a boss. A simple bot must manage within three tries.
    let runs = 0
    while (!s.dungeons.mosscrypt && runs < 3) {
      const world = playDungeon(createDungeon(s, 'mosscrypt', 1, 100 + runs++))
      const out = finishDungeon(s, 'mosscrypt', 'Mosswood', 1, world)
      if (out.won) {
        expect(world.dungeon!.gateClosed).toBe(true)
        expect(out.sigils).toBeGreaterThan(0)
        expect(out.items.length).toBeGreaterThan(1)
      }
      wearBest(s)
    }
    expect(s.dungeons.mosscrypt).toBe(1)
    expect(s.hero.level).toBeGreaterThan(1)
    checkGoals(s)
    expect(s.goal).toBe(4)

    // Workbench: a weapon and armour from the ore of the run.
    advance(s, 1800)
    collectAll(s)
    must(build(s, 'workbench', 9, 0))
    advance(s, 30)
    checkGoals(s)
    expect(s.goal).toBe(5)
    expect(s.ores.bogiron).toBeGreaterThanOrEqual(8)
    const sword = make(s, 'sword', 1, createRng(1))
    if (typeof sword === 'string') throw new Error(sword)
    must(equip(s, sword.id))
    checkGoals(s)
    expect(s.goal).toBe(6)

    // Army.
    s = parse(serialize(s))
    advance(s, 1800)
    collectAll(s)
    must(build(s, 'camp', 0, 0))
    must(build(s, 'barracks', 5, 0))
    advance(s, 60)
    checkGoals(s)
    for (let i = 0; i < 7; i++) must(train(s, 'footman'))
    for (let i = 0; i < 5; i++) must(train(s, 'slinger'))
    advance(s, 120)
    expect(s.army).toMatchObject({ footman: 7, slinger: 5 })
    checkGoals(s)
    expect(s.goal).toBe(8)

    // Raid.
    const raid = createRaid(s, campaignBase(s, 0), 5)
    takeTroops(s, s.army)
    expect(s.army.footman).toBe(0)
    playRaid(raid)
    const taken = finishRaid(s, 0, 'Gravel Ford', 1, raid, 1)
    expect(taken.stars).toBeGreaterThan(0)
    expect(taken.stone + taken.ember + taken.overflow).toBeGreaterThan(0)
    expect(s.campaign[0]).toBe(taken.stars)

    // Defence with the hero, called by the beacon.
    const attack = playDefence(createDefence(s, 9, true))
    const held = finishDefence(s, attack, 2)
    expect(s.stats.defencesPlayed).toBe(1)
    expect(s.reports).toHaveLength(2)
    expect(held.won).toBe(held.stars === 0)
    expect(!!held.reward).toBe(held.won)
    checkGoals(s)
    expect(s.goal).toBe(10)

    // Hall 2, paid with the sigil of the boss.
    for (let i = 0; i < 6 && s.resources.stone < 2400; i++) {
      advance(s, 1800)
      collectAll(s)
    }
    expect(capacity(s, 'stone')).toBeGreaterThanOrEqual(2400)
    must(upgrade(s, s.buildings[0]!.id))
    advance(s, 120)
    expect(hallLevel(s)).toBe(2)
    checkGoals(s)
    expect(s.goal).toBe(11)
    expect(GOALS[s.goal]!.text).toMatch(/Kilnbronze/)
  }, 60_000)
})
