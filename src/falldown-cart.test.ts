import copy from '../public/falldown/cart.js?raw'
import game from '../public/falldown/game.js?raw'
import source from '../scripts/falldown-cart.js?raw'
import { expect, test } from 'vitest'
// @ts-expect-error a plain script without types
import { aim, feel, FULL, handling, HELP, lucky, range, rescue, specHtml, STRIKE, stopWay, topSpeed, turnRadius, WARN } from '../scripts/falldown-cart.js'

const none = { rest: 0, battery: 0, motor: 0, steer: 0 }

test('the site has the cart as it is in scripts', () => {
  expect(copy).toBe(source)
})

test('handling grows with the steering kit, a little with every other upgrade, and ends at 10', () => {
  expect(handling(none)).toBe(1)
  expect(handling({ ...none, steer: 1 })).toBe(2)
  expect(handling({ ...none, motor: 1 })).toBeCloseTo(1.1)
  expect(handling({ rest: 6, battery: 10, motor: 6, rotors: 10, pack: 8, steer: 6 })).toBe(10)
})

test('each level turns tighter, slides less and stops sooner, and a new cart is easier than before', () => {
  for (let e = 1; e < 10; e++) {
    expect(turnRadius(e + 1)).toBeLessThan(turnRadius(e))
    expect(stopWay(e + 1)).toBeLessThan(stopWay(e))
    expect(feel(e + 1).grab).toBeGreaterThan(feel(e).grab)
  }
  const f = feel(1)
  expect(Math.min(f.turn, f.grab, f.stop)).toBeGreaterThan(1)
  expect(Math.max(f.fade, f.rough)).toBeLessThanOrEqual(1)
})

test('the top speed in the stats is where pull and drag are equal', () => {
  const v = topSpeed(18, 7)
  expect(7 * (1.05 - v / 18)).toBeCloseTo(0.004 * v * v + 0.25, 3)
  expect(topSpeed(31, 7)).toBeGreaterThan(v)
  expect(range(200, v)).toBeCloseTo(2 * range(100, v))
})

test('a low battery gets a cell half of the time and a storm otherwise, and one hit in ten is lucky', () => {
  const l = Array.from({ length: 1000 }, (_, i) => i / 1000)
  expect(l.filter((r) => rescue(r) === 'cell').length).toBe(500)
  expect(l.filter(lucky).length).toBe(100)
  expect(FULL).toBe(4)
})

test('lightning strikes around the place the cart is heading for, and can miss', () => {
  expect(aim({ x: 5, z: 0 }, { x: 0, z: -10 }, 0, 0)).toEqual([5, -10 * WARN])
  const [x] = aim({ x: 0, z: 0 }, { x: 0, z: 0 }, 1, 0)
  expect(x).toBeGreaterThan(STRIKE)
})

test('stats stay inside their bars', () => {
  expect(specHtml([['A', 1, 'm', 7, ''], ['B', 1, 'm', -1, '']]).match(/width:\d+%/g)).toEqual(['width:100%', 'width:3%'])
})

test('companions come in the order the game knows, each for more help than the last', () => {
  const order = [...game.match(/^const PALS = \[\n(?: {2}\['\w+'.*\n?)+/m)![0].matchAll(/^ {2}\['(\w+)'/gm)].map((m) => m[1]!)
  expect(Object.keys(HELP)).toEqual(order)
  expect(Object.values(HELP)).toEqual([...(Object.values(HELP) as number[])].sort((a, b) => a - b))
})

test('nothing lowers a battery that holds more than its usual charge by charging it', () => {
  expect(game).not.toMatch(/trail\.bat = Math\.min\(capOf\(\)/)
})
