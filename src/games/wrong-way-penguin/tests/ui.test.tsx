import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, test, vi, type MockInstance } from 'vitest'
import { App } from '../../../App'
import { Game } from '../game'
import { startTrek } from '../rules/world'
import WrongWayPenguin from '../ui/WrongWayPenguin'

// jsdom has no WebGL. The rules and the screens run without it.
vi.mock('../view/stage', () => ({
  BUGLE: 16,
  Stage: class {
    draw() {}
    jump() {}
    hit() {}
    dispose() {}
  },
}))

let chosen: MockInstance<Game['choose']>
/** The game that the component made, known from the first choice on. */
let game: Game
function pick(name: RegExp) {
  fireEvent.click(screen.getByRole('button', { name }))
  game = chosen.mock.contexts[0] as Game
}
beforeEach(() => {
  vi.restoreAllMocks()
  vi.stubGlobal('requestAnimationFrame', () => 0)
})
function open() {
  chosen = vi.spyOn(Game.prototype, 'choose')
  return render(<WrongWayPenguin />)
}
const pass = (seconds: number) =>
  act(() => {
    for (let t = 0; t < seconds; t += 0.1) game.advance(0.1)
  })

test('the choice comes first, then the penguin loses its way', () => {
  open()
  expect(screen.getByRole('button', { name: /go to the camp/i })).toBeTruthy()
  pick(/go back fishing/i)
  expect(game.world).toMatchObject({ phase: 'crossing', goal: 'sea' })
  pass(40)
  expect(game.world.phase).toBe('trek')
  expect(screen.getByRole('meter', { name: 'Strength' })).toBeTruthy()
})

test('holding a key reaches the camp, which is kept, and the mountains stay open', () => {
  open()
  pick(/go to the camp/i)
  for (let i = 0; i < 400 && game.world.phase === 'crossing'; i++) {
    const right = game.world.heading < Math.PI / 2
    fireEvent[right ? 'keyDown' : 'keyUp'](window, { code: 'ArrowRight' })
    pass(0.1)
  }
  expect(screen.getByRole('heading', { name: 'Home at the camp' })).toBe(document.activeElement)
  expect(JSON.parse(localStorage.getItem('wrong-way-penguin')!).found).toEqual(['camp'])
  fireEvent.click(screen.getByRole('button', { name: /mountains anyway/i }))
  expect(game.world).toMatchObject({ phase: 'trek', gift: 'camp' })
})

test('pausing stops the walk and lets go of the keys', () => {
  open()
  pick(/fishing/i)
  act(() => startTrek(game.world))
  fireEvent.keyDown(window, { code: 'Space' })
  pass(1)
  expect(game.world.sliding).toBe(true)
  fireEvent.keyDown(window, { code: 'KeyP' })
  expect(screen.getByRole('heading', { name: 'Paused' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Walk on' }))
  pass(0.2)
  expect(game.world.sliding).toBe(false)
})

test('lying down offers to get up again', () => {
  open()
  pick(/fishing/i)
  act(() => {
    startTrek(game.world)
    Object.assign(game.world, { routes: ['lake'], n: 300, mark: 180, zone: 'ice', strength: 0.01 })
  })
  pass(0.2)
  fireEvent.click(screen.getByRole('button', { name: 'Get up again' }))
  expect(game.world).toMatchObject({ phase: 'trek', n: 180 })
  expect(screen.queryByRole('heading', { name: /lie down/ })).toBeNull()
})

test('E helps whoever is near, and the ending remembers it', () => {
  open()
  pick(/fishing/i)
  act(() => {
    startTrek(game.world)
    const chick = game.world.track.souls[0]!
    Object.assign(game.world, { n: chick.n, e: chick.e })
  })
  pass(0.1)
  expect(screen.getByRole('button', { name: /show it the way home/i })).toBeTruthy()
  fireEvent.keyDown(window, { code: 'KeyE' })
  expect(game.world.track.souls[0]!.state).toBe('helped')
  act(() => {
    for (const s of game.world.track.souls.slice(1)) s.state = 'helped'
    Object.assign(game.world, { routes: ['lake', 'slope'], n: 899.9, busy: 0, speed: 3 })
  })
  pass(0.3)
  expect(screen.queryByRole('heading', { name: 'Not alone' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
  expect(screen.getByRole('heading', { name: 'Not alone' })).toBeTruthy()
  expect(screen.getAllByText('You stopped')).toHaveLength(6)
})

test('at a fork the walk waits for a choice, and a key that is still held is none', () => {
  open()
  pick(/fishing/i)
  act(() => {
    startTrek(game.world)
    Object.assign(game.world, { n: 105.9, speed: 3 })
  })
  fireEvent.keyDown(window, { code: 'ArrowRight' })
  pass(1)
  const { n, strength } = game.world
  fireEvent.keyDown(window, { code: 'ArrowRight', repeat: true })
  pass(1)
  expect(game.world).toMatchObject({ n, strength, routes: [] })
  fireEvent.click(screen.getByRole('button', { name: /along the ridge/i }))
  pass(1)
  expect(game.world.routes).toEqual(['ridge'])
  expect(game.world.n).toBeGreaterThan(n)
  act(() => void Object.assign(game.world, { n: 514, speed: 3 }))
  pass(0.2)
  fireEvent.keyUp(window, { code: 'ArrowRight' })
  fireEvent.keyDown(window, { code: 'ArrowLeft' })
  expect(game.world.routes).toEqual(['ridge', 'gorge'])
})

test('the button and F both fill the screen', () => {
  const ask = vi.fn(() => Promise.resolve())
  Object.defineProperty(document, 'fullscreenEnabled', { value: true, configurable: true })
  document.documentElement.requestFullscreen = ask
  open()
  fireEvent.click(screen.getByRole('button', { name: 'Full screen' }))
  fireEvent.keyDown(window, { code: 'KeyF' })
  expect(ask).toHaveBeenCalledTimes(2)
  Reflect.deleteProperty(document, 'fullscreenEnabled')
})

test('the entry page links to the game', () => {
  window.location.hash = ''
  render(<App />)
  expect(screen.getByRole('link', { name: /wrong way, penguin/i }).getAttribute('href')).toBe('#/wrong-way-penguin')
})
