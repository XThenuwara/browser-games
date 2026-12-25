import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../../../App'
import { canDeploy, idleInput, type World } from '../rules/battle'
import { BUILDINGS } from '../rules/buildings'
import { ITEM_BASES } from '../rules/items'
import { MARGIN } from '../rules/raid'
import { SAVE_KEY } from '../rules/save'
import type { BuildingKind, OreKind, SaveState } from '../rules/types'
import { heroBrain } from './bots'

/**
 * A new player goes through the whole game with keys, mouse and buttons only.
 * The test may look at the running battle to decide what to press, but never changes it.
 */
const seen = vi.hoisted(() => ({ pointer: { x: 19, y: 19 }, world: null as unknown, seed: 500 }))
vi.mock('../view/stage', async (original) => {
  const real = await original<typeof import('../view/stage')>()
  const { stubStage } = await import('./stubStage')
  return { ...real, Stage: stubStage(seen.pointer) }
})
vi.mock('../view/battleView', async (original) => {
  const real = await original<typeof import('../view/battleView')>()
  class BattleView extends real.BattleView {
    constructor(...args: ConstructorParameters<typeof real.BattleView>) {
      super(...args)
      seen.world = args[2]
    }
  }
  return { ...real, BattleView }
})
vi.mock('../rules/rng', async (original) => ({ ...(await original<typeof import('../rules/rng')>()), newSeed: () => seen.seed++ }))

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const click = (name: string | RegExp) => {
  expect((button(name) as HTMLButtonElement).disabled, String(name)).toBe(false)
  fireEvent.click(button(name))
}
const pass = (seconds: number) => act(() => vi.advanceTimersByTime(seconds * 1000))
const canvas = () => document.querySelector('.touch-none')!
const saved = () => JSON.parse(localStorage.getItem(SAVE_KEY)!) as SaveState
const mouse = (kind: 'Down' | 'Up', which: number) => {
  if (kind === 'Down') fireEvent.pointerDown(canvas(), { button: which, clientX: 1, clientY: 1 })
  else fireEvent.pointerUp(window, { button: which, clientX: 1, clientY: 1 })
}
const point = (x: number, y: number) => Object.assign(seen.pointer, { x, y })
const clickGround = (x: number, y: number) => {
  point(x, y)
  mouse('Down', 0)
  mouse('Up', 0)
}
const place = (kind: BuildingKind, x: number, y: number) => {
  click('Build')
  click(`Place ${BUILDINGS[kind].name}`)
  const half = BUILDINGS[kind].size / 2
  clickGround(x + MARGIN + half, y + MARGIN + half)
  expect(saved().buildings.at(-1)).toMatchObject({ kind, x, y })
}

const down = new Set<string>()
function hold(code: string, on: boolean) {
  if (on === down.has(code)) return
  if (on) down.add(code)
  else down.delete(code)
  if (code.startsWith('Mouse')) mouse(on ? 'Down' : 'Up', Number(code.at(-1)))
  else if (on) fireEvent.keyDown(window, { code })
  else fireEvent.keyUp(window, { code })
}

/** Turns what the bot wants into pressed keys and buttons until the result dialog shows. */
function fight(limit: number) {
  const want = idleInput()
  // Keys only know eight directions; what one step misses is made up for in the next.
  const owed = { right: 0, back: 0 }
  for (let tick = 0; tick < limit * 15 && !screen.queryByRole('dialog'); tick++) {
    heroBrain(seen.world as World, want, tick * 4)
    const moving = want.mx !== 0 || want.my !== 0
    owed.right = moving ? owed.right + (want.mx - want.my) * Math.SQRT1_2 : 0
    owed.back = moving ? owed.back + (want.mx + want.my) * Math.SQRT1_2 : 0
    const size = Math.hypot(owed.right, owed.back) || 1
    const right = Math.abs(owed.right) > size * 0.38 ? Math.sign(owed.right) : 0
    const back = Math.abs(owed.back) > size * 0.38 ? Math.sign(owed.back) : 0
    const step = right && back ? Math.SQRT1_2 : 1
    owed.right -= right * step
    owed.back -= back * step
    point(want.aimX, want.aimY)
    hold('KeyD', right > 0)
    hold('KeyA', right < 0)
    hold('KeyS', back > 0)
    hold('KeyW', back < 0)
    hold('Mouse0', want.melee)
    hold('Mouse2', want.ranged)
    hold('Space', want.roll)
    hold('KeyZ', want.potion)
    pass(1 / 15)
  }
  for (const code of down) hold(code, false)
  return screen.getByRole('dialog')
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-01-01T20:00:00Z') })
  window.location.hash = '#/lanternhold'
})
afterEach(() => {
  cleanup()
  window.location.hash = ''
  vi.useRealTimers()
})

const open = async () => {
  render(<App />)
  await vi.waitFor(() => expect(document.querySelector('.lh nav')).toBeTruthy(), { timeout: 10_000 })
  // Lets React finish mounting: a click before that shows only a moment later.
  await act(async () => {})
}

describe('played through the screen', () => {
  it('from a fresh save to the second hall level and back after a break', async () => {
    await open()
    // Controls.
    click('Next')
    for (const text of ['W A S D or arrows', 'Left mouse', 'R or right mouse', 'Space', '1 to 5', 'T', 'Q', 'Z', 'X, C, V, B', 'E, F, G', 'H']) expect(screen.getByText(text)).toBeTruthy()
    click('Next')
    click('Next')
    click('Begin')

    // Resources and buildings.
    click('Collect')
    expect(saved().stats.collected).toBe(600)
    place('arrow', 9, 13)
    place('stonevault', 5, 14)
    pass(16)
    expect(saved().buildings.filter((b) => b.level === 1)).toHaveLength(6)

    // Dungeon, boss, portal.
    for (let run = 0; run < 3 && !saved().dungeons.mosscrypt; run++) {
      click('Wilds')
      click('Enter Mosswood, Dusk')
      const text = fight(400).textContent
      expect(text).toMatch(/Mosswood/)
      click('Back to the hold')
    }
    expect(saved().dungeons.mosscrypt).toBe(1)
    expect(saved().sigils).toBeGreaterThan(0)
    expect((seen.world as World).dungeon!.gateClosed).toBe(true)

    // Loot.
    click('Hero')
    const worn = saved().hero.equipped
    fireEvent.click(screen.getAllByRole('button', { name: /^Equip / })[0]!)
    expect(saved().hero.equipped).not.toEqual(worn)
    expect(saved().hero.bag.length).toBeGreaterThan(3)

    // Workbench: a weapon and armour out of the ore of the runs.
    const run = (name: RegExp, enter: string, ore: OreKind, enough: number) => {
      for (let i = 0; i < 6 && saved().ores[ore] < enough; i++) {
        click('Wilds')
        fireEvent.click(screen.getAllByRole('button', { name })[0]!)
        click(enter)
        fight(400)
        click('Back to the hold')
      }
      expect(saved().ores[ore]).toBeGreaterThanOrEqual(enough)
    }
    const wait = (kind: 'stone' | 'ember', enough: number) => {
      for (let i = 0; i < 60 && saved().resources[kind] < enough; i++) {
        pass(120)
        if (screen.queryByRole('dialog')) click(/Back to the hold|To the hold/)
        if (saved().buildings.some((b) => b.stored > 1)) click('Collect')
      }
    }
    wait('stone', 700)
    place('workbench', 9, 0)
    pass(12)
    run(/^Dusk/, 'Enter Mosswood, Dusk', 'bogiron', 24)
    wait('ember', 700)
    wait('stone', 700)
    click('Craft')
    for (const [piece, slot] of [['Watch Sword', 'blade'], [ITEM_BASES.mail!.name, 'armour']] as const) {
      click(piece)
      click(`Make ${piece}`)
      const made = saved().hero.bag.at(-1)!
      expect(made).toMatchObject({ slot, tier: 1 })
      click(/^Equip /)
      expect(saved().hero.equipped[slot]).toBe(made.id)
    }
    expect(saved().stats.crafted).toBe(2)

    // Troops.
    place('camp', 0, 0)
    place('barracks', 5, 0)
    pass(16)
    click(/^Army/)
    for (let i = 0; i < 7; i++) click(/^Train Footman/)
    for (let i = 0; i < 5; i++) click(/^Train Slinger/)
    pass(70)
    expect(saved().army).toMatchObject({ footman: 7, slinger: 5 })

    // Raid with troops.
    click('Raids')
    click('Raid Gravel Ford')
    const raid = seen.world as World
    let spot = [0, 0]
    for (let y = 0; y < raid.h; y++) for (let x = 0; x < raid.w; x++) if (canDeploy(raid, x, y) && Math.hypot(x - 7, y - 31) < Math.hypot(spot[0]! - 7, spot[1]! - 31)) spot = [x, y]
    for (const key of ['Digit1', 'Digit2']) {
      fireEvent.keyDown(window, { code: key, shiftKey: true })
      point(spot[0]!, spot[1]!)
      mouse('Down', 0)
      pass(1.3)
      mouse('Up', 0)
    }
    expect(raid.reserve).toMatchObject({ footman: 0, slinger: 0 })
    const stone = saved().resources
    const result = fight(200)
    expect(within(result).getByText(/[1-3] of 3 stars/)).toBeTruthy()
    click('Back to the hold')
    const report = saved().reports[0]!
    expect(report.type).toBe('raid')
    expect(report.stars).toBeGreaterThan(0)
    expect(report.stone + report.ember).toBeGreaterThan(0)
    expect(saved().resources).not.toEqual(stone)
    expect(saved().campaign[0]).toBe(report.stars)

    // The raiders come by themselves, and the hero meets them.
    for (let i = 0; i < 400 && !screen.queryByRole('button', { name: 'Defend in person' }); i++) pass(1)
    click('Defend in person')
    expect((seen.world as World).mode).toBe('defence')
    fight(200)
    click('Back to the hold')
    expect(saved().stats.defencesPlayed).toBe(1)
    expect(saved().reports[0]).toMatchObject({ type: 'defence', heroPresent: true })

    // Upgrade the hall by its button.
    for (let i = 0; i < 40 && saved().resources.stone < 2400; i++) {
      pass(120)
      if (screen.queryByRole('dialog')) click(/Back to the hold|To the hold/)
      const waiting = saved().buildings.some((b) => b.stored > 1)
      if (waiting) click('Collect')
    }
    clickGround(MARGIN + 13, MARGIN + 13)
    fireEvent.click(within(screen.getByRole('region', { name: 'Lantern Hall' })).getByRole('button', { name: /^Upgrade/ }))
    expect(saved().buildings[0]!.work).toBeGreaterThan(100)

    // Leave, come back two hours later.
    pass(1)
    cleanup()
    const before = saved()
    vi.setSystemTime(Date.now() + 7200_000)
    await open()
    expect(screen.getByRole('dialog', { name: 'Welcome back' }).textContent).toMatch(/2h/)
    click('To the hold')
    const after = saved()
    expect(after.buildings[0]).toMatchObject({ level: 2, work: null })
    expect(after.hero.bag).toEqual(before.hero.bag)
    expect(after.army).toEqual(before.army)
    expect(after.campaign).toEqual(before.campaign)
    expect(after.goal).toBeGreaterThanOrEqual(11)
    expect(after.buildings.find((b) => b.kind === 'quarry')!.stored).toBe(900)

    // The next ore: a better bench, a deeper run, a raised blade, and something old for salvage.
    if (saved().buildings.some((b) => b.stored > 1)) click('Collect')
    wait('stone', 700)
    clickGround(MARGIN + 10, MARGIN + 1)
    fireEvent.click(within(screen.getByRole('region', { name: 'Workbench' })).getByRole('button', { name: /^Upgrade/ }))
    pass(62)
    expect(saved().buildings.find((b) => b.kind === 'workbench')!.level).toBe(2)
    run(/^Midnight/, 'Enter Mosswood, Midnight', 'kilnbronze', 6)
    wait('ember', 400)
    click('Craft')
    click('Raise')
    const blade = saved().hero.equipped.blade
    fireEvent.click(screen.getAllByRole('button', { name: /Bogiron.*, worn$/ })[0]!)
    click(/^Raise .* to Kilnbronze$/)
    const better = saved().hero.bag.filter((i) => i.tier === 2 && Object.values(saved().hero.equipped).includes(i.id))
    expect(better.length, String(blade)).toBeGreaterThan(0)
    expect(saved().stats.raised).toBe(1)
    fireEvent.click(screen.getAllByRole('button', { name: /power \d+(, better than yours)?$/ })[0]!)
    const bag = saved().hero.bag.length
    const ore = Object.values(saved().ores).reduce((n, v) => n + v, 0)
    click(/^Salvage /)
    if (screen.queryByRole('button', { name: /^Really salvage/ })) click(/^Really salvage/)
    expect(saved().hero.bag).toHaveLength(bag - 1)
    expect(Object.values(saved().ores).reduce((n, v) => n + v, 0)).toBeGreaterThan(ore)

    // All of it is still there after a reload.
    pass(1)
    cleanup()
    const kept = saved()
    await open()
    expect(saved().hero).toEqual(kept.hero)
    expect(saved().ores).toEqual(kept.ores)
  }, 240_000)
})
