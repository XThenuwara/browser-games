import { expect, test } from 'vitest'
import { CREST, ground, LAKE, lane, onLake, slopeAt, trail } from '../rules/land'
import { kindOf, middle, plateAt, THIN } from '../rules/plates'
import { BREAK, brokenTo } from '../rules/track'
import { choosePath, forkAt, getUp, help, honk, newWorld, STAMPS, startTrek, step, type World } from '../rules/world'
import { DT, idle } from './bots'

function trekAt(n: number, more: Partial<World> = {}) {
  const w = newWorld(3)
  startTrek(w)
  return Object.assign(w, { n, e: trail(n), speed: 0, routes: ['lake', 'slope'] }, more)
}
const steps = (w: World, seconds: number, input = idle()) => Array.from({ length: Math.round(seconds / DT) }, () => step(w, input, DT)).flat()

test('every plate is found again from its middle', () => {
  for (let q = -9; q <= 9; q++) for (let r = 0; r < 16; r++) {
    const { e, n } = middle(q, r)
    for (const [de, dn] of [[0, 0], [1.4, 0], [-1.4, 0.6], [0.4, 1.7]] as const) expect(plateAt(e + de, n + dn)).toEqual([q, r])
  }
})

test('the thin ice lies on the lake, and there is always a row of thick plates across', () => {
  for (let n = THIN.from; n <= THIN.to; n += 4) expect(onLake(trail(n), n)).toBe(true)
  expect(ground(trail(300), 300)).toBe(LAKE)
  for (let seed = 1; seed <= 200; seed++) {
    let reached = new Set([plateAt(trail(THIN.from), THIN.from)[0]])
    for (let r = 1; middle(0, r).n <= THIN.to; r++) reached = new Set([...reached].flatMap((q) => [q, q - 1]).filter((q) => kindOf(seed, q, r) === 'thick'))
    expect(reached.size, `seed ${seed}`).toBeGreaterThan(0)
  }
})

test('whoever stands still on the ice breaks it, gets wet and starts over', () => {
  const w = trekAt(THIN.from + 1, { zone: 'thin', mark: 319, stun: 60 })
  const seen = steps(w, 3)
  expect(seen).toEqual(expect.arrayContaining(['crackle', 'shatter', 'splash']))
  expect(w.n).toBeLessThan(THIN.from)
  expect(w.plates.size).toBe(0)
})

test('the slope catches who walks off to the side, and not who slides down the middle', () => {
  const caught = trekAt(BREAK.wake, { zone: 'slope', mark: 596 })
  caught.track.ridges = []
  caught.stun = 5
  expect(steps(caught, 2)).toEqual(expect.arrayContaining(['quake', 'swept']))
  expect(caught.n).toBeLessThan(BREAK.from)
  const fast = trekAt(BREAK.wake, { zone: 'slope', mark: 596 })
  fast.track.ridges = []
  const seen = steps(fast, 16, { turn: 0, slide: true })
  expect(seen).toContain('escaped')
  expect(seen).not.toContain('swept')
  // At first the sides are level with the middle, so nobody is caught before knowing why.
  expect(brokenTo(BREAK.from + 1, trail(620) + 40, 620)).toBe(BREAK.from + 1)
  expect(brokenTo(640, trail(660) + 40, 660)).toBeGreaterThan(brokenTo(640, trail(660), 660) + 40)
})

test('sliding is fast downhill and useless uphill', () => {
  const speed = (n: number, slide: boolean) => {
    const w = trekAt(n)
    w.track.ridges = []
    steps(w, 2.6, { turn: 0, slide })
    return w.speed
  }
  expect(slopeAt(trail(650), 650, 0)).toBeLessThan(-0.15)
  expect(speed(632, true)).toBeGreaterThan(9)
  expect(speed(750, true)).toBeLessThan(speed(750, false))
})

test('the ice over the seal takes several stamps, and nobody walks off meanwhile', () => {
  const w = trekAt(302, { zone: 'ice', mark: 180 })
  const seal = w.track.souls.find((s) => s.id === 'seal')!
  w.e = seal.e
  step(w, idle(), DT)
  for (let i = 0; i < STAMPS; i++) {
    expect(help(w)).toBeNull()
    const n = w.n
    steps(w, 0.2)
    expect(w.n).toBe(n)
  }
  expect(help(w)).toBe(seal)
  expect(seal.state).toBe('helped')
})

test('Bugle needs his breath back between two blasts', () => {
  const w = trekAt(100)
  expect(honk(w)).toBe(true)
  expect(honk(w)).toBe(false)
  steps(w, 6.1)
  expect(honk(w)).toBe(true)
})

test('the wind pushes whoever does not steer over the edge of the ridge', () => {
  const w = trekAt(200, { zone: 'ridge', mark: 180, routes: ['ridge'], time: 0 })
  w.e = lane(200, w.routes) + CREST - 0.3
  w.heading = 1.2
  w.speed = 3
  expect(steps(w, 1)).toContain('edge')
  expect(Math.abs(w.e - lane(w.n, w.routes))).toBeLessThan(1)
  expect(ground(lane(300, ['ridge']), 300) - ground(lane(300, ['lake']), 300)).toBeGreaterThan(14)
})

test('in the gorge ice falls on whoever stands under it, and the horn brings it down early', () => {
  const make = () => {
    const w = trekAt(640, { zone: 'gorge', mark: 596, routes: ['lake', 'gorge'] })
    w.e = lane(640, w.routes)
    w.track.drops = [{ e: w.e, n: 641, wake: 8 }, { e: w.e, n: 670, wake: 8 }]
    w.stun = 5
    return w
  }
  expect(steps(make(), 2)).toEqual(expect.arrayContaining(['drop', 'crash', 'struck']))
  const loud = make()
  loud.track.drops.shift()
  expect(honk(loud)).toBe(true)
  const seen = steps(loud, 2)
  expect(seen).toContain('crash')
  expect(seen).not.toContain('struck')
})

test('a fork that lies ahead again after getting up can be decided anew', () => {
  const w = trekAt(300, { zone: 'ice', mark: 180, routes: ['lake'] })
  Object.assign(w, { phase: 'end', ending: 'snow' })
  getUp(w)
  expect(w.routes).toEqual(['lake'])
  Object.assign(w, { phase: 'end', ending: 'snow', mark: 0 })
  getUp(w)
  expect(w.routes).toEqual([])
  w.n = 110
  expect(forkAt(w)).not.toBeNull()
  expect(choosePath(w, 'right')).toBe('ridge')
  expect(forkAt(w)).toBeNull()
})

test('whoever comes from far aside is led into the gorge and onto the ridge, not thrown there', () => {
  for (const [routes, from, to] of [[['lake', 'gorge'], 518, 640], [['ridge'], 110, 200]] as const) {
    for (const aside of [-60, -20, 20, 60]) {
      const w = trekAt(from, { routes: [...routes], zone: 'plain', mark: 830 })
      w.track.ridges = []
      w.track.drops = []
      w.e = lane(from, w.routes) + aside
      while (w.n < to) {
        const { e } = w
        w.strength = 90
        const seen = step(w, { turn: 0, slide: false }, 1 / 60)
        expect(Math.abs(w.e - e)).toBeLessThan(0.5)
        if (w.n < 197) expect(seen).not.toContain('edge')
      }
    }
  }
})
