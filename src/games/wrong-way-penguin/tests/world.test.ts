import { expect, test } from 'vitest'
import { readJournal } from '../rules/journal'
import { lane } from '../rules/land'
import { BRIDGE, TREK } from '../rules/track'
import { SOULS } from '../rules/souls'
import { choose, getUp, help, LEAP, newWorld, RESTED, SHORE, sideOf, startTrek, step, take, type Goal } from '../rules/world'
import { DT, idle, run } from './bots'

test.each<Goal>(['sea', 'camp'])('whoever sets out for the %s and does nothing ends up walking to the mountains', (goal) => {
  const w = newWorld(1)
  step(w, idle(), 1)
  expect(w.phase).toBe('choice')
  choose(w, goal)
  const seen = new Set<string>()
  for (let t = 0; t < 60 && w.phase === 'crossing'; t += DT) for (const h of step(w, idle(), DT)) seen.add(h)
  expect(w.phase).toBe('trek')
  expect([...seen]).toEqual(['daze', 'turned'])
})

test.each<Goal>(['sea', 'camp'])('steering against it brings the penguin to the %s', (goal) => {
  const w = newWorld(1)
  choose(w, goal)
  const want = goal === 'sea' ? -Math.PI / 2 : Math.PI / 2
  run(w, (p) => ({ turn: Math.abs(want - p.heading) < 0.03 ? 0 : Math.sign(want - p.heading), slide: false }), 60)
  expect(w.ending).toBe(goal)
  expect(Math.abs(w.e)).toBeGreaterThanOrEqual(SHORE)
})

test('helping costs strength but never the last of it, and taking gives some', () => {
  const w = newWorld(2)
  startTrek(w)
  const [old, rope] = [w.track.souls.find((s) => s.id === 'old')!, w.track.souls.find((s) => s.id === 'rope')!]
  Object.assign(w, { near: old, strength: 5 })
  expect(help(w)).toBe(old)
  expect(w.strength).toBe(1)
  expect(help(w)).toBeNull()
  Object.assign(w, { near: rope, busy: 0 })
  expect(take(w)).toBe(rope)
  expect(w.strength).toBe(1 + SOULS.rope.take!.gain)
  Object.assign(w, { near: w.track.souls[0], busy: 0 })
  expect(take(w)).toBeNull()
})

test('a fast slide carries over a narrow crack but not over a wide one', () => {
  const w = newWorld(3)
  for (const wide of [false, true]) {
    startTrek(w)
    const c = w.track.cracks.find((k) => k.wide === wide && k.n < 320 && k.reach > 11)!
    Object.assign(w, { n: c.n - 0.05, e: c.bridge > 0 ? c.bridge - BRIDGE - 2 : c.bridge + BRIDGE + 2, speed: LEAP + 1, sliding: true, zone: 'ice', mark: 180, routes: ['lake'] })
    expect(step(w, { turn: 0, slide: true }, DT).includes('fall')).toBe(wide)
  }
})

test('getting up goes on from the last stretch', () => {
  const w = newWorld(4)
  startTrek(w)
  Object.assign(w, { routes: ['lake'], n: 450, mark: 400, zone: 'storm', strength: 0.001 })
  step(w, idle(), DT)
  expect(w.ending).toBe('snow')
  getUp(w)
  expect(w).toMatchObject({ phase: 'trek', ending: null, n: 400, zone: 'storm' })
  expect(w.strength).toBeGreaterThan(50)
})

test('the sea and the camp both help on the way', () => {
  const after = (gift: Goal | null) => {
    const w = newWorld(5)
    startTrek(w, gift)
    return run(w, idle, 5).strength
  }
  expect(after('sea')).toBeGreaterThan(after(null))
  expect(after('camp')).toBeGreaterThan(after(null))
})

test('the pass ends the way', () => {
  const w = newWorld(6)
  startTrek(w)
  Object.assign(w, { n: TREK - 1 })
  expect(run(w, idle, 5).phase).toBe('end')
})

test.each(['nonsense', 'null', '{"found":"sea","bestKm":"far"}'])('a damaged journal (%s) starts empty', (raw) => {
  localStorage.setItem('wrong-way-penguin', raw)
  expect(readJournal()).toEqual({ found: [], bestKm: 0, muted: false })
})

test('the hint names the side on which somebody is once the penguin gets there along the flags', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const w = newWorld(seed)
    startTrek(w)
    for (const s of w.track.souls) {
      w.routes = s.via === 'ridge' ? ['ridge'] : []
      const there = s.e < lane(s.n, w.routes) ? 'left' : 'right'
      Object.assign(w, { n: s.n - 42, e: lane(s.n - 42, w.routes) })
      expect(sideOf(w, s)).toBe(there)
    }
  }
})

test('getting up starts rested and with nothing left over from before', () => {
  const w = newWorld(4)
  startTrek(w)
  Object.assign(w, { routes: ['lake'], n: 450, mark: 400, zone: 'storm', strength: 0.001, busy: 2, breath: 5 })
  step(w, idle(), DT)
  getUp(w)
  expect(w).toMatchObject({ strength: RESTED, busy: 0, breath: 0 })
})
