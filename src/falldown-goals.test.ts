import copy from '../public/falldown/goals.js?raw'
import game from '../public/falldown/game.js?raw'
import source from '../scripts/falldown-goals.js?raw'
import { expect, test } from 'vitest'
// @ts-expect-error a plain script without types
import { byTier, nearHtml, offers, signs, spread, stack, tierOf } from '../scripts/falldown-goals.js'

type Goal = [string, string, string, [number, number, number] | null]
const story: Goal = ['story', 'The maker', 'Chapter 1', [0, 0, -5000]]
const folk: Goal = ['folk', 'Someone who needs help', 'In this land', [30, 0, -300]]
const camp: Goal = ['camp', 'Next camp', 'Rest', [20, 0, -900]]
const dig: Goal = ['dig', 'Buried treasure', 'Supplies', [25, 0, -310]]
const errand: Goal = ['errand', 'Bring wood', 'Camp errand', null]
const me = { x: 0, z: 0, head: 0 }

test('the site has the goals as they are in scripts, and every kind has a look', () => {
  expect(copy).toBe(source)
  const kinds = [...new Set([...game.matchAll(/\bo\.push\(\['(\w+)'/g)].map((m) => m[1]!))]
  const looks = game.match(/^const TK = \{.*$/m)![0]
  expect(kinds.length).toBeGreaterThan(15)
  expect(kinds.filter((k) => !new RegExp(`\\b${k}: \\[`).test(looks))).toEqual([])
})

test('main goals come first, then side goals, each in the order of the game', () => {
  expect(byTier([dig, folk, camp, story]).map((g: Goal) => g[0])).toEqual(['story', 'folk', 'dig', 'camp'])
  expect(['hunt', 'bcn', 'gem'].map(tierOf)).toEqual([0, 1, 2])
})

const run = (o: ReturnType<typeof offers>, seconds: number, goals: Goal[], cur = 'lights', at = me, free = true) => {
  const seen: string[] = []
  for (let t = 0; t < seconds * 10; t++) {
    const g = o.step(0.1, goals, cur, at, free)
    if (g && seen.at(-1) !== g[0]) seen.push(g[0])
  }
  return seen
}

test('a main goal is offered from anywhere, a side goal when near, small things never, and each once', () => {
  const far: Goal = ['bcn', 'A dark beacon', '', [0, 0, -2000]]
  const o = offers(2700)
  expect(run(o, 20, [dig, camp, folk, story, far])).toEqual([])
  expect(run(o, 300, [dig, camp, folk, story, far])).toEqual(['story', 'folk'])
  expect(run(o, 60, [far], 'lights', { ...me, z: -1700 })).toEqual(['bcn'])
})

test('what is tracked already is not offered', () => {
  expect(run(offers(2700), 100, [story], 'story')).toEqual([])
})

test('an offer cut short by a fight comes back, and a taken one does not', () => {
  const o = offers(2700)
  run(o, 26, [story])
  expect(o.now[0]).toBe('story')
  run(o, 1, [story], 'fight', me, false)
  expect(o.now).toBe(null)
  expect(run(o, 7, [story])).toEqual(['story'])
  expect(o.take()).toBe('story')
  expect(o.take()).toBe(null)
  expect(run(o, 200, [story])).toEqual([])
})

test('icons at the same place are moved apart and stay on the map', () => {
  const put = spread(Array.from({ length: 9 }, () => ({ x: 130, y: 20 })), { x: 86, y: 320 })
  for (const [i, a] of put.entries()) {
    expect(a.x >= 17 && a.x <= 133 && a.y >= 17 && a.y <= 363).toBe(true)
    for (const b of put.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(32)
  }
})

const looks = Object.fromEntries(['story', 'folk', 'camp', 'dig', 'errand', 'mark'].map((k) => [k, [k, '#fff', 'M0 0']]))
const show = (more: object) => {
  document.body.innerHTML = nearHtml({ goals: [story, folk, camp, dig, errand], tracked: 'auto', cur: 'lights', me, looks, dist: () => '1 m', lane: () => 0, shore: () => -112, earth: false, ...more })
  const kinds = (sel: string) => [...document.querySelectorAll<HTMLElement>(`${sel} [data-goal]`)].map((b) => b.dataset.goal)
  return { map: kinds('.nearmap'), list: kinds('.nearlist'), text: document.body.textContent }
}

test('the map shows what is near, and the list also a main goal without a place', () => {
  const s = show({})
  expect(s.map).toEqual(['folk', 'dig', 'camp'])
  expect(s.list).toEqual(['errand', 'folk', 'dig', 'camp'])
  expect(s.text).toContain('1 more, further away')
})

test('the tracked goal is there however far it is, first, with a way back to automatic', () => {
  const s = show({ tracked: 'story' })
  expect(s.list).toEqual(['story', 'errand', 'folk', 'dig', 'camp', 'auto'])
  expect(s.map).toContain('story')
})

test('down on Earth only what is there is shown', () => {
  expect(show({ earth: true, goals: [story, folk, camp, ['mark', 'Landmark', '', [900, 0, 50]]] }).map).toEqual(['camp', 'mark'])
})

const near = (goals: Goal[], more = {}) => signs(goals, { cur: 'lights', me, earth: false, was: new Set(), most: 4, ...more }).map((q: [Goal, number]) => q[0][0])

test('goals close by get a sign in the world, not the tracked one and not what has no place', () => {
  expect(near([story, errand, camp, dig, folk])).toEqual(['folk', 'dig'])
  expect(near([dig, folk], { cur: 'folk' })).toEqual(['dig'])
  expect(near([dig, folk], { most: 1 })).toEqual(['folk'])
  expect(near([['wild', 'Photograph a sheep', 'None in sight yet. Keep driving', [0, 0, -220]]])).toEqual([])
  expect(near([dig, ['mark', 'Landmark', '', [90, 0, 0]]], { earth: true })).toEqual(['mark'])
})

test('a sign at the edge of its reach does not flicker', () => {
  const edge: Goal = ['camp', 'Next camp', '', [0, 0, -680]]
  expect(near([edge])).toEqual([])
  expect(near([edge], { was: new Set(['camp']) })).toEqual(['camp'])
})

test('signs that would cover each other are stacked', () => {
  expect(stack([[100, 200, 40, 50], [110, 210, 40, 50], [300, 200, 40, 50]], [])).toEqual([200, 148, 200])
  expect(stack([[100, 200, 40, 50]], [[100, 190, 84, 84]])).toEqual([138])
})

test('nothing that places markers makes the browser lay out the page for every picture', () => {
  for (const name of ['pin(mk', 'stepSigns(dt', 'stepTrack(dt']) {
    const at = game.indexOf(`function ${name}`)
    const body = game.slice(at, game.indexOf('\n}\n', at))
    expect(at).toBeGreaterThan(0)
    expect(body).not.toMatch(/innerWidth|innerHeight|offset(Width|Height)|getComputedStyle/)
  }
})
