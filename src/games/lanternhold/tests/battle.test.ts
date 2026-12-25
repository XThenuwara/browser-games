import { describe, expect, it } from 'vitest'
import {
  addHero, addStructure, addUnit, autoAim, canDeploy, createWorld, deploy, destruction, FOE, hurtStructure, hurtUnit, idleInput, pickStructure, pickTarget, PLAYER, stars, step, worldStars, type World, HERO_TAKES } from '../rules/battle'
import { heroLoadout } from '../rules/items'
import { createRng } from '../rules/rng'
import { newGame } from '../rules/state'

const field = (mode: World['mode'] = 'raid') => createWorld(mode, 38, 38, createRng(5))
const run = (w: World, seconds: number, input = idleInput()) => {
  for (let i = 0; i < seconds * 60; i++) step(w, input)
}

describe('raider targets', () => {
  const base = () => {
    const w = field()
    return {
      w,
      hall: addStructure(w, 'hall', 1, FOE, 17, 17),
      hut: addStructure(w, 'hut', 1, FOE, 5, 5),
      vault: addStructure(w, 'stonevault', 1, FOE, 25, 25),
      tower: addStructure(w, 'arrow', 1, FOE, 30, 5),
      wall: addStructure(w, 'wall', 1, FOE, 4, 8),
    }
  }
  it('footmen take the nearest building and skip walls', () => {
    const { w, hut } = base()
    expect(pickStructure(w, addUnit(w, 'footman', PLAYER, 'raider', 4, 10))).toBe(hut)
  })
  it('bulwarks cross the map for a defence', () => {
    const { w, tower, hut } = base()
    const u = addUnit(w, 'bulwark', PLAYER, 'raider', 4, 10)
    expect(pickStructure(w, u)).toBe(tower)
    tower.hp = 0
    expect(pickStructure(w, u)).toBe(hut)
  })
  it('magpies go for stores and sappers for walls', () => {
    const { w, vault, wall } = base()
    expect(pickStructure(w, addUnit(w, 'magpie', PLAYER, 'raider', 4, 4))).toBe(vault)
    expect(pickStructure(w, addUnit(w, 'sapper', PLAYER, 'raider', 30, 30))).toBe(wall)
  })
  it('a rally from the hero overrides every preference', () => {
    const { w, hall } = base()
    w.rally = { x: 19, y: 16, t: 5 }
    expect(pickStructure(w, addUnit(w, 'magpie', PLAYER, 'raider', 4, 4))).toBe(hall)
  })
})

describe('defence targets', () => {
  it('arrow towers shoot the nearest, cannons the strongest', () => {
    const w = field()
    const tower = addStructure(w, 'arrow', 1, FOE, 18, 18)
    const cannon = addStructure(w, 'cannon', 1, FOE, 18, 20)
    const near = addUnit(w, 'footman', PLAYER, 'raider', 17, 20)
    const tank = addUnit(w, 'bulwark', PLAYER, 'raider', 14, 20)
    expect(pickTarget(w, tower)).toBe(near)
    expect(pickTarget(w, cannon)).toBe(tank)
  })
  it('only arrow towers and frost reach flyers', () => {
    const w = field()
    const flyer = addUnit(w, 'emberwing', PLAYER, 'raider', 15, 15)
    expect(pickTarget(w, addStructure(w, 'arrow', 1, FOE, 18, 18))).toBe(flyer)
    expect(pickTarget(w, addStructure(w, 'frost', 1, FOE, 16, 18))).toBe(flyer)
    expect(pickTarget(w, addStructure(w, 'cannon', 1, FOE, 18, 14))).toBeNull()
    expect(pickTarget(w, addStructure(w, 'bombard', 1, FOE, 20, 14))).toBeNull()
  })
  it('bombards choose the crowd and are blind up close', () => {
    const w = field()
    const b = addStructure(w, 'bombard', 1, FOE, 18, 18)
    addUnit(w, 'footman', PLAYER, 'raider', 20, 17)
    expect(pickTarget(w, b)).toBeNull()
    addUnit(w, 'footman', PLAYER, 'raider', 14, 19)
    const crowd = [27, 27.5, 28].map((x) => addUnit(w, 'slinger', PLAYER, 'raider', x, 19))
    expect(crowd).toContain(pickTarget(w, b))
  })
  it('frost slows everyone around it', () => {
    const w = field()
    addStructure(w, 'frost', 1, FOE, 18, 18)
    addStructure(w, 'hall', 1, FOE, 30, 30)
    const u = addUnit(w, 'bulwark', PLAYER, 'raider', 15, 18)
    run(w, 1.5)
    expect(u.slow).toBeGreaterThan(0)
  })
})

describe('scoring', () => {
  it('gives a star for half, for the hall and for everything', () => {
    expect(stars(0.49, false)).toBe(0)
    expect(stars(0.5, false)).toBe(1)
    expect(stars(0.2, true)).toBe(1)
    expect(stars(0.6, true)).toBe(2)
    expect(stars(1, true)).toBe(3)
  })
  it('walls do not count, and loot comes from what falls', () => {
    const w = field()
    const hall = addStructure(w, 'hall', 1, FOE, 17, 17, { stone: 10, ember: 5 })
    addStructure(w, 'hut', 1, FOE, 5, 5)
    const wall = addStructure(w, 'wall', 1, FOE, 9, 9)
    hurtStructure(w, wall, 1e6)
    expect([destruction(w), worldStars(w)]).toEqual([0, 0])
    hurtStructure(w, hall, 1e6)
    expect([destruction(w), worldStars(w)]).toEqual([0.5, 2])
    expect(w.loot).toMatchObject({ stone: 10, ember: 5 })
  })
})

describe('raids in motion', () => {
  it('troops may not land next to buildings, and the clock waits for the first', () => {
    const w = field()
    addStructure(w, 'hall', 1, FOE, 17, 17)
    w.reserve = { footman: 1 }
    w.timeLimit = 180
    run(w, 1)
    expect(w.timeLimit - w.time).toBeCloseTo(180)
    expect(canDeploy(w, 16, 18)).toBe(false)
    expect(deploy(w, 'footman', 16, 18, 1)).toBe(false)
    expect(deploy(w, 'footman', 10, 18, 1)).toBe(true)
    expect(deploy(w, 'footman', 10, 18, 1)).toBe(false)
    run(w, 1)
    expect(w.timeLimit - w.time).toBeCloseTo(179)
  })
  it('what an emberwing has thrown still burns buildings after it fell', () => {
    const w = field()
    const hall = addStructure(w, 'hall', 1, FOE, 17, 17)
    const wing = addUnit(w, 'emberwing', PLAYER, 'raider', 15.5, 19)
    for (let i = 0; i < 300 && !w.shots.length; i++) step(w, idleInput())
    expect(w.shots).toHaveLength(1)
    expect(hall.hp).toBe(hall.maxHp)
    hurtUnit(w, wing, 1e6)
    run(w, 1)
    expect(w.units).not.toContain(wing)
    expect(hall.maxHp - hall.hp).toBeCloseTo(wing.damage)
  })
  const boxed = () => {
    const w = field()
    const hall = addStructure(w, 'hall', 1, FOE, 17, 17)
    for (let i = 14; i <= 23; i++) for (const [x, y] of [[i, 14], [i, 23], [14, i], [23, i]] as const) {
      if (w.occ[y * w.w + x] === -1) addStructure(w, 'wall', 1, FOE, x, y)
    }
    return { w, hall }
  }
  it('footmen in front of a closed wall break through it', () => {
    const { w, hall } = boxed()
    for (let i = 0; i < 6; i++) addUnit(w, 'footman', PLAYER, 'raider', 8 + i * 0.7, 19)
    run(w, 40)
    expect(w.structures.some((s) => s.kind === 'wall' && s.hp <= 0)).toBe(true)
    expect(hall.hp).toBeLessThan(hall.maxHp)
  })
  it('flyers ignore the wall', () => {
    const { w, hall } = boxed()
    addUnit(w, 'emberwing', PLAYER, 'raider', 5, 19)
    run(w, 12)
    expect(w.structures.every((s) => s.kind !== 'wall' || s.hp === s.maxHp)).toBe(true)
    expect(hall.hp).toBeLessThan(hall.maxHp)
  })
  it('a sapper opens the wall and is gone', () => {
    const { w } = boxed()
    const u = addUnit(w, 'sapper', PLAYER, 'raider', 8, 19)
    run(w, 5)
    expect(u.hp).toBe(0)
    expect(w.structures.some((s) => s.kind === 'wall' && s.hp <= 0)).toBe(true)
  })
})

describe('the hero', () => {
  const duel = () => {
    const w = field('dungeon')
    const hero = addHero(w, heroLoadout(newGame(0)), 10, 10, 1)
    return { w, hero }
  }
  it('cuts what is in front and not what is behind', () => {
    const { w } = duel()
    const front = addUnit(w, 'husk', FOE, 'guard', 11.3, 10)
    const back = addUnit(w, 'husk', FOE, 'guard', 8.7, 10)
    step(w, { ...idleInput(), aimX: 15, aimY: 10, melee: true })
    run(w, 0.15, { ...idleInput(), aimX: 15, aimY: 10 })
    expect(front.hp).toBeLessThan(front.maxHp)
    expect(back.hp).toBe(back.maxHp)
  })
  it('slips around a corner it only touches, and still stops at a wall', () => {
    const walk = (y: number) => {
      const w = field()
      // A wall across the field with a doorway three tiles high.
      for (let row = 0; row < w.h; row++) if (row < 19 || row > 21) w.solid[row * w.w + 22] = 1
      const hero = addHero(w, heroLoadout(newGame(0)), 20, y, 1)
      for (let i = 0; i < 90; i++) step(w, { ...idleInput(), mx: 1 })
      return hero.x
    }
    for (const y of [19.2, 20.5, 21.8]) expect(walk(y)).toBeGreaterThan(23)
    expect(walk(17.5)).toBeLessThan(22)
  })
  it('aims without a pointer: reach first, then the nearest foe, else ahead', () => {
    const w = field()
    const hero = addHero(w, heroLoadout(newGame(0)), 20, 20, 1)
    hero.facing = 0
    expect(autoAim(w, hero)).toEqual({ x: 24, y: 20 })
    const guard = addUnit(w, 'husk', FOE, 'guard', 20, 28)
    expect(autoAim(w, hero)).toEqual({ x: guard.x, y: guard.y })
    // A building at arm's length matters more than a guard far away.
    addStructure(w, 'arrow', 1, FOE, 21, 19)
    expect(autoAim(w, hero).x).toBe(21)
    guard.y = 22
    expect(autoAim(w, hero)).toEqual({ x: guard.x, y: guard.y })
  })
  it('takes no damage while rolling', () => {
    const { w, hero } = duel()
    step(w, { ...idleInput(), roll: true, mx: 1 })
    hurtUnit(w, hero, 50)
    expect(hero.hp).toBe(hero.maxHp)
    run(w, 0.5)
    hurtUnit(w, hero, 50)
    expect(hero.hp).toBeCloseTo(hero.maxHp - 50 * HERO_TAKES * (1 - w.control!.loadout.guard))
  })
  it('spends arrows and gets them back', () => {
    const { w } = duel()
    run(w, 3, { ...idleInput(), aimX: 20, aimY: 10, ranged: true })
    const left = w.control!.arrows
    expect(left).toBeLessThan(9)
    run(w, 3)
    expect(w.control!.arrows).toBeGreaterThan(left)
  })
  it('stands up again until no revives are left', () => {
    const { w, hero } = duel()
    hurtUnit(w, hero, 1e6)
    expect(w.outcome).toBeNull()
    run(w, 3)
    expect(hero.hp).toBeGreaterThan(0)
    hurtUnit(w, hero, 1e6)
    expect(w.outcome).toBe('lost')
  })
})
