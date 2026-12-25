import { armySpent } from '../rules/campaign'
import { canDeploy, deploy, FOE, idleInput, SOLID, step, type HeroInput, type World } from '../rules/battle'
import { nextStone } from '../rules/puzzle'
import { findPath, rectDistance } from '../rules/path'
import { TROOP_KINDS, troopScale } from '../rules/units'

/** Walks the hero along a real path, so bots prove that places can be reached. */
function steer(world: World, input: HeroInput, x: number, y: number) {
  const hero = world.hero!
  const path = findPath(world.w, world.h, Math.floor(hero.x), Math.floor(hero.y), { x, y, w: 0, h: 0 }, 0.8, (t) => {
    if (world.solid[t] !== 0) return world.solid[t] === SOLID ? -1 : 6
    const s = world.structures[world.occ[t]!]
    return s && s.hp > 0 ? (s.side === FOE ? -1 : s.kind === 'wall' ? 0 : -1) : 0
  })
  const next = path?.[0]
  const tx = next === undefined ? x : (next % world.w) + 0.5
  const ty = next === undefined ? y : Math.floor(next / world.w) + 0.5
  input.mx = tx - hero.x
  input.my = ty - hero.y
  const d = Math.hypot(input.mx, input.my) || 1
  input.mx /= d
  input.my /= d
}

const reach = (world: World, x: number, y: number) => !!findPath(world.w, world.h, Math.floor(world.hero!.x), Math.floor(world.hero!.y), { x, y, w: 0, h: 0 }, 0.8, (t) => (world.solid[t] === SOLID ? -1 : 0))

/** A fair but simple player: fights what is awake, rolls out of markers, drinks when low. */
export function heroBrain(world: World, input: HeroInput, tick: number, kit = false) {
  const hero = world.hero!
  Object.assign(input, idleInput())
  if (hero.hp <= 0) return
  input.potion = hero.hp < hero.maxHp * 0.45
  const danger = world.zones.find((z) => z.side === FOE && z.shape === 'circle' && z.delay < 0.5 && Math.hypot(z.x - hero.x, z.y - hero.y) < z.r + 0.4)
  let foe = null
  let best = 9
  for (const u of world.units) {
    if (u.side !== FOE || u.hp <= 0 || u.asleep) continue
    const d = Math.hypot(u.x - hero.x, u.y - hero.y)
    if (d < best) {
      best = d
      foe = u
    }
  }
  if (danger) {
    const d = Math.hypot(hero.x - danger.x, hero.y - danger.y) || 1
    input.mx = (hero.x - danger.x) / d || 1
    input.my = (hero.y - danger.y) / d
    input.roll = true
    return
  }
  if (foe) {
    input.aimX = foe.x
    input.aimY = foe.y
    // With all it has: brews one after the other, spells whenever there is light.
    if (kit) {
      const c = world.control!
      const busy = Object.values(c.draughts).some((d) => d.left > 0)
      if (!busy && best < 5) Object.assign(input, c.draughts.ward.wait <= 0 ? { ward: true } : c.draughts.fury.wait <= 0 ? { fury: true } : { haste: true })
      if (tick % 20 === 0) Object.assign(input, c.light > 74 ? { storm: true } : { lance: true })
    }
    if (best < 1.9) input.melee = true
    else input.ranged = true
    if (best < 3) input.special = true
    if (best > 1.5) steer(world, input, foe.x, foe.y)
    return
  }
  if (world.dungeon) {
    const d = world.dungeon
    const riddle = d.puzzles.find((p) => !p.solved && d.rooms[p.room]!.seen)
    if (riddle) {
      const stone = riddle.stones[nextStone(riddle)]!
      steer(world, input, stone.x, stone.y)
      input.aimX = stone.x
      input.aimY = stone.y
      input.melee = Math.hypot(stone.x - hero.x, stone.y - hero.y) < 1.2 && world.time - stone.at > 1
      return
    }
    const chest = d.chests.find((c) => !c.open && reach(world, c.x, c.y))
    const room = d.rooms.find((r) => !r.seen && r.kind !== 'boss') ?? d.rooms.find((r) => r.kind === 'boss')!
    const goal = d.portal ?? chest ?? { x: room.x + room.w / 2, y: room.y + room.h / 2 }
    steer(world, input, goal.x, goal.y)
    return
  }
  if (world.mode === 'raid') {
    let target = null
    let near = Infinity
    for (const s of world.structures) {
      if (s.hp <= 0) continue
      const dist = rectDistance(hero.x, hero.y, s) + (s.kind === 'wall' ? 3 : 0)
      if (dist < near) {
        near = dist
        target = s
      }
    }
    if (target) {
      input.aimX = target.x + target.w / 2
      input.aimY = target.y + target.h / 2
      if (near < 1.4) input.melee = true
      else if (tick % 6 === 0 || input.mx === 0) steer(world, input, input.aimX, input.aimY)
      if (near >= 1.4 && !input.mx && !input.my) {
        input.mx = Math.sign(input.aimX - hero.x)
        input.my = Math.sign(input.aimY - hero.y)
      }
    }
  }
}

export function playDungeon(world: World, limit = 900, kit = false): World {
  const input = idleInput()
  let tick = 0
  for (; !world.outcome && tick < limit * 60; tick++) {
    if (tick % 4 === 0) heroBrain(world, input, tick, kit)
    step(world, input)
    world.events.length = 0
  }
  return world
}

export function playRaid(world: World, heroFights = true): World {
  const input = idleInput()
  let tick = 0
  // Send everyone in from the hero's corner over the first seconds.
  const spots: [number, number][] = []
  for (let y = 0.5; y < world.h; y++) for (let x = 0.5; x < world.w; x++) {
    if (Math.hypot(x - 5, y - (world.h - 5)) < 9 && canDeploy(world, x, y)) spots.push([x, y])
  }
  for (; !world.outcome && tick < 60 * 200; tick++) {
    if (tick % 10 === 0) {
      const kind = TROOP_KINDS.find((k) => (world.reserve[k] ?? 0) > 0)
      const [x, y] = spots[(tick / 10) % spots.length]!
      if (kind) deploy(world, kind, x, y, troopScale(world.troopLevels[kind] ?? 1))
    }
    if (heroFights && tick > 180 && tick % 4 === 0) heroBrain(world, input, tick)
    step(world, input)
    world.events.length = 0
    if (!heroFights && armySpent(world)) break
  }
  return world
}

export function playDefence(world: World): World {
  const input = idleInput()
  for (let tick = 0; !world.outcome; tick++) {
    if (tick % 4 === 0) heroBrain(world, input, tick)
    step(world, input)
    world.events.length = 0
  }
  return world
}
