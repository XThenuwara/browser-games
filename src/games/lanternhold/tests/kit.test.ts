import { describe, expect, it } from 'vitest'
import { addUnit, autoAim, DRAUGHTS, FOE, FREE, hurtUnit, idleInput, LIGHT, lockMark, SOLID, SPELLS, step, type HeroInput, type World } from '../rules/battle'
import { createDungeon, generateLayout } from '../rules/dungeon'
import { addToBag, BAG_LIMIT, carried, CARRIED, equip, heroLoadout, ITEM_BASES, takeAlong } from '../rules/items'
import { findPath } from '../rules/path'
import { HUES, makePuzzle, helpWith, nextStone, PATIENCE, riddle, RIDDLES, strikeStone, type Hue } from '../rules/puzzle'
import { createRaid, campaignBase } from '../rules/raid'
import { createRng } from '../rules/rng'
import { newGame } from '../rules/state'
import { DUNGEONS } from '../rules/units'
import { playDungeon } from './bots'

/** A room without anybody but the hero. */
const quiet = () => {
  const w = createDungeon(newGame(0), 'mosscrypt', 1, 3)
  w.units = w.units.filter((u) => u === w.hero)
  return w
}
const foe = (w: World, dx: number, dy = 0, hp = 50) => addUnit(w, 'husk', FOE, 'guard', w.hero!.x + dx, w.hero!.y + dy, { hp, damage: 0 })
const press = (w: World, o: Partial<HeroInput>) => step(w, { ...idleInput(), aimX: w.hero!.x + 3, aimY: w.hero!.y, ...o })
const run = (w: World, seconds: number, o: Partial<HeroInput> = {}) => {
  for (let i = 0; i < seconds * 60; i++) press(w, o)
}

describe('what the hero takes along', () => {
  it('five kinds of blade and three of bow from the first day, each in turn or by its place', () => {
    const w = quiet()
    const L = w.control!.loadout
    expect(L.blades.map((b) => b.item!.base)).toEqual(['sword', 'pick', 'flail', 'knives', 'glaive'])
    expect(L.bows.map((b) => b.item!.base)).toEqual(['shortbow', 'wand', 'axes'])
    const held = [0, 1, 2].map(() => {
      press(w, { blade: true, bow: true })
      return [w.control!.loadout.blade.item!.base, w.control!.loadout.bow.item!.base]
    })
    expect(held).toEqual([['pick', 'wand'], ['flail', 'axes'], ['knives', 'shortbow']])
    press(w, { blade5: true })
    expect(w.control!.loadout.blade.item!.base).toBe('glaive')
    // The one in hand stays, and its swing goes on.
    w.events = []
    press(w, { blade5: true })
    expect(w.events.some((e) => e.t === 'swap')).toBe(false)
  })
  it('what the player chose comes along, is kept, and changes places with the worn piece', () => {
    const s = newGame(0)
    const bow = (id: string, base: string, power = 1) => s.hero.bag.push({ ...s.hero.bag.find((i) => i.id === 'start-bow')!, id, base, power })
    bow('m', 'longbow', 9)
    bow('g', 'fanbow', 9)
    bow('k', 'snarebow')
    bow('y', 'firepot')
    bow('w', 'shortbow', 3)
    const along = () => carried(s, 'bow').map((i) => i.id)
    expect(along()).toEqual(['start-bow', 'm', 'g'])
    expect(takeAlong(s, 'k', true).ok).toBe(true)
    expect(along()).toEqual(['start-bow', 'k', 'm'])
    takeAlong(s, 'y', true)
    expect(along()).toEqual(['start-bow', 'k', 'y'])
    // A third choice sends the oldest home; the worn kind cannot come twice.
    takeAlong(s, 'm', true)
    expect(along()).toEqual(['start-bow', 'm', 'y'])
    expect(takeAlong(s, 'w', true).ok).toBe(false)
    expect(takeAlong(s, 'start-armour', true).ok).toBe(false)
    equip(s, 'y')
    expect(along()).toEqual(['y', 'm', 'start-bow'])
    // A full bag gives up something else.
    while (s.hero.bag.length < BAG_LIMIT) addToBag(s, { ...s.hero.bag[0]!, id: `x${s.hero.bag.length}`, base: 'axe', power: 20, along: undefined }, () => {})
    for (let i = 0; i < 5; i++) addToBag(s, { ...s.hero.bag[0]!, id: `z${i}`, power: 20, along: undefined }, () => {})
    expect(along()).toEqual(['y', 'm', 'start-bow'])
    takeAlong(s, 'start-bow', false)
    takeAlong(s, 'm', false)
    expect(s.hero.bag.some((i) => i.along)).toBe(false)
  })
  it('four chosen blades go with the worn one, and a fifth sends the oldest home', () => {
    const s = newGame(0)
    for (const base of ['maul', 'glaive', 'knives', 'scythe', 'cleaver']) {
      s.hero.bag.push({ ...s.hero.bag[0]!, id: base, base })
      takeAlong(s, base, true)
    }
    expect(carried(s, 'blade').map((i) => i.id).sort()).toEqual(['cleaver', 'glaive', 'knives', 'scythe', 'start-blade'])
  })
  it('owned pieces come before loans, and one kind only once', () => {
    const s = newGame(0)
    s.hero.bag.push({ ...s.hero.bag[0]!, id: 'a', base: 'maul', power: 5 }, { ...s.hero.bag[0]!, id: 'b', base: 'maul', power: 4 })
    expect(carried(s, 'blade').map((i) => i.id)).toEqual(['start-blade', 'a', 'loan-pick', 'loan-flail', 'loan-knives'])
    s.hero.equipped.blade = null
    const L = heroLoadout(s)
    expect(L.blades).toHaveLength(CARRIED.blade)
    expect(L.blade.item).toBeNull()
  })
  it('a pick breaks buildings faster than a sword', () => {
    const left = (swaps: number) => {
      const s = newGame(0)
      const w = createRaid(s, campaignBase(s, 0), 1)
      const b = w.structures.find((o) => o.kind === 'hall')!
      Object.assign(w.hero!, { x: b.x - 0.6, y: b.y + 1 })
      for (let i = 0; i < swaps; i++) press(w, { blade: true })
      run(w, 1.4, { melee: true, aimX: b.x + 1, aimY: b.y + 1 })
      return b.hp
    }
    expect(left(1)).toBeLessThan(left(0))
  })
  it('sparks bend towards a foe beside the line of fire', () => {
    const hits = (swaps: number) => {
      const w = quiet()
      const u = foe(w, 3.6, 1.2)
      u.stun = 9
      for (let i = 0; i < swaps; i++) press(w, { bow: true })
      run(w, 0.3)
      press(w, { ranged: true, aimX: w.hero!.x + 9 })
      run(w, 1)
      return u.hp < u.maxHp
    }
    expect([hits(0), hits(1)]).toEqual([false, true])
  })
  it('every weapon can be named and used', () => {
    for (const [base, def] of Object.entries(ITEM_BASES)) if (def.slot === 'blade' || def.slot === 'bow') {
      const s = newGame(0)
      s.hero.bag.push({ id: 'x', base, slot: def.slot, rarity: 'plain', power: 1, tier: 1, perks: [] })
      s.hero.equipped[def.slot] = 'x'
      const w = createDungeon(s, 'mosscrypt', 1, 3)
      w.units = w.units.filter((u) => u === w.hero)
      const u = foe(w, def.slot === 'blade' ? 1.1 : 3)
      u.stun = 9
      run(w, 1.5, { melee: def.slot === 'blade', ranged: def.slot === 'bow' })
      expect(u.hp, base).toBeLessThan(u.maxHp)
    }
  })
})

describe('brews and spells', () => {
  it('ward halves a blow, fury adds to one, haste carries further, and each has its own wait', () => {
    const taken = (ward: boolean) => {
      const w = quiet()
      press(w, { ward })
      hurtUnit(w, w.hero!, 20)
      return w.hero!.maxHp - w.hero!.hp
    }
    expect(taken(true)).toBeCloseTo(taken(false) / 2)
    // The hero takes less than what is thrown at them, also without a brew.
    expect(taken(false)).toBeLessThan(20 * 0.6)
    const walked = (haste: boolean) => {
      const w = quiet()
      const from = w.hero!.x
      press(w, { haste })
      run(w, 0.4, { mx: 1 })
      return w.hero!.x - from
    }
    expect(walked(true)).toBeGreaterThan(walked(false) * 1.25)
    const dealt = (fury: boolean) => {
      const w = quiet()
      const u = foe(w, 1.2)
      press(w, { fury })
      run(w, 0.3, { melee: true })
      return u.maxHp - u.hp
    }
    expect(dealt(true)).toBeCloseTo(dealt(false) * 1.4)
    const w = quiet()
    press(w, { fury: true })
    run(w, DRAUGHTS.fury.time + 0.1, { fury: true })
    expect(w.control!.draughts.fury.left).toBeLessThanOrEqual(0)
    expect(w.control!.draughts.fury.wait).toBeGreaterThan(20)
    expect(w.control!.draughts.ward.wait).toBeLessThanOrEqual(0)
  })
  it('every spell hurts, is paid with light, and does not go without it', () => {
    for (const spell of ['lance', 'rime', 'storm'] as const) {
      const w = quiet()
      const u = foe(w, 3)
      press(w, { [spell]: true })
      expect(w.control!.light, spell).toBeCloseTo(LIGHT - SPELLS[spell].light)
      run(w, 0.6)
      expect(u.hp, spell).toBeLessThan(u.maxHp)
      w.control!.light = 5
      const hp = u.hp
      press(w, { [spell]: true })
      run(w, 0.6)
      expect(u.hp, spell).toBe(hp)
      expect(w.control!.light).toBeGreaterThan(5)
    }
  })
  it('the gleam brew brings light back three times as fast', () => {
    const back = (gleam: boolean) => {
      const w = quiet()
      w.control!.light = 0
      press(w, { gleam })
      run(w, 2)
      return w.control!.light
    }
    expect(back(true)).toBeGreaterThan(back(false) * 2.5)
  })
  it('without a relic the special is a flare that hurts, pushes and then rests; a relic takes its place', () => {
    const w = quiet()
    const u = foe(w, 1.6)
    const from = u.x
    press(w, { special: true })
    run(w, 0.4)
    expect(u.hp).toBeLessThan(u.maxHp)
    expect(u.x).toBeGreaterThan(from + 0.3)
    const hp = u.hp
    press(w, { special: true })
    expect(u.hp).toBe(hp)
    expect(w.control!.special).toBeGreaterThan(10)
    const s = newGame(0)
    expect(heroLoadout(s).special.power).toBe('flare')
    const plain = heroLoadout(s).special.amount
    s.hero.bag.push({ id: 'r', base: 'nova', slot: 'relic', rarity: 'plain', power: 1, tier: 1, perks: [] })
    s.hero.equipped.relic = 'r'
    expect(heroLoadout(s).special.power).toBe('nova')
    expect(heroLoadout(s).special.amount).toBeGreaterThan(plain)
  })
  it('lightning without a foe costs nothing', () => {
    const w = quiet()
    press(w, { storm: true })
    expect(w.control!.light).toBe(LIGHT)
  })
})

describe('lock and auto attack', () => {
  it('a lock aims at its foe wherever the pointer is, passes on when it falls, and lets go', () => {
    const w = quiet()
    const a = foe(w, 2.5, 0, 0.1)
    const b = foe(w, 0, 2.5)
    a.stun = b.stun = 99
    press(w, { lock: true, aimX: a.x, aimY: a.y })
    expect(lockMark(w)).toMatchObject({ x: a.x, y: a.y })
    run(w, 1, { ranged: true, aimX: w.hero!.x - 5 })
    expect(a.hp).toBe(0)
    expect(lockMark(w)).toMatchObject({ x: b.x, y: b.y })
    press(w, { lock: true, aimX: b.x, aimY: b.y })
    expect(lockMark(w)).toBeNull()
  })
  it('without a pointer the lock goes from the nearest foe to the next and then off', () => {
    const w = quiet()
    const far = foe(w, 3)
    const near = foe(w, 0, 2)
    far.stun = near.stun = 99
    const seen = [0, 1, 2].map(() => {
      press(w, { lock: true, free: true })
      return w.control!.lock?.id
    })
    expect(seen).toEqual([near.id, far.id, undefined])
  })
  it('auto attack shoots, then strikes, leaves sleepers alone and gives way to the player', () => {
    const w = quiet()
    const u = foe(w, 3.5)
    u.stun = 99
    run(w, 0.5, { auto: true, aimX: w.hero!.x - 5 })
    expect(w.control!.act).toBe('bow')
    expect(u.hp).toBeLessThan(u.maxHp)
    Object.assign(u, { x: w.hero!.x + 1, y: w.hero!.y })
    run(w, 0.6, { auto: true })
    expect(w.control!.act).toBe('blade')
    const calm = quiet()
    const s = foe(calm, 3)
    s.asleep = true
    // Asleep in a room of its own, or the hero would wake it by standing there.
    s.x = calm.hero!.x + 7.5
    run(calm, 0.5, { auto: true })
    expect(calm.control!.arrows).toBe(12)
    expect(autoAim(calm, calm.hero!)).toBeTruthy()
  })
  it('auto attack does not start a raid', () => {
    const s = newGame(0)
    const w = createRaid(s, campaignBase(s, 0), 1)
    const b = w.structures[0]!
    Object.assign(w.hero!, { x: b.x - 0.6, y: b.y + 0.5 })
    w.units = [w.hero!]
    w.structures = [b]
    b.cooldown = 99
    run(w, 1, { auto: true })
    expect(w.started).toBe(false)
  })
})

describe('mazes', () => {
  it('the clues of every riddle leave exactly one order', () => {
    const orders = (h: Hue[]): Hue[][] => (h.length < 2 ? [h] : h.flatMap((x, i) => orders(h.filter((_, k) => k !== i)).map((o) => [x, ...o])))
    for (const n of [3, 4]) for (const order of orders(HUES.slice(0, n))) for (let v = 0; v < RIDDLES; v++) {
      const clues = riddle(order, v)
      expect(orders(HUES.slice(0, n)).filter((o) => clues.every((c) => c.holds(o))), `${order} ${v}`).toEqual([order])
    }
  })
  it('a wrong lantern puts all out; both kinds can be solved from any start', () => {
    const spots = [0, 1, 2, 3].map((x) => ({ x, y: 0 }))
    for (const n of [3, 4]) for (let seed = 0; seed < 40; seed++) for (const kind of ['order', 'chain'] as const) {
      const p = makePuzzle(kind, 1, spots.slice(0, n), [], createRng(seed))
      expect(p.solved || p.stones.every((s) => s.lit)).toBe(false)
      if (kind === 'order') {
        strikeStone(p, p.order[0]!)
        expect(strikeStone(p, p.order[2]!)).toBe('wrong')
        expect(p.stones.some((s) => s.lit)).toBe(false)
      }
      for (let i = 0; i < 12 && !p.solved; i++) strikeStone(p, nextStone(p))
      expect(p.solved, `${kind} ${n} ${seed}`).toBe(true)
    }
  })
  it('whoever is stuck is shown the next lantern, until it is solved', () => {
    for (const kind of ['order', 'chain'] as const) {
      const p = makePuzzle(kind, 1, [0, 1, 2].map((x) => ({ x, y: 0 })), [], createRng(2))
      const bad = () => (kind === 'order' ? p.order[2]! : 0)
      for (let i = 0; i < PATIENCE[kind] - 1; i++) strikeStone(p, bad())
      expect(helpWith(p)).toBeNull()
      strikeStone(p, bad())
      for (let i = 0; i < 6 && !p.solved; i++) strikeStone(p, p.stones.indexOf(helpWith(p)!))
      expect(p.solved).toBe(true)
      expect(helpWith(p)).toBeNull()
    }
  })
  it('a foe behind the wall of a maze does not keep a lantern from answering', () => {
    const w = createDungeon(newGame(0), 'mosscrypt', 1, 3)
    w.units = w.units.filter((u) => u === w.hero)
    const p = w.dungeon!.puzzles.find((o) => o.kind === 'order')!
    const s = p.stones[p.order[0]!]!
    Object.assign(w.hero!, { x: s.x, y: s.y })
    // A wall all around the lantern's tile, and somebody awake behind it.
    const [tx, ty] = [Math.floor(s.x), Math.floor(s.y)]
    for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) if (x || y) w.solid[(ty + y) * w.w + tx + x] = SOLID
    const husk = foe(w, 2.6)
    husk.asleep = false
    husk.stun = 99
    run(w, 0.5, { melee: true })
    expect(s.lit).toBe(true)
  })
  it('a lantern does not answer while a foe is near, and says so once', () => {
    const w = createDungeon(newGame(0), 'mosscrypt', 1, 3)
    w.units = w.units.filter((u) => u === w.hero)
    const p = w.dungeon!.puzzles[0]!
    Object.assign(w.hero!, { x: p.stones[0]!.x, y: p.stones[0]!.y })
    // On open ground: a foe behind the hedge would not count.
    const [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([x, y]) => w.solid[Math.floor(w.hero!.y + y!) * w.w + Math.floor(w.hero!.x + x!)] === 0)!
    const husk = foe(w, dx, dy, 9999)
    husk.asleep = false
    husk.stun = 99
    const before = p.stones.map((s) => s.lit)
    const told: string[] = []
    for (let i = 0; i < 180; i++) {
      press(w, { melee: true })
      for (const e of w.events) if (e.t === 'refuse') told.push(e.text)
      w.events.length = 0
    }
    expect(p.stones.map((s) => s.lit)).toEqual(before)
    expect(told).toEqual(['First the foes'])
  })
  it('two in every dungeon, with all lanterns in reach before the bars and nothing behind them', () => {
    for (const def of DUNGEONS) for (let seed = 0; seed < 25; seed++) {
      const map = generateLayout(def, createRng(seed))
      const start = map.rooms[0]!
      const shut = map.riddles.map((r) => r.seal)
      const way = (x: number, y: number, closed: number[]) => findPath(map.w, map.h, start.x + 4, start.y + 4, { x, y, w: 0, h: 0 }, 0.8, (t) => (map.solid[t] === FREE && !closed.includes(t) ? 0 : -1))
      expect(map.riddles).toHaveLength(2)
      map.riddles.forEach((r, i) => {
        expect(r.spots).toHaveLength(def.hall > 2 ? 4 : 3)
        expect(r.seal).toHaveLength(3)
        const later = shut.slice(i).flat()
        for (const s of r.spots) expect(way(s.x, s.y, later), `${def.id} ${seed}`).not.toBeNull()
        const next = map.rooms[r.room + 1]!
        expect(way(next.x + next.w / 2, next.y + next.h / 2, r.seal), `${def.id} ${seed} seal`).toBeNull()
      })
    }
  })
  it('a held blade strikes a lantern once, and none while a foe is close', () => {
    const w = quiet()
    const p = w.dungeon!.puzzles[1]!
    const stone = p.stones[0]!
    Object.assign(w.hero!, { x: stone.x + 0.6, y: stone.y })
    const u = foe(w, 1)
    Object.assign(u, { stun: 99, hp: 1e6 })
    const before = p.stones.map((s) => s.lit)
    run(w, 1, { melee: true })
    expect(p.stones.map((s) => s.lit)).toEqual(before)
    u.hp = 0
    run(w, 3, { melee: true })
    expect(p.stones[0]!.lit).toBe(!before[0])
  })
  it('a simple player finds the way out of every dungeon that suits their gear', () => {
    let won = 0
    for (let seed = 1; seed <= 8; seed++) {
      const w = playDungeon(createDungeon(newGame(0), 'mosscrypt', 1, seed))
      if (w.outcome === 'won') won++
      expect(w.outcome, `seed ${seed}: not stuck`).not.toBeNull()
    }
    expect(won).toBeGreaterThanOrEqual(7)
  }, 60_000)
})

it('a full bag of chosen weapons still takes a find', () => {
  const s = newGame(0)
  while (s.hero.bag.length < BAG_LIMIT) s.hero.bag.push({ ...s.hero.bag[0]!, id: `x${s.hero.bag.length}`, base: 'maul', along: true })
  expect(addToBag(s, { ...s.hero.bag[0]!, id: 'new', power: 9, along: true }, () => {})?.base).toBe('maul')
  expect(s.hero.bag).toHaveLength(BAG_LIMIT)
})

describe('auto attack gets out of the way', () => {
  it('hits who is close while the locked foe is out of reach', () => {
    const w = quiet()
    foe(w, 3.5).stun = 99
    press(w, { lock: true, aimX: w.hero!.x + 3.5 })
    w.control!.arrows = 0
    const far = w.control!.lock
    expect(far).not.toBeNull()
    const near = foe(w, -1.2, 0, 9999)
    run(w, 0.9, { auto: true })
    expect(near.hp).toBeLessThan(near.maxHp)
    expect(w.control!.lock).toEqual(far)
  })
  it('lets the hero walk off faster than a blow of one\'s own', () => {
    const walked = (o: Partial<HeroInput>) => {
      const w = quiet()
      const from = w.hero!.x
      for (let i = 0; i < 40; i++) {
        w.units = w.units.filter((u) => u === w.hero)
        foe(w, 1, 0, 9999).stun = 9
        press(w, { my: 0, mx: -1, ...o })
      }
      return from - w.hero!.x
    }
    expect(walked({ auto: true })).toBeGreaterThan(walked({ melee: true }) * 1.03)
  })
})

describe('answers to a press', () => {
  const said = (w: World) => w.events.flatMap((e) => (e.t === 'refuse' ? [e.text] : []))
  it('what is pressed during a roll happens right after it', () => {
    const w = quiet()
    w.hero!.hp = w.hero!.maxHp / 2
    press(w, { roll: true })
    press(w, { potion: true, fury: true, lance: true })
    expect([w.control!.potion > 0, w.control!.light]).toEqual([false, LIGHT])
    run(w, 0.5)
    expect(w.hero!.hp).toBeGreaterThan(w.hero!.maxHp / 2)
    expect(w.control!.draughts.fury.left).toBeGreaterThan(0)
    expect(w.control!.castWait).toBeGreaterThan(-1)
    expect(w.shots.some((s) => s.kind === 'fire') || w.control!.light < LIGHT).toBe(true)
  })
  it('two spells pressed together both go off', () => {
    const w = quiet()
    foe(w, 1, 0, 9999)
    press(w, { lance: true, rime: true })
    const once = w.control!.light
    run(w, 1)
    expect(once).toBe(LIGHT - SPELLS.lance.light)
    expect(w.control!.light).toBeLessThan(LIGHT - SPELLS.lance.light - SPELLS.rime.light + 8)
  })
  it('a spell aimed at nobody helps the hero who is surrounded', () => {
    for (const spell of ['rime', 'storm'] as const) {
      const w = quiet()
      const u = foe(w, -1.5, 0, 9999)
      press(w, { [spell]: true, aimX: w.hero!.x + 9, aimY: w.hero!.y })
      expect(u.hp, spell).toBeLessThan(u.maxHp)
      const alone = quiet()
      press(alone, { [spell]: true })
      expect(alone.control!.light, spell).toBe(LIGHT)
    }
  })
  it('a press that does nothing says why, and costs nothing', () => {
    const w = quiet()
    press(w, { potion: true, storm: true, lock: true })
    expect(said(w)).toEqual(['Nobody to lock on', 'Full health', 'Nobody there'])
    expect([w.control!.potion <= 0, w.control!.light]).toEqual([true, LIGHT])
    w.control!.light = 0
    w.events.length = 0
    press(w, { rime: true })
    expect(said(w)).toEqual(['Not enough light'])
  })
})
