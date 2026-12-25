import { describe, expect, it } from 'vitest'
import { canTrain, cancelTraining, drill, train } from '../rules/army'
import { BUILDING_KINDS, BUILDINGS, buildingCost, buildingTime, collectorHold, collectorRate, hallCap, vaultCap } from '../rules/buildings'
import {
  addResource, advance, build, cancelWork, canPlaceAt, canUpgrade, capacity, collect, collectAll, hallLevel, housingMax, housingUsed, hurry, hurryCost, missing, move, totalBuilders, upgrade, upgradeWalls, wallPlan, wallRow, moveRow,
} from '../rules/economy'
import { checkGoals } from '../rules/goals'
import { newGame } from '../rules/state'
import type { SaveState } from '../rules/types'

const rich = () => {
  const s = newGame(0)
  s.resources = { stone: 2000, ember: 2000 }
  return s
}
const find = (s: ReturnType<typeof newGame>, kind: string) => s.buildings.find((b) => b.kind === kind)!

describe('resources and caps', () => {
  it('never holds more than the hall and vaults allow', () => {
    const s = newGame(0)
    expect(capacity(s, 'stone')).toBe(hallCap(1))
    const room = hallCap(1) - s.resources.stone
    expect(addResource(s, 'stone', 99999)).toBe(room)
    expect(s.resources.stone).toBe(hallCap(1))
    expect(addResource(s, 'stone', 5)).toBe(0)
  })
  it('collectors fill at their rate and stop when full', () => {
    const s = newGame(0)
    const quarry = find(s, 'quarry')
    quarry.stored = 0
    advance(s, 60)
    expect(quarry.stored).toBeCloseTo(collectorRate(1) / 60)
    advance(s, 3600 * 50)
    expect(quarry.stored).toBe(collectorHold(1))
  })
  it('leaves what does not fit in the collector', () => {
    const s = newGame(0)
    const quarry = find(s, 'quarry')
    s.resources.stone = capacity(s, 'stone') - 100
    expect(collect(s, quarry.id)).toBe(100)
    expect(quarry.stored).toBe(200)
    expect(collectAll(s)).toEqual({ stone: 0, ember: 300 })
  })
  it('a vault under construction adds nothing until it is done', () => {
    const s = rich()
    expect(build(s, 'stonevault', 0, 0).ok).toBe(true)
    expect(capacity(s, 'stone')).toBe(hallCap(1))
    advance(s, buildingTime('stonevault', 1))
    expect(capacity(s, 'stone')).toBe(hallCap(1) + vaultCap(1))
  })
  it('every cost can be saved up at the hall level that allows it', () => {
    for (const kind of BUILDING_KINDS) for (let level = 1; level <= BUILDINGS[kind].maxLevel; level++) {
      const hall = kind === 'hall' ? level - 1 : Math.max(level, BUILDINGS[kind].limit.findIndex((n) => n > 0) + 1)
      if (hall < 1) continue
      // Vaults themselves must fit without counting on vaults of the same level.
      const vault = kind === 'stonevault' || kind === 'embervault' ? hall - 1 : hall
      const cap = hallCap(hall) + BUILDINGS.stonevault.limit[hall - 1]! * (vault ? vaultCap(vault) : 0)
      const cost = buildingCost(kind, level)
      expect(Math.max(cost.stone ?? 0, cost.ember ?? 0), `${kind} ${level}`).toBeLessThanOrEqual(cap)
    }
  })
})

describe('building and upgrading', () => {
  it('refuses overlap, the edge and too many of a kind', () => {
    const s = rich()
    expect(build(s, 'arrow', 11, 11).ok).toBe(false)
    expect(canPlaceAt(s, 'arrow', 25, 0)).toBe(false)
    expect(build(s, 'arrow', 0, 0).ok).toBe(true)
    expect(build(s, 'arrow', 3, 3)).toEqual({ ok: false, reason: 'Needs Lantern Hall level 2.' })
    expect(build(s, 'bombard', 3, 3)).toEqual({ ok: false, reason: 'Needs Lantern Hall level 2.' })
  })
  it('charges the price once and only when it works', () => {
    const s = rich()
    build(s, 'arrow', 11, 11)
    expect(s.resources.stone).toBe(2000)
    build(s, 'arrow', 0, 0)
    expect(s.resources.stone).toBe(2000 - buildingCost('arrow', 1).stone!)
  })
  it('needs a free builder, and walls do not', () => {
    const s = rich()
    expect(totalBuilders(s)).toBe(2)
    expect(build(s, 'arrow', 0, 0).ok).toBe(true)
    expect(build(s, 'cannon', 3, 0).ok).toBe(true)
    expect(build(s, 'camp', 6, 0)).toEqual({ ok: false, reason: 'All builders are busy.' })
    expect(build(s, 'wall', 6, 0).ok).toBe(true)
    expect(s.buildings.at(-1)!.level).toBe(1)
  })
  it('the hall level gates the others, and the hall needs sigils', () => {
    const s = rich()
    const quarry = find(s, 'quarry')
    expect(canUpgrade(s, quarry)).toEqual({ ok: false, reason: 'Needs Lantern Hall level 2.' })
    build(s, 'stonevault', 0, 0)
    advance(s, 60)
    s.resources.stone = 4000
    expect(canUpgrade(s, find(s, 'hall'))).toEqual({ ok: false, reason: 'You need 1 more sigil.' })
    s.sigils = 1
    expect(upgrade(s, find(s, 'hall').id).ok).toBe(true)
    expect(hallLevel(s)).toBe(1)
    advance(s, buildingTime('hall', 2))
    expect(hallLevel(s)).toBe(2)
    expect(upgrade(s, quarry.id).ok).toBe(true)
    expect(canUpgrade(s, quarry)).toEqual({ ok: false, reason: 'Already being upgraded.' })
  })
  it('a price names everything that is short at once', () => {
    const s = rich()
    s.resources = { stone: 0, ember: 5 }
    expect(missing(s, { stone: 10 })).toEqual({ ok: false, reason: 'You need 10 more stone.' })
    expect(missing(s, { stone: 10, ember: 7, bogiron: 3 })).toEqual({ ok: false, reason: 'You need 10 more stone, 2 more ember and 3 more Bogiron.' })
    // More than the vaults can ever hold is said first: gathering would not help.
    expect(missing(s, { stone: 10, ember: 1e9 })).toEqual({ ok: false, reason: 'Your ember storage is too small. Build or upgrade a vault.' })
  })
  it('moves buildings, but not onto others', () => {
    const s = newGame(0)
    const hut = find(s, 'hut')
    expect(move(s, hut.id, 13, 17).ok).toBe(true)
    expect(move(s, hut.id, 12, 12).ok).toBe(false)
    expect([hut.x, hut.y]).toEqual([13, 17])
  })
  it('hurries work for sigils', () => {
    const s = rich()
    build(s, 'arrow', 0, 0)
    const tower = find(s, 'arrow')
    expect(hurry(s, tower.id).ok).toBe(false)
    s.sigils = 1
    expect(hurry(s, tower.id).ok).toBe(true)
    expect([tower.level, tower.work, s.sigils]).toEqual([1, null, 0])
    expect(hurryCost(601)).toBe(2)
  })
  it('upgrades walls together until the stone runs out', () => {
    const s = rich()
    for (let i = 0; i < 10; i++) build(s, 'wall', i, 0)
    find(s, 'hall').level = 2
    s.resources.stone = buildingCost('wall', 2).stone! * 4 + 1
    // What the button promises is what happens.
    expect(wallPlan(s, 1)).toEqual({ all: 10, n: 4, cost: { stone: buildingCost('wall', 2).stone! * 4 } })
    expect(upgradeWalls(s, 1)).toBe(4)
    expect(wallPlan(s, 2)).toMatchObject({ all: 4, n: 0 })
    expect(s.buildings.filter((b) => b.kind === 'wall' && b.level === 2)).toHaveLength(4)
  })
})

describe('time away', () => {
  const setup = () => {
    const s = rich()
    s.stats.dungeonsCleared = 1
    build(s, 'camp', 0, 0)
    build(s, 'barracks', 5, 0)
    advance(s, 60)
    s.resources.ember = 2000
    find(s, 'hall').level = 2
    for (let i = 0; i < 5; i++) expect(train(s, 'footman').ok).toBe(true)
    train(s, 'slinger')
    upgrade(s, find(s, 'quarry').id)
    return s
  }
  it('one long absence equals many small ticks', () => {
    const a = setup()
    const b = structuredClone(a)
    advance(a, 500)
    for (let i = 0; i < 5000; i++) advance(b, 0.1)
    expect(find(b, 'quarry').level).toBe(2)
    expect(a.army).toEqual(b.army)
    expect(a.training).toEqual(b.training)
    expect(find(a, 'quarry').stored).toBeCloseTo(find(b, 'quarry').stored, 3)
    expect(a.nextAttack).toBeCloseTo(b.nextAttack, 3)
  })
  it('a collector rests during its upgrade and then works at the new rate', () => {
    const s = setup()
    const quarry = find(s, 'quarry')
    quarry.stored = 0
    const time = quarry.work!
    advance(s, time)
    expect(quarry.stored).toBe(0)
    advance(s, 60)
    expect(quarry.stored).toBeCloseTo(collectorRate(2) / 60)
  })
  it('trains one after the other', () => {
    const s = setup()
    advance(s, 12)
    expect(s.army.footman).toBe(2)
    expect(s.training).toHaveLength(4)
    expect(s.training[0]!.remaining).toBeCloseTo(3)
  })
  it('ignores zero, negative and broken time', () => {
    const s = setup()
    const before = JSON.stringify(s)
    for (const t of [0, -50, NaN]) advance(s, t)
    expect(JSON.stringify(s)).toBe(before)
  })
})

describe('army', () => {
  it('needs barracks, camp, room and the right level', () => {
    const s = rich()
    expect(canTrain(s, 'footman')).toEqual({ ok: false, reason: 'Build a Barracks first.' })
    build(s, 'barracks', 0, 0)
    advance(s, 60)
    expect(canTrain(s, 'footman')).toEqual({ ok: false, reason: 'Build a Muster Camp first.' })
    build(s, 'camp', 4, 0)
    advance(s, 60)
    expect(canTrain(s, 'bulwark')).toEqual({ ok: false, reason: 'Needs Barracks level 3.' })
    for (let i = 0; i < housingMax(s); i++) expect(train(s, 'footman').ok).toBe(true)
    expect(housingUsed(s)).toBe(housingMax(s))
    expect(train(s, 'footman')).toEqual({ ok: false, reason: 'Not enough room in the camps.' })
  })
  it('cancelling returns what was paid, even after a drill made it dearer', () => {
    const s = rich()
    build(s, 'barracks', 0, 0)
    build(s, 'camp', 4, 0)
    advance(s, 60)
    s.resources.ember = 1500
    train(s, 'footman')
    find(s, 'barracks').level = 2
    drill(s, 'footman')
    const before = s.resources.ember
    cancelTraining(s, 'footman')
    expect(s.resources.ember - before).toBe(25)
  })
})

describe('cancelling work', () => {
  it('gives the whole price back, once, and removes what never stood', () => {
    const s = rich()
    find(s, 'hall').level = 2
    const start = { ...s.resources }
    expect(build(s, 'arrow', 0, 0).ok).toBe(true)
    const id = find(s, 'arrow').id
    expect(cancelWork(s, id).ok).toBe(true)
    expect(s.resources).toEqual(start)
    expect(find(s, 'arrow')).toBeUndefined()
    expect(cancelWork(s, id).ok).toBe(false)

    const quarry = find(s, 'quarry')
    expect(upgrade(s, quarry.id).ok).toBe(true)
    expect(cancelWork(s, quarry.id).ok).toBe(true)
    expect(quarry).toMatchObject({ level: 1, work: null })
    expect(s.resources).toEqual(start)
  })
  it('neither training refunds nor goal rewards vanish in full vaults', () => {
    const s = newGame(0)
    s.resources.ember = capacity(s, 'ember')
    s.training.push({ kind: 'footman', remaining: 5, paid: 25 })
    expect(cancelTraining(s, 'footman').ok).toBe(false)
    expect(s.training).toHaveLength(1)
    s.goal = 1
    s.buildings.push({ id: 99, kind: 'arrow', level: 1, x: 0, y: 0, work: null, stored: 0 })
    checkGoals(s)
    expect(s.resources.ember).toBe(capacity(s, 'ember') + 100)
  })
  it('refuses while the refund would not fit, so nothing is lost', () => {
    const s = rich()
    find(s, 'hall').level = 2
    upgrade(s, find(s, 'quarry').id)
    s.resources = { stone: capacity(s, 'stone'), ember: capacity(s, 'ember') }
    expect(cancelWork(s, find(s, 'quarry').id).ok).toBe(false)
    expect(find(s, 'quarry').work).not.toBeNull()
  })
})

describe('a row of walls', () => {
  const withWalls = (...spots: [number, number][]) => {
    const s = newGame(0)
    for (const [x, y] of spots) s.buildings.push({ id: s.nextId++, kind: 'wall', level: 1, x, y, work: null, stored: 0 })
    return s
  }
  const idAt = (s: SaveState, x: number, y: number) => s.buildings.find((b) => b.kind === 'wall' && b.x === x && b.y === y)!.id
  it('ends at a gap, and is the longer one at a corner', () => {
    const s = withWalls([0, 0], [1, 0], [2, 0], [4, 0], [0, 1])
    expect(wallRow(s, idAt(s, 0, 0))).toHaveLength(3)
    expect(wallRow(s, idAt(s, 0, 1))).toHaveLength(2)
    expect(wallRow(s, idAt(s, 4, 0))).toHaveLength(1)
    expect(wallRow(s, s.buildings[0]!.id)).toEqual([])
  })
  it('may slide over its own place but not onto another building', () => {
    const s = withWalls([0, 0], [1, 0], [2, 0], [5, 0])
    expect(moveRow(s, idAt(s, 1, 0), 2, 0).ok).toBe(true)
    expect(s.buildings.filter((b) => b.kind === 'wall').map((b) => b.x)).toEqual([1, 2, 3, 5])
    expect(moveRow(s, idAt(s, 1, 0), 3, 0).ok).toBe(false)
    expect(moveRow(s, idAt(s, 1, 0), 24, 0).ok).toBe(false)
    expect(moveRow(s, 999, 0, 0).ok).toBe(false)
    expect(s.buildings.filter((b) => b.kind === 'wall').map((b) => b.x)).toEqual([1, 2, 3, 5])
  })
})
