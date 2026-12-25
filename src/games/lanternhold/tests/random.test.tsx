import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../../../App'
import { BUILDINGS } from '../rules/buildings'
import { canPlaceAt, capacity, countOf, hallLevel, RESOURCES } from '../rules/economy'
import { ORES } from '../rules/tiers'
import { GOALS } from '../rules/goals'
import { createRng } from '../rules/rng'
import { parse, SAVE_KEY, serialize } from '../rules/save'
import { newGame } from '../rules/state'
import type { BuildingKind, SaveState } from '../rules/types'

/**
 * Presses whatever can be pressed, in an order nobody would think of. After every step the hold
 * must be one the rules allow and one that loads again.
 */
const seen = vi.hoisted(() => ({ pointer: { x: 19, y: 19 }, seed: 1 }))
vi.mock('../view/stage', async (original) => {
  const real = await original<typeof import('../view/stage')>()
  const { stubStage } = await import('./stubStage')
  return { ...real, Stage: stubStage(seen.pointer) }
})
vi.mock('../rules/rng', async (original) => ({ ...(await original<typeof import('../rules/rng')>()), newSeed: () => seen.seed++ }))

const KEYS = ['Escape', 'Enter', 'Space', 'KeyC', 'KeyQ', 'KeyE', 'KeyF', 'KeyT', 'KeyR', 'KeyG', 'Tab', 'Digit1', 'Digit2', 'Digit4', 'Digit6', 'Digit7', 'Digit8', 'KeyP', 'KeyH']

function rich(): SaveState {
  const s = newGame(Date.now())
  s.introSeen = true
  s.buildings.find((b) => b.kind === 'hall')!.level = 5
  let x = 0
  for (const kind of ['stonevault', 'embervault', 'barracks', 'forge', 'arrow', 'frost', 'workbench', 'camp'] as BuildingKind[]) {
    s.buildings.push({ id: s.nextId++, kind, level: 4, x, y: 0, work: null, stored: 0 })
    x += BUILDINGS[kind].size
  }
  s.resources = { stone: 30000, ember: 30000 }
  s.sigils = 30
  for (const ore of ORES) s.ores[ore] = 20
  Object.assign(s.army, { footman: 4, slinger: 3, sapper: 2 })
  s.stats.dungeonsCleared = 1
  return s
}

const LARGEST = Object.fromEntries(RESOURCES.map((r) => [r, Math.max(...GOALS.map((g) => g.reward[r] ?? 0))])) as Record<(typeof RESOURCES)[number], number>
function check(s: SaveState, before: string) {
  const at = `after ${before}`
  for (const r of RESOURCES) {
    expect(s.resources[r], `${r} ${at}`).toBeGreaterThanOrEqual(0)
    // A goal pays in full, also into a full vault.
    expect(s.resources[r], `${r} ${at}`).toBeLessThanOrEqual(capacity(s, r) + LARGEST[r])
  }
  for (const [k, n] of [...Object.entries(s.ores), ...Object.entries(s.army), ['sigils', s.sigils] as const]) expect(Number.isInteger(n) && n >= 0, `${k} ${n} ${at}`).toBe(true)
  for (const b of s.buildings) {
    expect(canPlaceAt(s, b.kind, b.x, b.y, [b.id]), `${b.kind} stands free ${at}`).toBe(true)
    expect(countOf(s, b.kind), `${b.kind} ${at}`).toBeLessThanOrEqual(BUILDINGS[b.kind].limit[hallLevel(s) - 1]!)
  }
  expect(parse(serialize(s)), at).toEqual(s)
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'] })
  localStorage.clear()
  window.location.hash = '#/lanternhold'
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('random play', () => {
  const seeds = String(import.meta.env.VITE_SEEDS ?? '2,3,7,9').split(',').map(Number)
  it.each(seeds)('breaks nothing, seed %i', async (seed) => {
    const steps = Number(import.meta.env.VITE_STEPS ?? 200)
    const rng = createRng(seed)
    const errors = vi.spyOn(console, 'error')
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    seen.seed = seed * 1000
    if (seed % 2) localStorage.setItem(SAVE_KEY, serialize(rich()))
    const start = async () => {
      window.location.hash = '#/lanternhold'
      render(<App />)
      for (let i = 0; i < 40 && !document.querySelector('.lh button'); i++) await act(async () => {
        await import('../ui/Lanternhold')
        await vi.advanceTimersByTimeAsync(50)
      })
      expect(document.querySelector('.lh button'), 'the game is on screen').not.toBeNull()
    }
    await start()
    const log: string[] = []
    const pressed = new Map<string, number>()
    for (let i = 0; i < steps; i++) {
      const roll = rng.next()
      let did = ''
      if (roll < 0.62) {
        // Mostly inside an open window, where most of the rules are.
        const open = document.querySelector('.lh dialog') ?? (rng.chance(0.75) ? document.querySelector('.lh-panel:has(button)') : null) ?? document
        const all = [...open.querySelectorAll<HTMLElement>('button:not(:disabled), input[type=checkbox]')].filter((el) => !/Save to a file|unreadable|Reset save/.test(el.textContent ?? ''))
        // Mostly what was pressed least so far, or it would open and close the same cards for ever.
        const name = (el: HTMLElement) => (el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/[\d,.]+/g, '#')
        const least = Math.min(...all.map((el) => pressed.get(name(el)) ?? 0))
        const b = rng.pick(rng.chance(0.7) ? all.filter((el) => (pressed.get(name(el)) ?? 0) === least) : all)
        did = `button ${b && name(b)}`
        if (b) pressed.set(name(b), (pressed.get(name(b)) ?? 0) + 1)
        if (b) fireEvent.click(b)
      } else if (roll < 0.8) {
        Object.assign(seen.pointer, { x: rng.next() * 40, y: rng.next() * 40 })
        did = `ground ${seen.pointer.x.toFixed(1)} ${seen.pointer.y.toFixed(1)}`
        const canvas = document.querySelector('.touch-none')
        if (canvas) {
          fireEvent.pointerDown(canvas, { button: 0, clientX: 1, clientY: 1 })
          act(() => vi.advanceTimersByTime(100))
          fireEvent.pointerUp(window, { button: 0, clientX: 1, clientY: 1 })
        }
      } else if (roll < 0.97) {
        const code = KEYS[Math.floor(rng.next() * KEYS.length)]!
        did = `key ${code}`
        fireEvent.keyDown(document.activeElement ?? window, { code, key: code })
        act(() => vi.advanceTimersByTime(80))
        fireEvent.keyUp(document.activeElement ?? window, { code, key: code })
      } else if (roll < 0.985) {
        const gone = [5, 400, 9000, 90000][Math.floor(rng.next() * 4)]!
        did = `leave for ${gone}s`
        cleanup()
        vi.setSystemTime(Date.now() + gone * 1000)
        await start()
      } else {
        did = 'hidden for an hour'
        vi.setSystemTime(Date.now() + 3600_000)
      }
      log.push(did)
      act(() => vi.advanceTimersByTime(rng.next() < 0.1 ? 9000 : 450))
      const tail = log.slice(-8).join(' > ')
      expect(document.body.textContent, tail).not.toMatch(/went wrong|NaN|undefined|Infinity|\[object/)
      expect(errors.mock.calls.map(String), tail).toEqual([])
      const text = localStorage.getItem(SAVE_KEY)
      if (text) check(parse(text), tail)
    }
    if (import.meta.env.VITE_SEEDS) console.info(`seed ${seed}: ${new Set(log).size} kinds, fights ${JSON.stringify(JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}').stats)} ${log.slice(-12).join(' > ')} ${document.body.textContent!.slice(0, 200)}`)
  }, 60_000)
})
