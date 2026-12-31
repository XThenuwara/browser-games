import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, test, vi, type MockInstance } from 'vitest'
import { App } from '../../../App'
import { LEAVE } from '../../../leave'
import { Game } from '../game'
import { lane } from '../rules/land'
import { alongWay } from '../rules/souls'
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

/** On the trek next to somebody, by number along the lake. */
function meet(i: number, more = {}) {
  open()
  pick(/fishing/i)
  act(() => {
    startTrek(game.world)
    game.world.routes = ['lake', 'slope']
    const s = alongWay(game.world.track.souls, game.world.routes)[i]!
    Object.assign(game.world, { n: s.n, e: s.e, spotted: 6, speed: 0 }, more)
  })
  pass(0.1)
}
const kept = () => JSON.parse(localStorage.getItem('wrong-way-penguin') ?? '{}') as { found?: string[]; bestKm?: number; muted?: boolean }

test('the arrows on the two answers can be pressed on the keyboard', () => {
  chosen = vi.spyOn(Game.prototype, 'choose')
  render(<WrongWayPenguin />)
  fireEvent.keyDown(window, { code: 'ArrowRight', repeat: true })
  expect(chosen).not.toHaveBeenCalled()
  fireEvent.keyDown(window, { code: 'ArrowRight' })
  expect(chosen).toHaveBeenCalledWith('camp')
})

test('strength is a number, also above the usual full', () => {
  open()
  pick(/fishing/i)
  act(() => startTrek(game.world, 'sea'))
  pass(0.2)
  expect(screen.getByRole('meter', { name: 'Strength' }).getAttribute('value')).toBe('130')
  expect(screen.getByText('130')).toBeTruthy()
})

test('the buttons say what really changes', () => {
  meet(1, { strength: 95.5 })
  expect(screen.getByRole('button', { name: /take its catch/i }).textContent).toContain('gives 4 strength')
  act(() => void (game.world.strength = 4.5))
  pass(0.1)
  const before = Math.ceil(game.world.strength)
  const button = screen.getByRole('button', { name: /bite through the rope/i })
  expect(button.textContent).toContain(`costs ${before - 1} strength`)
  fireEvent.click(button)
  expect(game.world.strength).toBe(1)
})

test('nobody can be helped while the penguin lies dazed, and the button shows it', () => {
  meet(1, { stun: 0.5 })
  const button = () => screen.getByRole<HTMLButtonElement>('button', { name: /bite through/i })
  expect(button().disabled).toBe(true)
  pass(0.6)
  expect(button().disabled).toBe(false)
})

test('stamping on the ice can be stopped again', () => {
  meet(2)
  fireEvent.click(screen.getByRole('button', { name: /break the ice/i }))
  fireEvent.click(screen.getByRole('button', { name: /stamp/i }))
  expect(game.world.stamps).toBeGreaterThan(0)
  fireEvent.click(screen.getByRole('button', { name: /leave it/i }))
  const { n } = game.world
  pass(1)
  expect(game.world).toMatchObject({ stamps: 0 })
  expect(game.world.n).toBeGreaterThan(n)
  expect(game.world.track.souls.find((s) => s.id === 'seal')!.state).toBe('waiting')
})

test('the horn button rests while Bugle has no breath', () => {
  meet(2)
  const honk = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Honk' })
  act(() => void (game.world.breath = 0))
  pass(0.1)
  fireEvent.click(honk())
  pass(0.1)
  expect(honk().disabled).toBe(true)
})

test('a walk can be started over from the pause, and counts as far as it came', () => {
  meet(2)
  fireEvent.keyDown(window, { code: 'Escape' })
  fireEvent.click(screen.getByRole('button', { name: 'Back to the choice' }))
  expect(game).toMatchObject({ paused: false, world: { phase: 'choice' } })
  expect(kept().bestKm).toBeGreaterThan(20)
  expect(screen.getByText(/Furthest walk: 23 km/)).toBeTruthy()
})

test('leaving in the middle of the trek stops first and leaves the second time', () => {
  meet(1)
  const leave = () => {
    let gone = false
    act(() => void (gone = window.dispatchEvent(new Event(LEAVE, { cancelable: true }))))
    return gone
  }
  expect(leave()).toBe(false)
  expect(screen.getByRole('heading', { name: 'Paused' })).toBeTruthy()
  expect(leave()).toBe(true)
})

test('lost graphics stop the walk and say so', () => {
  meet(1)
  const host = document.querySelector('.wp > div')!
  act(() => void host.dispatchEvent(new Event('webglcontextlost')))
  expect(screen.getByText(/graphics were interrupted/i)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Walk on' }))
  fireEvent.keyDown(window, { code: 'KeyP' })
  expect(game.paused).toBe(true)
  expect(screen.getByRole('button', { name: 'Reload the page' })).toBeTruthy()
  act(() => void host.dispatchEvent(new Event('webglcontextrestored')))
  fireEvent.click(screen.getByRole('button', { name: 'Walk on' }))
  expect(game.paused).toBe(false)
})

test('an ending found in another tab is not lost, and a browser that keeps nothing says so', () => {
  meet(1)
  localStorage.setItem('wrong-way-penguin', JSON.stringify({ found: ['sea'], bestKm: 50, muted: false }))
  fireEvent.click(screen.getByRole('button', { name: 'Sound on' }))
  expect(kept()).toEqual({ found: ['sea'], bestKm: 50, muted: true })
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('full')
  })
  act(() => void (game.world.strength = 0.001))
  pass(0.2)
  expect(screen.getByText(/does not keep them/)).toBeTruthy()
  expect(screen.getByText(/takes you back to the start, with 75 strength/)).toBeTruthy()
})

test('a walk goes on after the page was closed, and is gone once it arrived', () => {
  const first = render(<WrongWayPenguin />)
  expect(screen.queryByRole('button', { name: /go on with your walk/i })).toBeNull()
  first.unmount()
  meet(1)
  fireEvent.keyDown(window, { code: 'KeyE' })
  act(() => void Object.assign(game.world, { routes: ['lake'], n: 179.9, e: lane(179.9, ['lake']), busy: 0, speed: 3, strength: 64 }))
  pass(0.3)
  expect(game.world.zone).toBe('ice')
  fireEvent.keyDown(window, { code: 'KeyP' })
  expect(screen.getByText(/go on later from the start of this stretch, at kilometre 14/)).toBeTruthy()
  expect(screen.getByText(/So far you helped 1/)).toBeTruthy()
  cleanup()

  const resumed = vi.spyOn(Game.prototype, 'resume')
  render(<WrongWayPenguin />)
  fireEvent.click(screen.getByRole('button', { name: /go on with your walk/i }))
  game = resumed.mock.contexts[0] as Game
  expect(game.world).toMatchObject({ phase: 'trek', n: 180, zone: 'ice', routes: ['lake'] })
  expect(Math.round(game.world.strength)).toBe(64)
  expect(game.world.track.souls[1]!.state).toBe('helped')
  act(() => void Object.assign(game.world, { routes: ['lake', 'slope'], n: 899.95, e: 0, speed: 3 }))
  pass(0.3)
  fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
  fireEvent.click(screen.getByRole('button', { name: 'Back to the choice' }))
  expect(screen.queryByRole('button', { name: /go on with your walk/i })).toBeNull()
})

test('what was found can be forgotten, after one more question', () => {
  localStorage.setItem('wrong-way-penguin', JSON.stringify({ found: ['sea'], bestKm: 50, muted: true }))
  open()
  fireEvent.click(screen.getByRole('button', { name: 'Forget them' }))
  fireEvent.click(screen.getByRole('button', { name: 'Keep them' }))
  expect(kept().found).toEqual(['sea'])
  fireEvent.click(screen.getByRole('button', { name: 'Forget them' }))
  fireEvent.click(screen.getByRole('button', { name: /yes, forget/i }))
  expect(kept()).toEqual({ found: [], bestKm: 0, muted: true })
  expect(screen.queryByText(/Endings found/)).toBeNull()
})

test('the last card does not claim more than was done', () => {
  meet(1)
  act(() => {
    alongWay(game.world.track.souls, game.world.routes).forEach((s, i) => (s.state = i < 4 ? 'helped' : 'passed'))
    Object.assign(game.world, { n: 899.95, e: 0, speed: 3, strength: 90 })
  })
  pass(0.3)
  fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
  expect(screen.getByRole('heading', { name: 'Not alone' })).toBeTruthy()
  expect(screen.getByText(/stopped for more of them than it left behind/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Back to the choice' }))
  expect(screen.getByText(/1 of 4 \(Not alone\)/)).toBeTruthy()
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
  expect(screen.getByRole('link', { name: /falldown/i }).getAttribute('href')).toBe('/falldown/index.html')
})
