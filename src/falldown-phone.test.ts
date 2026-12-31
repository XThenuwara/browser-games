import copy from '../public/falldown/phone.js?raw'
import game from '../public/falldown/game.js?raw'
import page from '../public/falldown/index.html?raw'
import source from '../scripts/falldown-phone.js?raw'
import { fireEvent } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
// @ts-expect-error a plain script without types
import { forTouch, start, stickAt } from '../scripts/falldown-phone.js'

const KEY = /\b(press|hold) (<b>)?([A-Z]|Shift|Space)\b(?!')/i

test('the site has the controls as they are in scripts', () => {
  expect(copy).toBe(source)
  expect(page.indexOf('src="phone.js"')).toBeGreaterThan(page.indexOf('src="game.js"'))
})

test('no hint in the whole game tells a phone to press a key', () => {
  const hints = game.match(/[^'`"\n]{0,80}\b(?:[Pp]ress|[Hh]old) (?:<b>)?(?:[A-Z]|Shift|Space)\b(?!')[^'`"\n]{0,60}/g)!
  expect(hints.length).toBeGreaterThan(50)
  expect(hints.map((h) => forTouch(h)).filter((h) => KEY.test(h))).toEqual([])
})

test('hints name the button that is there', () => {
  expect(forTouch('Bite! Press F')).toBe('Bite! Tap Reel in')
  expect(forTouch('Raiders. Hold F to fire, X to change weapon')).toBe('Raiders. Hold Fire, Swap to change weapon')
  expect(forTouch('Rotors out. Hold Shift to land')).toBe('Rotors out. Hold Down to land')
  expect(forTouch('or press <kbd>Z</kbd> to rest')).toBe('or tap Rest')
  expect(forTouch('Someone is blocking the road. Press E beside them to talk')).toBe('Someone is blocking the road. Tap Talk beside them')
  expect(forTouch('You can build the mast. Press E', 'Camp')).toBe('You can build the mast. Tap Camp')
  expect(forTouch('Press on, brave robot')).toBe('Press on, brave robot')
})

test('the stick is quiet in the middle, gentle near it and full at the edge', () => {
  expect(stickAt(3, -3, 50)).toMatchObject({ turn: 0, go: false, brake: false })
  expect(stickAt(20, 0, 50).turn).toBeLessThan(0.3)
  expect(stickAt(90, 0, 50)).toMatchObject({ x: 50, turn: 1, go: false })
  expect(stickAt(-90, 0, 50).turn).toBe(-1)
  expect(stickAt(0, -50, 50)).toMatchObject({ turn: 0, go: true })
  expect(stickAt(0, 50, 50)).toMatchObject({ brake: true, go: false })
})

const fake = () => ({
  keys: new Set<string>(), press: vi.fn(), PADS: { x: 0 }, S: { mode: 'ride', rest: null }, trail: { guns: {}, gun: '', shock: 0, bat: 100 },
  fight: { n: 0 }, lk: { st: 0 }, meet: { near: false }, TV: { near: false }, spot: null as number | null, paused: false,
  GUNS: [['bolt', 'Bolt launcher'], ['arc', 'Arc coil']], inv: () => false, has: () => false,
})
const button = (act: string) => document.querySelector<HTMLElement>(`[data-act=${act}]`)!

beforeEach(() => {
  vi.useFakeTimers()
  document.body.innerHTML = ['touch', 'track', 'hint', 'msg', 'side', 'body', 'news', 'up', 'paint', 'restb', 'scanb', 'card', 'forms'].map((id) => `<div id="${id}"></div>`).join('')
  for (const id of ['up', 'paint', 'restb', 'scanb']) document.getElementById(id)!.hidden = true
})
afterEach(() => {
  vi.useRealTimers()
  document.documentElement.className = ''
})

test('Boost holds Go as well, and Go stays held by the other finger', () => {
  const fd = fake()
  start(fd)
  fireEvent.pointerDown(button('go'))
  fireEvent.pointerDown(button('boost'))
  expect([...fd.keys].sort()).toEqual(['KeyW', 'ShiftLeft'])
  fireEvent.pointerUp(button('boost'))
  expect([...fd.keys]).toEqual(['KeyW'])
  fireEvent.pointerUp(button('go'))
  expect(fd.keys.size).toBe(0)
})

test('in the air the same button only goes down', () => {
  const fd = fake()
  fd.S.mode = 'fly'
  start(fd)
  expect(button('boost').textContent).toBe('Down')
  fireEvent.pointerDown(button('boost'))
  expect([...fd.keys]).toEqual(['ShiftLeft'])
})

test('buttons come and go with what can be done, and let go of their key', () => {
  const fd = fake()
  start(fd)
  for (const act of ['talk', 'fire', 'reel', 'shock', 'swap', 'jump', 'up']) expect(button(act).hidden, act).toBe(true)
  Object.assign(fd.trail, { guns: { bolt: 1, arc: 1 }, gun: 'bolt', shock: 1 })
  fd.fight.n = 2
  fd.spot = 0
  vi.advanceTimersByTime(100)
  expect(button('fire').textContent).toBe('FireBolt')
  expect(button('swap').hidden).toBe(false)
  expect(button('talk').textContent).toBe('Camp')
  fireEvent.pointerDown(button('fire'))
  expect(fd.keys.has('KeyF')).toBe(true)
  fd.fight.n = 0
  vi.advanceTimersByTime(100)
  expect(button('fire').hidden).toBe(true)
  expect(fd.keys.size).toBe(0)
})

test('opening a menu lets go of everything', () => {
  const fd = fake()
  start(fd)
  fireEvent.pointerDown(button('go'))
  fd.paused = true
  vi.advanceTimersByTime(100)
  expect(fd.keys.size).toBe(0)
})

test('resting is offered when the battery is getting low, and the way back only where it leads somewhere else', () => {
  const fd = fake()
  start(fd)
  const [rest, up] = ['restb', 'up'].map((id) => document.getElementById(id)!)
  rest!.hidden = up!.hidden = false
  rest!.textContent = 'Rest +10%'
  up!.textContent = 'Go home'
  vi.advanceTimersByTime(100)
  expect(button('rest').hidden).toBe(true)
  expect(button('back').hidden).toBe(true)
  fd.trail.bat = 40
  up!.textContent = 'Back to the trail'
  vi.advanceTimersByTime(100)
  expect(button('rest').textContent).toBe('Rest')
  expect(button('back').textContent).toBe('Back to trail')
})

test('the vehicle in use opens the others, and choosing one closes them', () => {
  document.getElementById('forms')!.innerHTML = '<button aria-pressed="true">Cart</button><button aria-pressed="false">Drone</button><button id="cruise">Cruise</button>'
  start(fake())
  const forms = document.getElementById('forms')!
  const [cart, drone, cruise] = [...forms.children] as HTMLElement[]
  const used = vi.fn()
  for (const b of [cart, drone, cruise]) b!.onclick = used
  fireEvent.click(cart!)
  expect(forms.className).toBe('open')
  expect(used).not.toHaveBeenCalled()
  fireEvent.click(drone!)
  expect(forms.className).toBe('')
  expect(used).toHaveBeenCalledOnce()
  fireEvent.click(cruise!)
  expect(forms.className).toBe('')
  expect(used).toHaveBeenCalledTimes(2)
})
