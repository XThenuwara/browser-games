import * as THREE from 'three'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../../../App'
import * as campaign from '../rules/campaign'
import type { World } from '../rules/battle'
import * as dungeonRules from '../rules/dungeon'
import * as raidRules from '../rules/raid'
import { BAG_LIMIT, ITEM_BASES } from '../rules/items'
import { GOALS } from '../rules/goals'
import { BACKUP_KEY, SAVE_KEY, serialize } from '../rules/save'
import { newGame } from '../rules/state'
import type { Outcome, SaveState } from '../rules/types'
import type { Game } from '../game'
import { GameContext } from '../ui/context'
import { OutcomeDialog } from '../ui/Dialogs'
import { viewSeen } from './stubStage'
import { soon } from '../ui/icons'
import { Stars } from '../ui/kit'

/** Everything but the WebGL renderer is real: rules, controller, scene building and HUD. */
const pointer = vi.hoisted(() => ({ x: 19, y: 19 }))
// Spied on in one test; everything stays real.
vi.mock('../rules/campaign', { spy: true })
vi.mock('../rules/raid', { spy: true })
vi.mock('../rules/dungeon', { spy: true })
vi.mock('../view/stage', async (original) => {
  const real = await original<typeof import('../view/stage')>()
  const { stubStage } = await import('./stubStage')
  return { ...real, Stage: stubStage(pointer) }
})

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const click = (name: string | RegExp) => fireEvent.click(button(name))
const pass = (seconds: number) => act(() => vi.advanceTimersByTime(seconds * 1000))
const key = (code: string, shiftKey = false) => {
  fireEvent.keyDown(window, { code, shiftKey })
  fireEvent.keyUp(window, { code })
}
const canvas = () => document.querySelector('.touch-none')!
const press = (x: number, y: number) => {
  Object.assign(pointer, { x, y })
  fireEvent.pointerDown(canvas(), { button: 0, clientX: 1, clientY: 1 })
  pass(0.1)
  fireEvent.pointerUp(window, { button: 0, clientX: 1, clientY: 1 })
}
const saved = () => JSON.parse(localStorage.getItem(SAVE_KEY)!) as SaveState

async function open(change?: (s: SaveState) => void) {
  if (change) {
    const s = newGame(Date.now())
    s.introSeen = true
    change(s)
    localStorage.setItem(SAVE_KEY, serialize(s))
  }
  window.location.hash = '#/lanternhold'
  render(<App />)
  // The game is loaded on demand, which takes longer than the usual second on a busy machine.
  await vi.waitFor(() => expect(document.querySelector('.lh nav')).toBeTruthy(), { timeout: 20_000 })
  // Lets React finish mounting: a click before that shows only a moment later.
  await act(async () => {})
}
const grown = (s: SaveState) => {
  s.buildings.find((b) => b.kind === 'hall')!.level = 5
  let x = 0
  for (const kind of ['stonevault', 'embervault', 'barracks', 'forge', 'arrow', 'frost', 'workbench'] as const) {
    s.buildings.push({ id: s.nextId++, kind, level: 5, x, y: 0, work: null, stored: 0 })
    x += 4
  }
  for (const y of [20, 5]) s.buildings.push({ id: s.nextId++, kind: 'camp', level: 5, x: 0, y, work: null, stored: 0 })
  s.resources = { stone: 40000, ember: 40000 }
  s.sigils = 20
  s.army = { footman: 4, slinger: 4, sapper: 2, bulwark: 1, magpie: 2, emberwing: 1 }
  s.dungeons = { mosscrypt: 3, embermine: 3, rimevault: 3, umbralkeep: 3 }
  s.stats.dungeonsCleared = 12
  s.nextAttack = 5000
  s.goal = 17
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date('2026-01-01T20:00:00Z') })
})
afterEach(() => {
  cleanup()
  window.location.hash = ''
  vi.useRealTimers()
})

describe('the site', () => {
  it('lists the game', () => {
    render(<App />)
    expect(screen.getByRole('link', { name: /Lanternhold/ }).getAttribute('href')).toBe('#/lanternhold')
  })
})

describe('the hold', () => {
  it('introduces itself once, then collects, builds and finishes on time', async () => {
    await open()
    click('Next')
    expect(screen.getByText('Potion, heals you')).toBeTruthy()
    click('Next')
    click('Next')
    click('Begin')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(saved().introSeen).toBe(true)

    click('Collect')
    expect(saved().stats.collected).toBe(600)
    click('Build')
    click('Place Arrow Tower')
    press(7, 7)
    expect(saved().buildings.at(-1)).toMatchObject({ kind: 'arrow', level: 0, x: 0, y: 0 })
    pass(11)
    expect(saved().buildings.at(-1)).toMatchObject({ level: 1, work: null })
  })

  it('selects, moves and upgrades, and explains refusals', async () => {
    await open(() => {})
    press(18, 24)
    const card = screen.getByRole('region', { name: "Builder's Hut" })
    fireEvent.click(within(card).getByRole('button', { name: 'Move' }))
    press(8, 30)
    expect(saved().buildings.find((b) => b.kind === 'hut')).toMatchObject({ x: 1, y: 23 })
    press(19, 19)
    expect(screen.getByText(/storage is too small/)).toBeTruthy()
    expect((within(screen.getByRole('region', { name: 'Lantern Hall' })).getByRole('button', { name: /Upgrade/ }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('every panel works', async () => {
    await open(grown)
    click(/^Army/)
    click(/^Train Footman/)
    expect(saved().training).toHaveLength(1)
    click('Cancel one Footman')
    expect(saved().training).toHaveLength(0)
    fireEvent.click(screen.getAllByRole('button', { name: /^Drill Footman to level 2/ })[0]!)
    expect(saved().troopLevels.footman).toBe(2)
    click('Dismiss one Footman')
    expect(saved().army.footman).toBe(4)
    click('No refund. Sure?')
    expect(saved().army.footman).toBe(3)

    click('Craft')
    click('Runeforge')
    click('Armour')
    const made = saved().hero.bag.at(-1)!
    expect(made.slot).toBe('armour')
    click(/^Equip /)
    expect(saved().hero.equipped.armour).toBe(made.id)
    fireEvent.click(screen.getAllByRole('button', { name: /^Temper/ }).find((b) => !(b as HTMLButtonElement).disabled)!)
    click('Relic')
    click('Hero')
    const before = saved().hero.bag.length
    fireEvent.click(screen.getAllByRole('button', { name: /^Salvage/ })[0]!)
    // The random piece may be a rare one, and those ask once more.
    if (screen.queryByRole('button', { name: /^Really salvage/ })) click(/^Really salvage/)
    expect(saved().hero.bag).toHaveLength(before - 1)

    click('Defence')
    click(/leave it to the garrison/)
    pass(0.5)
    expect(screen.getByRole('dialog')).toBeTruthy()
    click('Back to the hold')
    expect(saved().stats.defencesPlayed).toBe(1)
  }, 30_000)

  it('pauses, changes the volume and resets only after a second click', async () => {
    await open(grown)
    click('Pause')
    fireEvent.change(screen.getByLabelText(/Volume/), { target: { value: '30' } })
    expect(saved().settings.master).toBe(0.3)
    click('Reset save')
    click('Keep my hold')
    click('Reset save')
    expect(saved().sigils).toBe(20)
    click('Start from nothing')
    expect(saved().sigils).toBe(0)
    expect(screen.getByRole('dialog', { name: 'Welcome to Lanternhold' })).toBeTruthy()
  })

  it('stops writing when another tab takes over', async () => {
    await open(grown)
    localStorage.setItem(SAVE_KEY, 'other')
    act(() => void window.dispatchEvent(new StorageEvent('storage', { key: SAVE_KEY })))
    pass(15)
    expect(screen.getByRole('dialog', { name: 'Open in another tab' })).toBeTruthy()
    expect(localStorage.getItem(SAVE_KEY)).toBe('other')
  })

  it('greets a returning player with what happened', async () => {
    await open((s) => {
      s.savedAt -= 7200_000
      s.buildings[1]!.work = 5
      s.buildings[1]!.level = 1
    })
    expect(screen.getByRole('dialog', { name: 'Welcome back' }).textContent).toMatch(/2h.*finished 1 job/)
    click('To the hold')
    expect(saved().buildings[1]).toMatchObject({ level: 2, work: null })
  })

  it('raiders announce themselves and wait for a paused player', async () => {
    await open((s) => {
      s.stats.dungeonsCleared = 1
      s.nextAttack = 20
    })
    pass(1)
    expect(button('Defend in person')).toBeTruthy()
    click('Pause')
    pass(25)
    expect(saved().stats.defencesPlayed).toBe(0)
    click('Continue')
    pass(22)
    expect(saved().stats.defencesPlayed).toBe(1)
    expect(screen.getByRole('dialog')).toBeTruthy()
  }, 30_000)
})

describe('the buttons nobody pressed above', () => {
  const card = (name: string) => within(screen.getByRole('region', { name }))
  const tap = (el: HTMLElement) => {
    expect((el as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(el)
  }

  it('introduction again, settings, leaving', async () => {
    await open(grown)
    click('Pause')
    click('Show the introduction')
    click('Next')
    click('Back')
    click('Next')
    click('Next')
    click('Next')
    click('Done')
    // Known already, so it closes from any page.
    for (const close of [() => click('Close'), () => key('Escape')]) {
      click('Pause')
      click('Show the introduction')
      close()
      expect(screen.queryByRole('dialog')).toBeNull()
    }
    click('Pause')
    fireEvent.change(screen.getByLabelText(/Music/), { target: { value: '0' } })
    fireEvent.click(screen.getByLabelText(/Shake/))
    fireEvent.click(screen.getByLabelText(/Shadows/))
    expect(saved().settings).toMatchObject({ music: 0, shake: false, shadows: false })
    expect(screen.getByRole('link', { name: 'Leave the game' }).getAttribute('href')).toBe('#/')
  })

  it('building cards: collect, hurry, walls, shortcuts and close', async () => {
    await open((s) => {
      grown(s)
      s.buildings.find((b) => b.kind === 'camp')!.level = 4
      for (let x = 10; x < 14; x++) s.buildings.push({ id: s.nextId++, kind: 'wall', level: 1, x, y: 25, work: null, stored: 0 })
    })
    const quarry = saved().buildings.find((b) => b.kind === 'quarry')!
    fireEvent.click(button(/^Collect [\d,]+ ember/))
    press(quarry.x + 7, quarry.y + 7)
    tap(card('Quarry').getByRole('button', { name: /^Collect/ }))
    expect(saved().stats.collected).toBeGreaterThan(550)
    tap(card('Quarry').getByRole('button', { name: /^Upgrade/ }))
    tap(card('Quarry').getByRole('button', { name: /^Finish now/ }))
    expect(saved().buildings.find((b) => b.kind === 'quarry')).toMatchObject({ level: 2, work: null })
    tap(card('Quarry').getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('region', { name: 'Quarry' })).toBeNull()

    press(16.5, 31.5)
    tap(card('Wall').getByRole('button', { name: /Upgrade all 4 walls/ }))
    expect(saved().buildings.filter((b) => b.kind === 'wall' && b.level === 2)).toHaveLength(4)

    for (const [kind, name, action, panel] of [['camp', 'Muster Camp', 'Troops', 'Army'], ['barracks', 'Barracks', 'Train', 'Army'], ['forge', 'Runeforge', 'Forge', 'Craft'], ['workbench', 'Workbench', 'Craft', 'Craft']] as const) {
      const b = saved().buildings.find((o) => o.kind === kind)!
      press(b.x + 7, b.y + 7)
      tap(card(name).getByRole('button', { name: action }))
      click(`Close ${panel}`)
      expect(screen.queryByRole('region', { name: panel })).toBeNull()
    }
  })

  it('a row of walls by dragging, then done', async () => {
    await open(grown)
    click('Build')
    click('Place Wall')
    Object.assign(pointer, { x: 10.5, y: 31.5 })
    fireEvent.pointerDown(canvas(), { button: 0, clientX: 0, clientY: 0 })
    for (let i = 0; i < 5; i++) {
      pointer.x = 10.5 + i
      fireEvent.pointerMove(window, { clientX: 10 + i * 10, clientY: 0 })
    }
    fireEvent.pointerUp(window, { button: 0 })
    expect(saved().buildings.filter((b) => b.kind === 'wall')).toHaveLength(5)
    click('Done')
    expect(screen.queryByText(/^Place the Wall/)).toBeNull()
  })

  it('forge without a forge leads to Build, and weak gear goes together', async () => {
    await open((s) => {
      for (let i = 0; i < 3; i++) s.hero.bag.push({ id: `x${i}`, base: 'knives', slot: 'blade', rarity: 'plain', power: 1, tier: 1, perks: [] })
      s.hero.bag[0]!.power = 5
    })
    click('Craft')
    click('Runeforge')
    click('Open Build')
    click('Craft')
    click('Make')
    click('Open Build')
    expect(screen.getByRole('region', { name: 'Build' })).toBeTruthy()
    click('Hero')
    click(/^Salvage 3 plain and fine/)
    expect(saved().hero.bag).toHaveLength(6)
    click('Really salvage all 3?')
    expect(saved().hero.bag).toHaveLength(3)
  })

  it('a weapon chosen to come along is not melted down with the weak ones', async () => {
    await open((s) => {
      grown(s)
      for (const base of ['maul', 'glaive', 'cleaver', 'knives']) s.hero.bag.push({ id: base, base, slot: 'blade', rarity: 'plain', power: 1, tier: 1, perks: [] })
      Object.assign(s.hero.bag[0]!, { rarity: 'fine', power: 3 })
    })
    click('Hero')
    fireEvent.click(screen.getAllByRole('button', { name: /^Hookknives.*power 1|Knives.*power 1/ })[0]!)
    click(/^Take along:/)
    expect(saved().hero.bag.find((i) => i.id === 'knives')!.along).toBe(true)
    expect(screen.getByText(/\(chosen\)/)).toBeTruthy()
    click(/^Salvage 3 plain and fine/)
    click('Really salvage all 3?')
    expect(saved().hero.bag.filter((i) => i.slot === 'blade').map((i) => i.id)).toEqual(['start-blade', 'knives'])
    click(/^Leave at home:/)
    expect(saved().hero.bag.find((i) => i.id === 'knives')!.along).toBeUndefined()
  })

  it('choosing weapons: the fifth sends one home aloud, the same kind says why, and salvage asks first', async () => {
    await open((s) => {
      grown(s)
      for (const base of ['maul', 'glaive', 'knives', 'scythe', 'cleaver', 'sword']) s.hero.bag.push({ id: base, base, slot: 'blade', rarity: 'plain', power: 1, tier: 1, perks: [] })
    })
    const tile = (name: RegExp) => fireEvent.click(screen.getAllByRole('button', { name })[0]!)
    const along = () => saved().hero.bag.filter((i) => i.along).map((i) => i.id)
    click('Hero')
    for (const name of [/^Grave Maul, /, /^Marsh Glaive, /, /^Twin Knives, /, /^Reed Scythe, /, /^Cairn Cleaver, /]) {
      tile(name)
      click(/^Take along:/)
    }
    expect(along()).toEqual(['glaive', 'knives', 'scythe', 'cleaver'])
    expect(screen.getByText('Grave Maul stays at home instead.')).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Cairn Cleaver, .*comes along/ })).toBeTruthy()
    pass(1)
    fireEvent.click(screen.getByRole('button', { name: 'Salvage Cairn Cleaver' }))
    expect(along()).toContain('cleaver')
    expect(screen.getByRole('button', { name: 'Really salvage Cairn Cleaver' })).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: /^Watch Sword, / }).at(-1)!)
    expect(screen.getByText(/You wear one of this kind already/)).toBeTruthy()
    // Worn now, the kind cannot come twice, but the choice can still be taken back.
    fireEvent.click(screen.getByRole('button', { name: /^Marsh Glaive, / }))
    click('Equip Marsh Glaive')
    expect(screen.getByText(/Spells: Ember Lance \d+, Rime Burst \d+, Storm Call \d+ damage/)).toBeTruthy()
  })

  it('a phone shows what spells cost, and how long a brew still works', async () => {
    await open(grown)
    click('Pause')
    expect(screen.getByText(/Ward: half the damage/)).toBeTruthy()
    click('Continue')
    click('Wilds')
    click(/^Enter/)
    fireEvent.pointerDown(canvas(), { pointerType: 'touch', pointerId: 7 })
    pass(0.2)
    expect(button(/^Ember Lance, 20 light/).textContent).toContain('20')
    fireEvent.pointerDown(button(/^Ward Draught/), { pointerType: 'touch', pointerId: 8 })
    pass(1)
    expect(button(/^Ward Draught/).textContent).toMatch(/^[78]/)
    pass(9)
    expect(button(/^Ward Draught/).textContent).toMatch(/^3\d/)
  })

  it('keys carry the letters of the keyboard in use', async () => {
    await open(grown)
    fireEvent.keyDown(window, { code: 'KeyZ', key: 'y' })
    fireEvent.keyUp(window, { code: 'KeyZ', key: 'y' })
    fireEvent.keyDown(window, { code: 'KeyY', key: 'z' })
    click('Pause')
    expect(screen.getByText('Z').closest('dt')!.nextSibling!.textContent).toMatch(/^Auto attack/)
    expect(screen.getByText('Y').closest('dt')!.nextSibling!.textContent).toMatch(/^Potion/)
    fireEvent.keyDown(window, { code: 'Escape', key: 'Escape' })
    for (const code of ['KeyZ', 'KeyY']) fireEvent.keyDown(window, { code, key: code[3]!.toLowerCase() })
  })

  it('says how many chests are left when the way out opens', async () => {
    await open(grown)
    click('Wilds')
    click(/^Enter/)
    const world = vi.mocked(dungeonRules.createDungeon).mock.results.at(-1)!.value as World
    const d = world.dungeon!
    d.chests.forEach((c, i) => (c.open = i > 0))
    d.portal = { x: 1, y: 1, age: 0 }
    pass(0.3)
    expect(screen.getByText(/One chest is still closed/)).toBeTruthy()
  })

  it('advice after a defeat without brews or spells, none after a victory', async () => {
    await open(grown)
    click('Wilds')
    click(/^Enter/)
    const world = vi.mocked(dungeonRules.createDungeon).mock.results.at(-1)!.value as World
    world.control!.brews = 3
    world.hero!.hp = 0
    world.control!.lives = -1
    world.control!.downTimer = 99
    world.outcome = 'lost'
    pass(0.3)
    expect(screen.getByText('0 revives left')).toBeTruthy()
    pass(4)
    expect(screen.getByText(/^Spells would help/)).toBeTruthy()
  })

  it('scouting, a scouted raid, and leaving a companion at home', async () => {
    await open(grown)
    click('Raids')
    const seed = saved().scoutSeed
    click(/^Scout another/)
    expect(saved().scoutSeed).not.toBe(seed)
    fireEvent.click(screen.getAllByRole('button', { name: /^Raid / }).find((b) => !/^Raids/.test(b.getAttribute('aria-label') ?? 'Raids'))!)
    expect(button('Go home')).toBeTruthy()
    click('Go home')
    click('Wilds')
    click('Take one Footman along')
    click('Leave one Footman at home')
    expect((button('Leave one Footman at home') as HTMLButtonElement).disabled).toBe(true)
  })

  it('an announced attack can be left to the hold', async () => {
    await open((s) => {
      grown(s)
      s.nextAttack = 60
    })
    click('Let them hold it')
    expect(saved().stats.defencesPlayed).toBe(1)
  })
})

describe('battles', () => {
  it('a raid: deploy, fight, pause, end', async () => {
    await open(grown)
    click('Raids')
    click('Raid Gravel Ford')
    click('Go home')
    expect(saved().army.footman).toBe(4)
    click('Raids')
    click('Raid Gravel Ford')
    key('Digit1', true)
    expect(button(/^Footman/).getAttribute('aria-pressed')).toBe('true')
    press(19, 19)
    expect(screen.getByText('Troops cannot land there. Pick open ground that is not red.')).toBeTruthy()
    pass(0.6)
    press(3, 30)
    expect(saved().army.footman).toBeLessThanOrEqual(4)
    pass(4)
    key('KeyH')
    key('Space')
    key('KeyZ')
    pass(1)
    key('Escape')
    key('Escape')
    expect(screen.getByRole('dialog', { name: 'Paused' })).toBeTruthy()
    click('Continue')
    click('End raid')
    click('Really end it?')
    expect(screen.getByRole('dialog').textContent).toMatch(/Gravel Ford/)
    click('Back to the hold')
    expect(saved().reports[0]).toMatchObject({ type: 'raid', title: 'Gravel Ford' })
  }, 30_000)

  it('a raid by keys alone: a troop lands at the hero, blade and bow find their foe', async () => {
    await open(grown)
    click('Raids')
    click('Raid Gravel Ford')
    const world = vi.mocked(raidRules.createRaid).mock.results.at(-1)!.value as World
    const hero = world.hero!
    button('Pause').focus()
    key('Digit1', true)
    expect(document.activeElement).toBe(document.body)
    key('Enter')
    expect(world.reserve.footman).toBe(3)
    const troop = world.units.find((u) => u.kind === 'footman')!
    expect(Math.hypot(troop.x - hero.x, troop.y - hero.y)).toBeLessThan(1)
    key('Escape')
    const target = world.structures.find((s) => s.kind !== 'wall')!
    // Guards walk where the dice put them and would draw the blow.
    world.units = world.units.filter((u) => u.side === hero.side)
    Object.assign(hero, { x: target.x - 0.6, y: target.y + 0.5 })
    // The mouse points the other way.
    Object.assign(pointer, { x: hero.x - 9, y: hero.y })
    const whole = target.hp
    fireEvent.keyDown(window, { code: 'KeyJ' })
    pass(1)
    fireEvent.keyUp(window, { code: 'KeyJ' })
    expect(target.hp).toBeLessThan(whole)
    const arrows = world.control!.arrows
    key('KeyK')
    pass(0.2)
    expect(world.control!.arrows).toBeLessThan(arrows)
    // The mouse takes over as soon as it moves.
    fireEvent.pointerMove(window, { clientX: 5, clientY: 5 })
    pass(0.5)
    fireEvent.keyDown(window, { code: 'KeyR' })
    pass(0.3)
    fireEvent.keyUp(window, { code: 'KeyR' })
    expect(Math.cos(hero.facing)).toBeLessThan(-0.9)
  })

  it('fleeing with loot asks once more, without it does not', async () => {
    await open(grown)
    click('Wilds')
    click(/^Enter/)
    const world = vi.mocked(dungeonRules.createDungeon).mock.results.at(-1)!.value as World
    world.loot.stone = 50
    click('Pause')
    click(/^Flee/)
    expect(screen.getByRole('dialog', { name: 'Paused' })).toBeTruthy()
    pass(0.6)
    click('Really lose half?')
    expect(screen.getByRole('dialog').textContent).toMatch(/You fled/)
  })

  it('the skill keys go dark while they rest and a woken boss gets a bar with a portrait', async () => {
    await open(grown)
    click('Wilds')
    click(/^Enter/)
    const world = vi.mocked(dungeonRules.createDungeon).mock.results.at(-1)!.value as World
    const roll = () => screen.getByText('Space').closest('.lh-medal')!.getAttribute('data-ready')
    expect(roll()).toBe('true')
    key('Space')
    pass(0.2)
    expect(roll()).toBe('false')
    pass(5)
    expect(roll()).toBe('true')
    const boss = world.units.find((u) => u.boss)!
    const bar = () => document.querySelector('.lh-notched')
    expect(bar()).toBeNull()
    boss.asleep = false
    pass(0.2)
    expect(bar()).toBeTruthy()
  })

  it('a skill of no use right now looks like it, with keys and with fingers', async () => {
    await open(grown)
    click('Wilds')
    click(/^Enter/)
    const world = vi.mocked(dungeonRules.createDungeon).mock.results.at(-1)!.value as World
    const hero = world.hero!
    world.units = world.units.filter((u) => u.side === hero.side)
    const ready = (hint: string) => screen.getByText(hint).closest('.lh-medal')!.getAttribute('data-ready')
    expect([ready('Space'), ready('Z')]).toEqual(['true', 'false'])
    hero.hp = hero.maxHp / 2
    pass(0.2)
    expect(ready('Z')).toBe('true')
    fireEvent.pointerDown(canvas(), { pointerType: 'touch', pointerId: 7 })
    const faded = (name: string) => button(name).querySelector('.lh-off') !== null
    expect([faded('Potion'), faded('Blade'), faded('Roll')]).toEqual([false, false, false])
    Object.assign(hero, { hp: 0 })
    world.control!.downTimer = 2
    pass(0.2)
    expect([faded('Potion'), faded('Blade'), faded('Roll')]).toEqual([true, true, true])
  })

  it('weapons, brews, spells, lock and auto attack by key and by button', async () => {
    await open(grown)
    click('Wilds')
    click(/^Enter/)
    const world = vi.mocked(dungeonRules.createDungeon).mock.results.at(-1)!.value as World
    const hero = world.hero!
    const c = world.control!
    world.units = world.units.filter((u) => u === hero || u.boss)
    const tap = (code: string) => {
      fireEvent.keyDown(window, { code })
      pass(0.1)
      fireEvent.keyUp(window, { code })
    }
    const first = c.loadout.blade
    expect(c.loadout.blades).toHaveLength(5)
    for (const i of [2, 5, 1]) {
      tap(`Digit${i}`)
      expect(c.loadout.blade, `key ${i}`).toBe(c.loadout.blades[i - 1])
    }
    expect(c.loadout.blade).toBe(first)
    const third = button(ITEM_BASES[c.loadout.blades[2]!.item!.base]!.name)
    fireEvent.pointerDown(third, { pointerType: 'mouse', button: 0 })
    pass(0.1)
    expect(c.loadout.blade).toBe(c.loadout.blades[2])
    expect(third.getAttribute('aria-pressed')).toBe('true')
    tap('KeyT')
    expect(c.loadout.bow).toBe(c.loadout.bows[1])
    tap('KeyQ')
    expect(c.special).toBeGreaterThan(10)
    tap('KeyX')
    fireEvent.pointerDown(button(/^Ward Draught/), { pointerType: 'mouse', button: 0 })
    pass(0.1)
    expect([c.draughts.fury.left > 0, c.draughts.ward.left > 0, c.draughts.haste.left > 0]).toEqual([true, true, false])
    tap('KeyE')
    expect(c.light).toBeLessThan(85)
    tap('KeyB')
    expect(c.draughts.gleam.left).toBeGreaterThan(0)
    const foe = world.units.find((u) => u.boss)!
    Object.assign(foe, { x: hero.x + 2, y: hero.y, asleep: false, stun: 99 })
    tap('KeyL')
    expect(c.lock).toMatchObject({ id: foe.id })
    pass(0.2)
    expect(button('Target lock').getAttribute('aria-pressed')).toBe('true')
    tap('KeyY')
    expect(saved().settings.auto).toBe(true)
    const hp = foe.hp
    pass(1)
    expect(foe.hp).toBeLessThan(hp)
    fireEvent.pointerDown(button('Auto attack'), { pointerType: 'mouse', button: 0 })
    expect(saved().settings.auto).toBe(false)
  })

  it('a maze shows its clues until it is solved', async () => {
    await open(grown)
    click('Wilds')
    click(/^Enter/)
    const world = vi.mocked(dungeonRules.createDungeon).mock.results.at(-1)!.value as World
    const d = world.dungeon!
    world.units = world.units.filter((u) => u === world.hero || u.boss)
    expect(screen.queryAllByRole('region', { name: 'Riddle of the maze' })).toHaveLength(0)
    const p = d.puzzles[0]!
    for (const i of p.order) {
      Object.assign(world.hero!, { x: p.stones[i]!.x, y: p.stones[i]!.y })
      pass(0.2)
      expect(screen.getAllByText(p.clues[0]!).length).toBeGreaterThan(0)
      fireEvent.keyDown(window, { code: 'KeyJ' })
      pass(0.2)
      fireEvent.keyUp(window, { code: 'KeyJ' })
      pass(1)
    }
    expect(p.solved).toBe(true)
    expect(screen.getAllByText(/The bars are down/).length).toBeGreaterThan(0)
  })

  it('stars are shown while raiding, not while the hold is being broken', async () => {
    await open(grown)
    click('Raids')
    click('Raid Gravel Ford')
    expect(screen.getByText('0 of 3 stars')).toBeTruthy()
    click('Go home')
    click('Defence')
    click('Call them and fight')
    expect(screen.queryByText(/of 3 stars/)).toBeNull()
    // Short, or the first message covers the card on a phone.
    expect(screen.getByText('0% lost')).toBeTruthy()
    expect(screen.getByText(/^0 raiders, \d+ to come$/)).toBeTruthy()
  })

  it('a tap that ends before the next frame still sends a troop in', async () => {
    await open(grown)
    click('Raids')
    click('Raid Gravel Ford')
    key('Digit1', true)
    Object.assign(pointer, { x: 3, y: 30 })
    fireEvent.pointerDown(canvas(), { button: 0, clientX: 0, clientY: 0 })
    fireEvent.pointerUp(window, { button: 0 })
    pass(11)
    expect(screen.getByRole('button', { name: /^Footman/ }).textContent).toContain('3 left')
  })

  it('a page closed in a dungeon brings home what fleeing would, and says so', async () => {
    const start = vi.spyOn(dungeonRules, 'createDungeon')
    await open(grown)
    click('Wilds')
    click(/^Enter /)
    const world = start.mock.results.at(-1)!.value as World
    world.loot.stone = 400
    world.loot.items.push({ id: 'found', base: 'sword', slot: 'blade', rarity: 'plain', power: 2, tier: 1, perks: [] })
    // The browser drops the page without a word after this.
    hide(true)
    const kept = localStorage.getItem(SAVE_KEY)!
    // Coming back instead changes nothing for the fight that goes on.
    hide(false)
    expect(world.outcome).toBeNull()
    expect(world.loot.stone).toBe(400)
    cleanup()
    localStorage.setItem(SAVE_KEY, kept)
    await open()
    const dialog = screen.getByRole('dialog', { name: /^You fled from/ })
    expect(dialog.textContent).toMatch(/page was closed.*\+200 stone/)
    expect(saved().resources.stone).toBe(40200)
    expect(saved().hero.bag.some((i) => i.id === 'found')).toBe(true)
    click('Back to the hold')
    cleanup()
    await open()
    expect(screen.queryByRole('dialog')).toBeNull()
    start.mockRestore()
  })

  it('closing the page in a raid ends the raid, and the living come home', async () => {
    await open(grown)
    click('Raids')
    click('Raid Gravel Ford')
    key('Digit1', true)
    press(3, 30)
    pass(11)
    cleanup()
    await open()
    expect(screen.getByText(/page was closed/)).toBeTruthy()
    click('Back to the hold')
    expect(saved().army.footman).toBe(4)
    expect(saved().reports).toHaveLength(1)
    click(/^Army/)
    // Footmen and slingers, four each.
    expect(screen.getAllByText('4 ready')).toHaveLength(2)
  })

  it('every dungeon can be entered with companions and fled', async () => {
    await open(grown)
    for (const [name, i] of [['Mosswood', 0], ['Ember Canyon', 1], ['Rimefell', 2], ['Umbral Mire', 3]] as const) {
      click('Wilds')
      fireEvent.click(screen.getAllByRole('button', { name: /^Eclipse/ })[i]!)
      click('Take one Slinger along')
      click(`Enter ${name}, Eclipse`)
      fireEvent.pointerDown(canvas(), { button: 2, clientX: 1, clientY: 1 })
      pass(1.5)
      fireEvent.pointerUp(window, { button: 2 })
      click('Pause')
      click(/^Flee/)
      expect(screen.getByRole('dialog').textContent).toMatch(`You fled from ${name}`)
      click('Back to the hold')
    }
    expect(saved().army.slinger).toBe(4)
  }, 30_000)

  it('a hold that stood shows what it earned beside what was carried off', () => {
    const show = (stone: number, ember: number) => {
      const outcome: Outcome = { title: 'The hold stands', won: true, stars: 0, destruction: 0.4, stone, ember, reward: { stone: 2506, ember: 2506 }, overflow: 0, sigils: 0, xp: 0, levels: 0, items: [], ores: {}, salvaged: 0, fallen: {} }
      const game = { outcome, save: newGame(0), subscribe: () => () => {}, getVersion: () => 0 } as unknown as Game
      render(<GameContext value={game}><OutcomeDialog /></GameContext>)
    }
    show(-3809, -3494)
    expect(screen.getByText('You earned 2,506 stone and 2,506 ember for holding out. The raiders carried off 6,315 stone and 6,000 ember.')).toBeTruthy()
    cleanup()
    show(-2546, 2506)
    expect(screen.getByText('You earned 2,506 stone and 2,506 ember for holding out. The raiders carried off 5,052 stone.')).toBeTruthy()
    cleanup()
    // Nothing was taken: the list says it all.
    show(2506, 2506)
    expect(screen.queryByText(/carried off/)).toBeNull()
  })

  it('on an upright phone the hold moves below the goal card, and back for a menu', async () => {
    const [w, h] = [window.innerWidth, window.innerHeight]
    Object.assign(window, { innerWidth: 320, innerHeight: 568 })
    try {
      await open(grown)
      pass(1.5)
      expect(viewSeen.lift).toBe(-0.21)
      click('Raids')
      pass(1.5)
      expect(viewSeen.lift).toBe(0)
      Object.assign(window, { innerWidth: 390, innerHeight: 844 })
      click('Raids')
      pass(1.5)
      expect(viewSeen.lift).toBe(-0.08)
      Object.assign(window, { innerWidth: 1200 })
      pass(1.5)
      expect(viewSeen.lift).toBe(0)
    } finally {
      Object.assign(window, { innerWidth: w, innerHeight: h })
    }
  })

  it('who is down sees the notice in place of the clues', async () => {
    await open(grown)
    click('Wilds')
    click(/^Enter/)
    const w = vi.mocked(dungeonRules.createDungeon).mock.results.at(-1)!.value as World
    const maze = w.dungeon!.rooms[w.dungeon!.puzzles[0]!.room]!
    for (const u of w.units) if (u !== w.hero) u.hp = 0
    Object.assign(w.hero!, { x: maze.x + 1.5, y: maze.y + 1.5 })
    pass(0.3)
    const clues = () => screen.queryAllByRole('region', { name: 'Riddle of the maze' }).length
    expect(clues()).toBe(2)
    w.hero!.hp = 0
    w.control!.downTimer = 3
    pass(0.3)
    expect(screen.getByText(/^You are down/)).toBeTruthy()
    expect(clues()).toBe(0)
  })

  it('the battle log tells pay and loss apart, and old entries still read well', async () => {
    const entry = { at: 0, type: 'defence' as const, title: 'Raiders at the walls', stars: 0, destruction: 0.21, stone: -2546, ember: 2506, heroPresent: true }
    await open((s) => {
      grown(s)
      s.reports = [{ ...entry, id: 2, reward: { stone: 2506, ember: 2506 } }, { ...entry, id: 1 }]
    })
    click('Defence')
    const rows = screen.getAllByText('Attack beaten back').map((e) => e.closest('li')!.textContent)
    expect(rows[0]).toMatch(/stone -2,546, ember \+2,506\. You earned 2,506 stone and 2,506 ember for holding out\. The raiders carried off 5,052 stone\.$/)
    expect(rows[1]).toMatch(/stone -2,546, ember \+2,506$/)
  })

  it('writes large rewards like every other number', async () => {
    await open((s) => {
      grown(s)
      s.goal = GOALS.findIndex((g) => g.text === 'Clear the Rimefell')
      s.dungeons.rimevault = 1
      s.dungeons.umbralkeep = 0
    })
    click('Collect')
    expect(screen.getByText('Goal reached: Clear the Rimefell. Reward: 3,000 ember.')).toBeTruthy()
  })

  it('tells a long absence in days, and its buttons stay in sight', async () => {
    await open((s) => {
      s.savedAt = Date.now() - 74 * 3600_000
    })
    expect(screen.getByText('You were away for 3d 2h.')).toBeTruthy()
    expect(button('Collect everything').closest('.lh-foot')).not.toBeNull()
    click('To the hold')
    click('Defence')
    expect(screen.getByText('Walls').nextElementSibling!.textContent).toBe('none yet')
  })

  it('counts a single sigil as one', async () => {
    await open((s) => (s.sigils = 1))
    expect(screen.getByText('sigil')).toBeTruthy()
  })

  it('a defence in person can be left to the towers', async () => {
    await open(grown)
    click('Defence')
    click('Call them and fight')
    pass(8)
    click('Pause')
    click('Leave it to the towers')
    expect(screen.getByRole('dialog').textContent).toMatch(/hold/)
    expect(saved().stats.defencesPlayed).toBe(1)
  }, 30_000)
})

describe('comfort', () => {
  const inDungeon = async () => {
    await open(grown)
    click('Wilds')
    click(/^Enter /)
  }
  const running = () => !screen.queryByRole('dialog', { name: 'Paused' })

  it('another window pauses a fight, and closing the page asks first', async () => {
    await inDungeon()
    pass(0.2)
    expect(running()).toBe(true)
    fireEvent.blur(window)
    pass(0.2)
    expect(running()).toBe(false)
    expect(screen.getByText(/this ends the fight/)).toBeTruthy()
    // False means that the browser was asked to hold the page back.
    expect(fireEvent(window, new Event('beforeunload', { cancelable: true }))).toBe(false)
    click(/^Flee/)
    click('Back to the hold')
    expect(fireEvent(window, new Event('beforeunload', { cancelable: true }))).toBe(true)
  })

  it('raiders wait while the pause menu is open, however long', async () => {
    await open((s) => {
      grown(s)
      s.nextAttack = 200
    })
    click('Pause')
    vi.setSystemTime(Date.now() + 3600_000)
    pass(0.2)
    click('Continue')
    expect(saved().stats.defencesPlayed).toBe(0)
    expect(screen.queryByRole('dialog', { name: 'Welcome back' })).toBeNull()
  })

  it('Escape closes the menu from a slider', async () => {
    await open(grown)
    click('Pause')
    fireEvent.keyDown(screen.getByLabelText(/Music/), { code: 'Escape', bubbles: true })
    expect(running()).toBe(true)
  })

  it('trains five at once, as many as fit', async () => {
    await open((s) => {
      grown(s)
      s.resources.ember = 80
    })
    click(/^Army/)
    click('Train 5 Footman')
    const n = saved().training.length
    expect(n).toBeGreaterThan(0)
    expect(n).toBeLessThan(5)
    expect(screen.getByText(new RegExp(`^${n} of 5 are in training`))).toBeTruthy()
  })

  it('fallen troops can be trained again from the result', async () => {
    await open((s) => {
      grown(s)
      s.army = { footman: 1, slinger: 0, sapper: 0, bulwark: 0, magpie: 0, emberwing: 0 }
    })
    click('Raids')
    click('Raid Gravel Ford')
    key('Digit1', true)
    press(3, 30)
    // Alone against the towers, a footman does not last; the hero keeps out of it.
    for (let i = 0; i < 100 && !screen.queryByText(/^All troops are gone/); i++) pass(2)
    click('End raid')
    click('Really end it?')
    expect(screen.getByText(/^Fallen:/)).toBeTruthy()
    click(/^Train them again/)
    expect(saved().training.length).toBeGreaterThan(0)
    expect((button(/in training$/) as HTMLButtonElement).disabled).toBe(true)
    click('Back to the hold')
    click(/^Army/)
    expect(screen.queryByRole('region', { name: 'Fallen' })).toBeNull()
  })

  it('offers the next dungeon that is not cleared and warns of full vaults', async () => {
    await open((s) => {
      grown(s)
      s.dungeons = { mosscrypt: 1, embermine: 0, rimevault: 0, umbralkeep: 0 }
      s.resources.stone = 999_999
    })
    click('Wilds')
    expect(button('Enter Ember Canyon, Dusk')).toBeTruthy()
    expect(screen.getByText(/stone.*storage is nearly full/)).toBeTruthy()
  })

  it('a save goes to a file and comes back; a wrong file changes nothing', async () => {
    const files: Blob[] = []
    Object.assign(URL, { createObjectURL: (blob: Blob) => (files.push(blob), 'blob:x'), revokeObjectURL: () => {} })
    const leave = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await open(grown)
    click('Pause')
    click('Save to a file')
    expect(leave).toHaveBeenCalledOnce()
    leave.mockRestore()
    expect(files).toHaveLength(1)
    const text = serialize(saved())
    cleanup()

    await open((s) => {
      s.resources.stone = 7
    })
    click('Pause')
    const pick = (content: string) => fireEvent.change(screen.getByLabelText('Load from a file'), { target: { files: [{ text: () => Promise.resolve(content) }] } })
    // On a phone the message stands below the fold of a long menu.
    const seen: string[] = []
    Element.prototype.scrollIntoView = function () {
      seen.push(this.textContent ?? '')
    }
    pick('{"hello": 1}')
    await screen.findByText(/not a Lanternhold save/)
    expect(seen.some((said) => said.includes('not a Lanternhold save'))).toBe(true)
    delete (Element.prototype as Partial<Element>).scrollIntoView
    expect(saved().resources.stone).toBe(7)
    pick(text)
    await screen.findByText(/^Replace your hold/)
    click('Replace it')
    expect(saved().buildings.find((b) => b.kind === 'hall')!.level).toBe(5)
    expect(saved().stats.defencesPlayed).toBe(0)
    expect(running()).toBe(true)
  })

  it('runs without saving where the browser blocks storage', async () => {
    const blocked = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    try {
      await open()
      expect(screen.queryByText('The game could not start')).toBeNull()
      click('Next')
      click('Next')
      click('Next')
      click('Begin')
      expect(screen.getByText(/does not let the game save/)).toBeTruthy()
      // The message goes; the menu keeps saying it.
      pass(6)
      expect(screen.queryByText(/does not let the game save/)).toBeNull()
      click('Pause')
      expect(screen.getByText(/does not let the game save/)).toBeTruthy()
    } finally {
      cleanup()
      blocked.mockRestore()
    }
  })

  it('the Workbench makes, raises and salvages, and says what is missing', async () => {
    await open((s) => {
      grown(s)
      s.buildings.find((b) => b.kind === 'workbench')!.level = 2
      s.ores = { ...s.ores, bogiron: 14, kilnbronze: 14 }
    })
    click('Craft')
    // The best ore there is enough of is picked already.
    expect(screen.getByRole('button', { name: 'Kilnbronze' }).getAttribute('aria-pressed')).toBe('true')
    click('Marsh Glaive')
    click('Make Marsh Glaive')
    const made = saved().hero.bag.at(-1)!
    expect(made).toMatchObject({ base: 'glaive', tier: 2, power: 5 })
    expect(saved().ores.kilnbronze).toBe(6)
    click(/^Equip /)
    expect(saved().hero.equipped.blade).toBe(made.id)

    // Not enough is left for another one: the price and where to find more are said.
    const again = screen.getByRole('button', { name: 'Make Marsh Glaive' }) as HTMLButtonElement
    expect(again.disabled).toBe(true)
    expect(screen.getByText('You need 2 more Kilnbronze.')).toBeTruthy()
    expect(screen.getByText(/^Kilnbronze lies in Ember Canyon/)).toBeTruthy()
    click('Rimesteel, needs Workbench level 3')
    expect(screen.getByText('Needs Workbench level 3.')).toBeTruthy()
    click('Upgrade the Workbench')
    fireEvent.click(within(screen.getByRole('region', { name: 'Workbench' })).getByRole('button', { name: /^Upgrade/ }))
    fireEvent.click(within(screen.getByRole('region', { name: 'Workbench' })).getByRole('button', { name: 'Craft' }))
    click('Rimesteel, needs Workbench level 3')
    expect(screen.getByText(/^Workbench: level 3 is ready in/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Upgrade the Workbench' })).toBeNull()

    // From the hero straight to the piece on the bench.
    click('Hero')
    click(/^Hollow Bow, Bogiron.*worn$/)
    click('Raise Hollow Bow at the Workbench')
    expect(screen.getByRole('button', { name: 'Raise Hollow Bow to Kilnbronze' })).toBeTruthy()
    click('Make')

    click('Raise')
    const old = saved().hero.bag.find((i) => i.tier === 1 && i.slot === 'blade')!
    fireEvent.click(screen.getAllByRole('button', { name: new RegExp(`^${ITEM_BASES[old.base]!.name}.*Bogiron`) })[0]!)
    click(/^Raise .* to Kilnbronze$/)
    expect(saved().hero.bag.find((i) => i.id === old.id)!.tier).toBe(2)
    expect(saved().ores).toMatchObject({ bogiron: 10, kilnbronze: 0 })
    click(/^Salvage /)
    expect(saved().hero.bag.some((i) => i.id === old.id)).toBe(false)
    expect(saved().ores.kilnbronze).toBeGreaterThan(0)
  })

  it('a double tap does not reach the button that takes the place of the first', async () => {
    await open((s) => {
      grown(s)
      s.hero.bag.push(...['a', 'b'].map((id) => ({ id, base: 'mail', slot: 'armour' as const, rarity: 'plain' as const, power: 1, tier: 1, perks: [] })))
      s.hero.bag.push({ id: 'rare', base: 'plate', slot: 'armour', rarity: 'runed', power: 9, tier: 3, perks: [] })
    })
    const tap = (name: string | RegExp) => fireEvent.click(screen.getAllByRole('button', { name })[0]!, { detail: 1 })
    pass(1)
    click('Hero')
    pass(1)
    const before = saved().hero.bag.length
    // Rare: the second tap must not be the answer to the question.
    tap('Salvage Tomb Plate')
    tap('Really salvage Tomb Plate')
    expect(saved().hero.bag).toHaveLength(before)
    pass(1)
    tap('Really salvage Tomb Plate')
    expect(saved().hero.bag).toHaveLength(before - 1)
    // The question goes away by itself, and the next piece is safe from the second tap.
    fireEvent.click(screen.getAllByRole('button', { name: /^Watch Mail, .*power 1$/ })[0]!)
    pass(1)
    tap('Salvage Watch Mail')
    tap(/^Salvage /)
    expect(saved().hero.bag).toHaveLength(before - 2)

    // Upgrade turns into Finish now, which costs sigils.
    click('Hero')
    press(14, 17)
    const card = within(screen.getByRole('region', { name: 'Quarry' }))
    pass(1)
    const { sigils } = saved()
    fireEvent.click(card.getByRole('button', { name: /^Upgrade/ }), { detail: 1 })
    fireEvent.click(card.getByRole('button', { name: /^Finish now/ }), { detail: 1 })
    expect(saved().sigils).toBe(sigils)
    pass(1)
    fireEvent.click(card.getByRole('button', { name: /^Finish now/ }), { detail: 1 })
    expect(saved().sigils).toBeLessThan(sigils)
  })

  it('leads from a missing ore to a run that has it, and from a full bag to the bag', async () => {
    const mail = (id: string) => ({ id, base: 'mail', slot: 'armour' as const, rarity: 'plain' as const, power: 1, tier: 1, perks: [] })
    await open((s) => {
      grown(s)
      s.ores = { bogiron: 50, kilnbronze: 0, rimesteel: 0, duskglass: 0, lanternsteel: 50 }
      s.dungeons = { mosscrypt: 1, embermine: 0, rimevault: 0, umbralkeep: 0 }
      while (s.hero.bag.length < BAG_LIMIT - 1) s.hero.bag.push(mail(`m${s.hero.bag.length}`))
    })
    click('Craft')
    click('Kilnbronze')
    click('Go to Mosswood, Midnight')
    expect(screen.getByRole('button', { name: 'Enter Mosswood, Midnight' })).toBeTruthy()
    expect(screen.getByText(/^Your bag holds 39 of 40 pieces/)).toBeTruthy()
    // Opened by hand it starts with the next run as before.
    click('Wilds')
    click('Wilds')
    expect(screen.queryByRole('button', { name: 'Enter Mosswood, Midnight' })).toBeNull()

    click('Craft')
    click('Rimesteel')
    expect(screen.getByText(/None of these wilds is open to you yet/)).toBeTruthy()
    click('See what opens them')
    expect(screen.getByRole('region', { name: 'Wilds' })).toBeTruthy()

    click('Craft')
    click('Bogiron')
    click('Make Watch Sword')
    expect(saved().hero.bag).toHaveLength(BAG_LIMIT)
    click('Make another')
    click('Open the bag')
    expect(screen.getByRole('region', { name: 'Hero' })).toBeTruthy()
    click('Wilds')
    expect(screen.getByText(/^Your bag is full\. The weakest/)).toBeTruthy()
    expect(screen.getByText('Clear Midnight to open Eclipse.')).toBeTruthy()
  })

  it('keeps the place of whoever plays by keys when the pressed button vanishes', async () => {
    await open((s) => {
      grown(s)
      s.hero.bag.push({ id: 'coat', base: 'plate', slot: 'armour', rarity: 'plain', power: 9, tier: 3, perks: [] })
    })
    const panel = (name: string) => screen.getByRole('region', { name })
    key('Digit3')
    pass(0.5)
    button('Equip Tomb Plate').focus()
    click('Equip Tomb Plate')
    pass(0.5)
    expect(panel('Hero').contains(document.activeElement)).toBe(true)
    const raise = screen.getAllByRole('button', { name: /^Raise .* at the Workbench$/ })[0]!
    raise.focus()
    fireEvent.click(raise)
    pass(0.5)
    expect(panel('Craft').contains(document.activeElement)).toBe(true)
  })

  it('marks what the last fight brought until the bag was looked at', async () => {
    const find = { id: 'found', base: 'plate', slot: 'armour' as const, rarity: 'fine' as const, power: 3, tier: 1, perks: [] }
    await open((s) => {
      grown(s)
      s.hero.bag.push(find)
      s.cut = { title: 'Mosswood cleared', won: true, stone: 0, ember: 0, overflow: 0, sigils: 0, xp: 0, levels: 0, salvaged: 0, stars: null, destruction: null, items: [find], ores: {}, fallen: {} }
    })
    click('Look at the gear')
    expect(screen.getByRole('button', { name: /^Tomb Plate, .*new$/ })).toBeTruthy()
    click('Close Hero')
    click('Hero')
    expect(screen.queryByRole('button', { name: /, new$/ })).toBeNull()
  })

  it('pays a goal that was reached in a fight the page cut short', async () => {
    await open((s) => {
      s.goal = 2
      s.dungeons.mosscrypt = 1
      s.stats.dungeonsCleared = 1
      s.nextAttack = 5000
      s.cut = { title: 'Mosswood cleared', won: true, stone: 0, ember: 0, overflow: 0, sigils: 0, xp: 0, levels: 0, salvaged: 0, stars: null, destruction: null, items: [], ores: {}, fallen: {} }
    })
    const before = saved().resources.ember
    click('Back to the hold')
    expect(saved().goal).toBe(3)
    expect(saved().resources.ember).toBe(before + 200)
    expect(screen.getByText('Equip something you found')).toBeTruthy()
  })

  it('does not ask for a troop in a raid without any', async () => {
    await open((s) => {
      grown(s)
      for (const kind of Object.keys(s.army) as (keyof typeof s.army)[]) s.army[kind] = 0
    })
    click('Raids')
    click('Raid Gravel Ford')
    expect(screen.getByText('You came alone. The raid begins with the first blow.')).toBeTruthy()
    expect(screen.queryByText(/^Pick a troop/)).toBeNull()
  })

  it('counts a single troop as one', async () => {
    await open((s) => {
      grown(s)
      for (const kind of Object.keys(s.army) as (keyof typeof s.army)[]) s.army[kind] = 0
      s.army.footman = 1
    })
    click('Raids')
    expect(screen.getByText('1 troop ready to march.')).toBeTruthy()
  })

  it('warns before a run that the gear is not made for', async () => {
    await open(grown)
    click('Wilds')
    expect(screen.getByText(/^Foes here are level 11, your gear suits level 1\./)).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: /^Dusk/ })[0]!)
    expect(screen.queryByText(/^Foes here are level/)).toBeNull()
  })

  it('a hold from before the Workbench is told about it', async () => {
    await open((s) => {
      grown(s)
      s.buildings = s.buildings.filter((b) => b.kind !== 'workbench')
    })
    click('Build one')
    expect(button('Place Workbench')).toBeTruthy()
  })

  it('rare gear is only salvaged on the second click', async () => {
    await open((s) => {
      grown(s)
      s.resources.ember = 0
      s.hero.bag.push({ id: 'rare', base: 'knives', slot: 'blade', rarity: 'mythic', power: 9, tier: 1, perks: [] })
    })
    click('Hero')
    click(/^Salvage /)
    expect(saved().hero.bag.some((i) => i.id === 'rare')).toBe(true)
    click(/^Really salvage /)
    expect(saved().hero.bag.some((i) => i.id === 'rare')).toBe(false)
    expect(screen.getByText(/^\+\d,\d{3} ember/)).toBeTruthy()
  })

  it('shows what is left once every goal is reached', async () => {
    await open((s) => {
      grown(s)
      s.goal = 18
      s.campaign = s.campaign.map(() => 2)
    })
    const card = within(screen.getByRole('region', { name: 'What is left' }))
    expect(card.getByText('12 of 12')).toBeTruthy()
    expect(card.getByText('20 of 30')).toBeTruthy()
  })

  it('draws less when nobody plays, and a fight at full speed', async () => {
    const drawn = vi.spyOn(THREE.Scene.prototype, 'updateMatrixWorld')
    const perSecond = () => {
      drawn.mockClear()
      pass(2)
      return drawn.mock.calls.length / 2
    }
    await open(grown)
    pass(3)
    const idle = perSecond()
    fireEvent.blur(window)
    const away = perSecond()
    fireEvent.focus(window)
    click('Wilds')
    click(/^Enter /)
    const fight = perSecond()
    drawn.mockRestore()
    expect(away).toBeLessThan(idle * 0.6)
    expect(idle).toBeLessThan(fight * 0.7)
    expect(fight).toBeGreaterThan(50)
  })

  it('a lost picture pauses the fight', async () => {
    await inDungeon()
    pass(0.2)
    fireEvent(canvas(), new Event('webglcontextlost'))
    expect(running()).toBe(false)
    expect(screen.getByText(/graphics were interrupted/)).toBeTruthy()
  })

  it('number keys open the panels and C collects', async () => {
    await open(grown)
    key('Digit1')
    expect(screen.getByRole('region', { name: 'Build' })).toBeTruthy()
    key('Digit7')
    expect(screen.getByRole('region', { name: 'Defence' })).toBeTruthy()
    key('Digit7')
    expect(screen.queryByRole('region', { name: 'Defence' })).toBeNull()
    key('KeyC')
    expect(saved().stats.collected).toBeGreaterThan(0)
  })

  it('says why a refund or a hurry is refused before the click', async () => {
    await open((s) => {
      grown(s)
      s.sigils = 0
      s.buildings.find((b) => b.kind === 'quarry')!.work = 60
      s.training = [{ kind: 'footman', remaining: 500, paid: 25 }]
      s.resources = { stone: 0, ember: 1e6 }
    })
    const quarry = saved().buildings.find((b) => b.kind === 'quarry')!
    press(quarry.x + 7, quarry.y + 7)
    const sheet = within(screen.getByRole('region', { name: 'Quarry' }))
    expect((sheet.getByRole('button', { name: /^Finish now/ }) as HTMLButtonElement).disabled).toBe(true)
    expect(sheet.getByText('You need 1 more sigil.')).toBeTruthy()
    expect(sheet.getByText('It makes nothing until the work is done.')).toBeTruthy()
    click('Cancel the upgrade')
    expect((sheet.getByRole('button', { name: 'Stop the work' }) as HTMLButtonElement).disabled).toBe(true)
    expect(sheet.getByText(/no room for the refund/)).toBeTruthy()
    click(/^Army/)
    expect((button('Cancel one Footman') as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(/no room for the refund/)).toBeTruthy()
  })

  it('walls: says how many and for how much, and a double tap raises only one level', async () => {
    await open((s) => {
      grown(s)
      s.resources.stone = 100
      for (let x = 10; x < 14; x++) s.buildings.push({ id: s.nextId++, kind: 'wall', level: 1, x, y: 25, work: null, stored: 0 })
    })
    const walls = () => saved().buildings.filter((b) => b.kind === 'wall').map((b) => b.level)
    press(16.5, 31.5)
    const sheet = within(screen.getByRole('region', { name: 'Wall' }))
    expect(sheet.getByRole('button', { name: /^Upgrade 2 of 4 walls of this level 90/ })).toBeTruthy()
    pass(1)
    const one = sheet.getByRole('button', { name: /^Upgrade 45/ })
    fireEvent.click(one, { detail: 1 })
    fireEvent.click(sheet.getAllByRole('button', { name: /^Upgrade/ })[0]!, { detail: 2 })
    expect(walls().sort()).toEqual([1, 1, 1, 2])
  })

  it('leads from the Army panel to the missing Barracks, and tells what a level brings', async () => {
    await open((s) => {
      s.stats.dungeonsCleared = 1
    })
    click(/^Army/)
    expect(screen.getByText('Troops are trained in a Barracks.')).toBeTruthy()
    click('Open Build')
    expect(screen.getByText(/^Your vaults hold/)).toBeTruthy()
    const hall = saved().buildings.find((b) => b.kind === 'hall')!
    press(hall.x + 8, hall.y + 8)
    const sheet = within(screen.getByRole('region', { name: 'Lantern Hall' }))
    expect(sheet.getByText('Lifts others to').nextSibling!.textContent).toBe('level 1 to level 2')
    click('Defence')
    expect(screen.getByText('No raids or attacks yet.')).toBeTruthy()
  })

  it('says so when the last troop is trained and when the hero is at the top', async () => {
    await open((s) => {
      grown(s)
      s.hero.level = 30
      s.training = [{ kind: 'footman', remaining: 2, paid: 25 }]
    })
    expect(screen.getByLabelText('Experience, highest level reached')).toBeTruthy()
    pass(4)
    expect(screen.getByText('Your troops are ready.')).toBeTruthy()
    click(/^Hero/)
    expect(screen.getByText('This is the highest level.')).toBeTruthy()
  })

  it('an upgrade can be cancelled after a second click', async () => {
    await open(grown)
    const quarry = saved().buildings.find((b) => b.kind === 'quarry')!
    press(quarry.x + 7, quarry.y + 7)
    click(/^Upgrade/)
    const reveal = vi.fn()
    HTMLElement.prototype.scrollIntoView = reveal
    click('Cancel the upgrade')
    pass(0.1)
    // On a small phone the question opens behind the buttons at the lower edge.
    expect(reveal).toHaveBeenCalledWith({ block: 'center' })
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView')
    expect(saved().buildings.find((b) => b.kind === 'quarry')!.work).not.toBeNull()
    click('Stop the work')
    expect(saved().buildings.find((b) => b.kind === 'quarry')).toMatchObject({ level: 1, work: null })
  })

  it('a dungeon can be tried again with the same companions, and the next visit remembers them', async () => {
    await inDungeon()
    click('Pause')
    click(/^Flee/)
    click('Back to the hold')
    click('Wilds')
    click('Take one Footman along')
    click(/^Enter /)
    click('Pause')
    click(/^Flee/)
    click('Try again')
    expect(screen.queryByRole('dialog')).toBeNull()
    click('Pause')
    click(/^Flee/)
    click('Back to the hold')
    click('Wilds')
    expect(screen.getByText(/^Footman, 1 of 4/)).toBeTruthy()
  })

  it('one stray click does not end a raid', async () => {
    await open(grown)
    click('Raids')
    click('Raid Gravel Ford')
    key('Digit1', true)
    press(3, 30)
    pass(1)
    click('End raid')
    pass(4)
    expect(button('End raid')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('sound and picture stay as they are when the hold is replaced', async () => {
    const mine = { master: 0.2, music: 0, shake: false, shadows: false, glow: false, mist: false, auto: false }
    await open((s) => {
      grown(s)
      s.stats.collected = 5
      s.settings = { ...mine }
    })
    click('Pause')
    click('Reset save')
    click('Start from nothing')
    expect(saved().settings).toEqual(mine)
    click('Next')
    click('Next')
    click('Next')
    click('Begin')
    click('Pause')
    fireEvent.click(screen.getByLabelText('Mist and drifting specks'))
    click('Bring back my previous hold')
    click('Replace it')
    expect(saved().settings).toEqual({ ...mine, mist: true })
  })

  it('does not promise a copy where the browser stores nothing', async () => {
    await open(grown)
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    try {
      click('Pause')
      click('Reset save')
      expect(screen.getByText(/cannot keep a copy of yours/)).toBeTruthy()
      expect(screen.queryByText(/is put aside/)).toBeNull()
      // Nothing goes before it was saved to a file.
      const go = button('Start from nothing') as HTMLButtonElement
      expect(go.disabled).toBe(true)
      const url = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x')
      const link = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
      click('Save mine to a file')
      expect(link).toHaveBeenCalledTimes(1)
      expect(go.disabled).toBe(false)
      url.mockRestore()
      link.mockRestore()
    } finally {
      full.mockRestore()
    }
  })

  it('raiders called by the beacon still come when the page is closed in the middle', async () => {
    await open(grown)
    click('Defence')
    click('Call them and fight')
    pass(4)
    click('Pause')
    expect(screen.getByRole('link', { name: 'Leave the game (the raiders still come)' })).toBeTruthy()
    cleanup()
    expect(saved().nextAttack).toBeLessThanOrEqual(90)
    expect(saved().stats.defencesPlayed).toBe(0)
    vi.setSystemTime(Date.now() + 200_000)
    await open()
    expect(screen.getByText(/^Raiders (came|broke)/)).toBeTruthy()
    expect(saved().stats.defencesPlayed).toBe(1)
  }, 30_000)

  it('news from the hold does not follow into a fight', async () => {
    await open(grown)
    key('KeyC')
    const log = screen.getByRole('log')
    expect(log.textContent).toMatch(/stone|ember/)
    click('Wilds')
    click(/^Enter /)
    expect(log.isConnected ? log.textContent : '').toBe('')
  })

  it('a message waits for the dialog above it, and a tap meant for the fight does not close that', async () => {
    const start = vi.spyOn(raidRules, 'createRaid')
    await open((s) => {
      grown(s)
      s.goal = 8
    })
    click('Raids')
    click('Raid Gravel Ford')
    const world = start.mock.results.at(-1)!.value as World
    for (const b of world.structures) b.hp = 0
    world.started = true
    pass(1.3)
    start.mockRestore()
    const back = button('Back to the hold')
    pass(6)
    expect(screen.getByText(/^Goal reached: Win a star in a raid/)).toBeTruthy()
    fireEvent.click(back, { detail: 1 })
    expect(screen.queryByRole('dialog')).toBeNull()
    pass(2)
    expect(screen.getByText(/^Goal reached: Win a star in a raid/)).toBeTruthy()
    pass(3)
    expect(screen.queryByText(/^Goal reached/)).toBeNull()
    // The first moment of a dialog belongs to whatever was under the finger before.
    click('Pause')
    fireEvent.click(button('Continue'), { detail: 1 })
    expect(running()).toBe(false)
    pass(0.5)
    fireEvent.click(button('Continue'), { detail: 1 })
    expect(running()).toBe(true)
  })

  it('a double tap drills and tempers once', async () => {
    await open(grown)
    const tap = (name: string | RegExp) => fireEvent.click(button(name), { detail: 1 })
    click(/^Army/)
    pass(1)
    tap('Drill Footman to level 2')
    tap('Drill Footman to level 3')
    expect(saved().troopLevels.footman).toBe(2)
    pass(1)
    tap('Drill Footman to level 3')
    expect(saved().troopLevels.footman).toBe(3)
    click('Craft')
    click('Runeforge')
    pass(1)
    const power = () => saved().hero.bag.reduce((n, i) => n + i.power, 0)
    const before = power()
    tap(/^Temper /)
    tap(/^Temper /)
    expect(power()).toBe(before + 1)
  })

  it('fallen troops can still be replaced after the result was closed', async () => {
    const start = vi.spyOn(raidRules, 'createRaid')
    await open((s) => {
      grown(s)
      s.resources.ember = 0
      s.buildings.find((b) => b.kind === 'emberwell')!.stored = 900
    })
    click('Raids')
    click('Raid Gravel Ford')
    const world = start.mock.results.at(-1)!.value as World
    world.started = true
    world.fallen = { footman: 2 }
    world.outcome = 'done'
    pass(1.5)
    start.mockRestore()
    click('Back to the hold')
    click(/^Army/)
    const fallen = () => screen.queryByRole('region', { name: 'Fallen' })
    expect(fallen()!.textContent).toMatch(/Footman 2/)
    expect((button(/^Train them again/) as HTMLButtonElement).disabled).toBe(true)
    click('Close Army')
    // The ember comes in; one is trained by hand and the other from here.
    click('Collect')
    click(/^Army/)
    click('Train Footman')
    expect(fallen()!.textContent).toMatch(/Footman 1/)
    click(/^Train them again/)
    expect(fallen()).toBeNull()
    expect(saved().training).toHaveLength(2)
  })

  it('finds a building from the list, in view and ready to upgrade', async () => {
    await open((s) => {
      grown(s)
      for (let x = 10; x < 14; x++) s.buildings.push({ id: s.nextId++, kind: 'wall', level: 1, x, y: 25, work: null, stored: 0 })
    })
    click('Build')
    const list = within(screen.getByRole('region', { name: 'Your buildings' }))
    const rows = list.getAllByRole('listitem').map((r) => r.textContent)
    expect(rows.find((r) => r!.includes('Wall'))).toMatch(/^Wall level 1, 4 of them/)
    expect(rows[0]).toMatch(/Can be upgraded/)
    expect(rows.at(-1)).toMatch(/Fully upgraded/)
    fireEvent.click(list.getByRole('button', { name: 'Show Quarry, level 1' }))
    expect(screen.queryByRole('region', { name: 'Build' })).toBeNull()
    expect(within(screen.getByRole('region', { name: 'Quarry' })).getByRole('button', { name: /^Upgrade/ })).toBeTruthy()
  })

  it('goes from a piece to the Runeforge with it, and salvages a bad result on the spot', async () => {
    await open(grown)
    click(/^Hero/)
    fireEvent.click(screen.getAllByRole('button', { name: /, worn$/ })[1]!)
    const piece = button(/at the Runeforge$/).getAttribute('aria-label')!.replace(' at the Runeforge', '')
    click(/at the Runeforge$/)
    expect(button(piece)).toBeTruthy()
    const before = saved().hero.bag.length
    click('Armour')
    expect(saved().hero.bag).toHaveLength(before + 1)
    click(/^Salvage /)
    if (screen.queryByRole('button', { name: /^Really salvage / })) {
      pass(0.5)
      click(/^Really salvage /)
    }
    expect(saved().hero.bag).toHaveLength(before)
  })

  it('collects from the greeting, and offers full screen only where it exists', async () => {
    await open((s) => {
      grown(s)
      s.savedAt -= 7200_000
      s.nextAttack = 1e6
    })
    click('Collect everything')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(saved().stats.collected).toBeGreaterThan(0)
    click('Pause')
    expect(screen.queryByRole('button', { name: 'Full screen' })).toBeNull()
    click('Continue')
    const ask = vi.fn(() => Promise.resolve())
    Object.defineProperty(document, 'fullscreenEnabled', { value: true, configurable: true })
    document.documentElement.requestFullscreen = ask
    try {
      click('Pause')
      click('Full screen')
      expect(ask).toHaveBeenCalledTimes(1)
    } finally {
      Reflect.deleteProperty(document, 'fullscreenEnabled')
      Reflect.deleteProperty(document.documentElement, 'requestFullscreen')
    }
  })

  it('shows the way out when an upgrade is refused: hall, vault or the next builder', async () => {
    await open((s) => {
      grown(s)
      s.buildings.find((b) => b.kind === 'hall')!.level = 2
      s.buildings.find((b) => b.kind === 'stonevault')!.level = 1
      s.buildings.find((b) => b.kind === 'quarry')!.level = 2
      s.resources = { stone: 0, ember: 40000 }
      s.dungeons = { mosscrypt: 1, embermine: 1, rimevault: 0, umbralkeep: 0 }
    })
    click('Quarry, level 2')
    click('Upgrade the Lantern Hall')
    const hall = within(screen.getByRole('region', { name: 'Lantern Hall' }))
    expect(hall.getByText(/storage is too small/)).toBeTruthy()
    fireEvent.click(hall.getByRole('button', { name: 'Upgrade the Stone Vault' }))
    pass(1)
    fireEvent.click(within(screen.getByRole('region', { name: 'Stone Vault' })).getByRole('button', { name: /^Upgrade/ }))
    click('Lantern Hall, level 2')
    expect(screen.getByText(/^Stone Vault: level 2 is ready in/)).toBeTruthy()
    // Only the first closed dungeon leads to the hall.
    click('Wilds')
    expect(screen.getAllByRole('button', { name: 'Upgrade the Lantern Hall' })).toHaveLength(1)
  })

  it('says when the next builder is free, and leads there', async () => {
    await open((s) => {
      grown(s)
      s.buildings.find((b) => b.kind === 'hut')!.work = null
      s.buildings.find((b) => b.kind === 'stonevault')!.level = 4
      s.buildings.find((b) => b.kind === 'stonevault')!.work = 600
      s.buildings.find((b) => b.kind === 'frost')!.level = 4
      s.buildings.find((b) => b.kind === 'frost')!.work = 120
    })
    click('Build')
    expect(screen.getByText(/^The next builder is free in (2m|1m 59s)\.$/)).toBeTruthy()
    click('Close Build')
    click('Quarry, level 1')
    click('Go to the Frost Spire')
    fireEvent.click(within(screen.getByRole('region', { name: 'Frost Spire' })).getByRole('button', { name: /^Finish now/ }))
    click('Build')
    expect(screen.queryByText(/^The next builder/)).toBeNull()
  })

  it('melts exactly what a piece still needs', async () => {
    await open((s) => {
      grown(s)
      s.ores = { ...s.ores, bogiron: 50, kilnbronze: 1 }
    })
    click('Craft')
    click('Kilnbronze')
    click('Melt 35 Bogiron into 7 Kilnbronze')
    expect(saved().ores).toMatchObject({ bogiron: 15, kilnbronze: 8 })
    expect((button('Make Watch Sword') as HTMLButtonElement).disabled).toBe(false)
    expect(screen.queryByRole('button', { name: /^Melt \d/ })).toBeNull()
  })

  it('goes on to the other raids, and says when the guards are too strong and when a vault is full', async () => {
    const start = vi.spyOn(raidRules, 'createRaid')
    await open((s) => {
      grown(s)
      s.resources.ember = 1e6
    })
    click('Collect')
    expect(screen.getByText('+300 stone. Your ember storage is full, the rest stays where it is.')).toBeTruthy()
    click('Raids')
    expect(screen.getAllByText(/^Guards are level \d, your gear suits level 1\.$/).length).toBeGreaterThan(0)
    fireEvent.click(screen.getAllByRole('button', { name: /^Raid / })[0]!)
    const world = start.mock.results.at(-1)!.value as World
    world.started = true
    world.fallen = { footman: 1 }
    world.outcome = 'done'
    pass(1.5)
    start.mockRestore()
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    click('Other raids')
    expect(screen.getByRole('region', { name: 'Raids' })).toBeTruthy()
    click(/^Army/)
    click('No, thanks')
    expect(screen.queryByRole('region', { name: 'Fallen' })).toBeNull()
  })

  it('melts spare ore down, all of it only after a second click', async () => {
    await open((s) => {
      grown(s)
      s.ores = { ...s.ores, bogiron: 23, kilnbronze: 1 }
    })
    click('Craft')
    const melt = within(screen.getByRole('region', { name: 'Melt ore down' }))
    expect((melt.getByRole('button', { name: 'Make 1 Rimesteel' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(melt.getByRole('button', { name: 'Make 1 Kilnbronze' }))
    expect(saved().ores).toMatchObject({ bogiron: 18, kilnbronze: 2 })
    fireEvent.click(melt.getByRole('button', { name: 'Make 3 Kilnbronze' }))
    expect(saved().ores.bogiron).toBe(18)
    fireEvent.click(melt.getByRole('button', { name: 'Really use 15?' }))
    expect(saved().ores).toMatchObject({ bogiron: 3, kilnbronze: 5 })
  })

  it('the battle log tells sigils and ore, and reads older reports', async () => {
    await open((s) => {
      grown(s)
      const old = { id: 1, at: 1, type: 'raid' as const, title: 'Thornpost', stars: 1, destruction: 0.5, stone: 10, ember: 20, heroPresent: true }
      s.reports = [{ ...old, id: 2, title: 'Gravel Ford', sigils: 2, ores: { bogiron: 6 } }, old]
    })
    click('Defence')
    const row = (name: string) => screen.getByText(`Raid on ${name}`).closest('li')!.textContent
    expect(row('Gravel Ford')).toContain('ember +20, sigils +2, Bogiron +6')
    expect(row('Thornpost')).toMatch(/ember \+20$/)
  })

  it('walls are reached with keys, one for each level', async () => {
    await open((s) => {
      grown(s)
      for (let x = 10; x < 14; x++) s.buildings.push({ id: s.nextId++, kind: 'wall', level: x < 12 ? 1 : 2, x, y: 25, work: null, stored: 0 })
    })
    expect(screen.getAllByRole('button', { name: /^Wall, level/ })).toHaveLength(2)
    key('Tab')
    click('Wall, level 1')
    expect(button(/^Upgrade all 2 walls/)).toBeTruthy()
  })

  it('a freshly forged piece is brought into view', async () => {
    await open(grown)
    click('Craft')
    click('Runeforge')
    const shown: string[] = []
    HTMLElement.prototype.scrollIntoView = function () {
      shown.push(this.textContent ?? '')
    }
    try {
      click('Relic')
      pass(0.1)
      await act(async () => {})
      expect(shown).toHaveLength(1)
      expect(shown[0]).toMatch(/Equip/)
    } finally {
      Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView')
    }
  })

  it('a reset can be undone', async () => {
    await open((s) => {
      grown(s)
      s.stats.collected = 5
    })
    click('Pause')
    const reveal = vi.fn(() => Promise.resolve())
    HTMLElement.prototype.scrollIntoView = reveal as unknown as HTMLElement['scrollIntoView']
    click('Reset save')
    // The question comes into view, however long the menu is.
    expect(reveal).toHaveBeenCalled()
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView')
    click('Start from nothing')
    expect(saved().buildings.find((b) => b.kind === 'hall')!.level).toBe(1)
    click('Next')
    click('Next')
    click('Next')
    click('Begin')
    click('Pause')
    click('Bring back my previous hold')
    click('Replace it')
    expect(saved().buildings.find((b) => b.kind === 'hall')!.level).toBe(5)
  })

  it('M turns the sound off without touching the saved volume', async () => {
    await open(grown)
    key('KeyM')
    expect(screen.getByText(/^Sound off/)).toBeTruthy()
    expect(saved().settings.master).toBe(0.7)
    click('Pause')
    click('The sound is off. Turn it on')
    expect(screen.getByText('Sound on.')).toBeTruthy()
    expect(screen.queryByText('The sound is off. Turn it on')).toBeNull()
  })

  it('better gear can be put on from the result', async () => {
    await inDungeon()
    const items = [{ id: 'found', base: 'sword', slot: 'blade' as const, rarity: 'mythic' as const, power: 9, tier: 1, perks: [] }]
    const { finishDungeon: real } = await vi.importActual<typeof campaign>('../rules/campaign')
    const finish = vi.spyOn(campaign, 'finishDungeon').mockImplementation((save, id, name, tier, world) => {
      world.loot.items.push(...items)
      return real(save, id, name, tier, world)
    })
    click('Pause')
    click(/^Flee/)
    finish.mockRestore()
    click(/better than yours$/)
    expect(saved().hero.equipped.blade).toBe('found')
    expect(screen.queryByRole('button', { name: /better than yours$/ })).toBeNull()
  })

  it('a screen that fails to draw says so instead of going blank', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    await open(grown)
    const broken = vi.spyOn(Number.prototype, 'toLocaleString').mockImplementation(() => {
      throw new Error('no numbers')
    })
    click('Hero')
    broken.mockRestore()
    expect(screen.getByText('Something went wrong')).toBeTruthy()
    expect(button('Load again')).toBeTruthy()
    quiet.mockRestore()
  })

  it('an error while drawing says so, and a new hold keeps the old one aside', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    await open(grown)
    const broken = vi.spyOn(THREE.Scene.prototype, 'updateMatrixWorld').mockImplementation(() => {
      throw new Error('no picture')
    })
    pass(0.2)
    broken.mockRestore()
    expect(screen.getByText('Something went wrong')).toBeTruthy()
    click('Start a new hold')
    expect(saved().goal).toBe(17)
    click('Really start again?')
    expect(saved().goal).toBe(0)
    expect(JSON.parse(localStorage.getItem(BACKUP_KEY)!).goal).toBe(17)
    quiet.mockRestore()
  })
})

const hide = (hidden: boolean) => {
  Object.defineProperty(document, 'hidden', { configurable: true, value: hidden })
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
}

it('pictures are drawn in turn, in portions, and not at all once their menu is closed', () => {
  const seen: number[] = []
  let now = 0
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  const off = [1, 2, 3, 4].map((n) => soon(() => {
    seen.push(n)
    now += 6
  }))
  off[2]!()
  expect(seen).toEqual([])
  vi.advanceTimersByTime(1)
  expect(seen).toEqual([1, 2])
  vi.advanceTimersByTime(10)
  expect(seen).toEqual([1, 2, 4])
  vi.mocked(performance.now).mockRestore()
})

it.each([0, 2, 3])('%i stars are said and drawn', (n) => {
  const { container } = render(<Stars n={n} />)
  expect(container.textContent).toBe(`${n} of 3 stars`)
  expect(container.querySelectorAll('svg[fill="#ffc23e"]')).toHaveLength(n)
  expect(container.querySelectorAll('svg')).toHaveLength(3)
})

describe('nothing gets lost', () => {
  it('time in a background tab counts, also when the tab closes there', async () => {
    await open((s) => {
      s.buildings[1]!.work = 3600
    })
    pass(1)
    hide(true)
    // The browser draws nothing for a hidden tab, so only the clock moves.
    vi.setSystemTime(Date.now() + 3 * 3600_000)
    fireEvent(window, new Event('pagehide'))
    cleanup()
    window.location.hash = ''
    hide(false)
    await open()
    expect(screen.getByRole('dialog', { name: 'Welcome back' }).textContent).toMatch(/3h.*finished 1 job/)
  })

  it('the window opened last claims the hold at once', async () => {
    await open(grown)
    const write = vi.spyOn(Storage.prototype, 'setItem')
    cleanup()
    write.mockClear()
    window.location.hash = ''
    await open()
    expect(write.mock.calls.some(([k]) => k === SAVE_KEY)).toBe(true)
    write.mockRestore()
  })

  it('Back in a fight pauses first and leaves the second time', async () => {
    await open(grown)
    click('Wilds')
    click(/^Enter /)
    pass(0.2)
    const back = () => act(() => {
      window.location.hash = ''
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    back()
    expect(window.location.hash).toBe('#/lanternhold')
    expect(screen.getByRole('dialog', { name: 'Paused' })).toBeTruthy()
    back()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('link', { name: /Lanternhold/ })).toBeTruthy()
  })

  it('Back closes what is open first, and only then leaves', async () => {
    await open((s) => {
      grown(s)
      s.savedAt -= 7200_000
    })
    const back = () => act(() => {
      window.location.hash = ''
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    const stays = () => expect(window.location.hash).toBe('#/lanternhold')
    back()
    stays()
    expect(screen.queryByRole('dialog', { name: 'Welcome back' })).toBeNull()
    click(/^Army/)
    back()
    stays()
    expect(screen.queryByRole('region', { name: 'Army' })).toBeNull()
    click('Quarry, level 1')
    click('Move')
    back()
    stays()
    expect(button('Move')).toBeTruthy()
    back()
    stays()
    expect(screen.queryByRole('region', { name: 'Quarry' })).toBeNull()
    click('Pause')
    back()
    stays()
    expect(screen.queryByRole('dialog')).toBeNull()
    click('Pause')
    click('Show the introduction')
    back()
    stays()
    expect(screen.queryByRole('dialog')).toBeNull()
    // The link in the pause menu is never held up.
    click('Pause')
    fireEvent.click(screen.getByRole('link', { name: 'Leave the game' }))
    back()
    expect(screen.getByRole('link', { name: /Lanternhold/ })).toBeTruthy()
  })

  it('puts on all better pieces at once, and fills the companion places', async () => {
    const piece = (id: string, base: string, power: number) => ({ id, base, slot: ITEM_BASES[base]!.slot, rarity: 'fine' as const, power, tier: 1, perks: [] })
    await open((s) => {
      grown(s)
      s.hero.bag.push(piece('m1', 'maul', 5), piece('m2', 'maul', 8), piece('p', 'plate', 6))
    })
    click(/^Hero/)
    click('Put on all 2 better pieces')
    expect(saved().hero.equipped).toMatchObject({ blade: 'm2', armour: 'p', bow: 'start-bow' })
    expect(screen.queryByRole('button', { name: /^Put on all/ })).toBeNull()

    click('Wilds')
    click('Take one Bulwark along')
    click('Take as many as fit')
    expect(screen.getByText(/^7 of 7 places taken/)).toBeTruthy()
    expect(screen.getByText('Bulwark, 1 of 1')).toBeTruthy()
    expect((button('Take as many as fit') as HTMLButtonElement).disabled).toBe(true)
    click('Take nobody')
    expect(screen.getByText(/^0 of 7 places taken/)).toBeTruthy()
  })

  it('asks the browser to keep the save after the first won dungeon, once', async () => {
    const persist = vi.fn(() => Promise.resolve(true))
    Object.defineProperty(navigator, 'storage', { value: { persist, persisted: () => Promise.resolve(false) }, configurable: true })
    const start = vi.spyOn(dungeonRules, 'createDungeon')
    try {
      await open((s) => {
        grown(s)
        s.stats.dungeonsCleared = 0
      })
      for (let run = 0; run < 2; run++) {
        if (!run) click('Wilds')
        click(run ? 'Go again' : /^Enter /)
        ;(start.mock.results.at(-1)!.value as World).outcome = 'won'
        pass(1.5)
        await act(async () => {})
        expect(persist).toHaveBeenCalledTimes(1)
      }
    } finally {
      start.mockRestore()
      Reflect.deleteProperty(navigator, 'storage')
    }
  })

  it('moves a whole row of walls, also turned, or none of it', async () => {
    await open((s) => {
      grown(s)
      for (let x = 10; x < 14; x++) s.buildings.push({ id: s.nextId++, kind: 'wall', level: x === 11 ? 2 : 1, x, y: 25, work: null, stored: 0 })
    })
    const walls = () => saved().buildings.filter((b) => b.kind === 'wall').map((b) => `${b.x},${b.y}`)
    const before = walls()
    click('Wall, level 1')
    click('Move the row of 4 walls')
    expect(screen.getByText(/^Move the row of 4 walls: click/)).toBeTruthy()
    // One end would stand outside.
    press(6 + 24.5, 6 + 22.5)
    expect(walls()).toEqual(before)
    expect(screen.getByText('There is no room there for the whole row.')).toBeTruthy()
    press(6 + 10.5, 6 + 24.5)
    expect(walls()).toEqual(['10,24', '11,24', '12,24', '13,24'])
    click('Move the row of 4 walls')
    click('Turn')
    press(6 + 10.5, 6 + 22.5)
    expect(walls()).toEqual(['10,22', '10,23', '10,24', '10,25'])
    expect(saved().buildings.filter((b) => b.kind === 'wall').map((b) => b.level)).toEqual([1, 2, 1, 1])
    click('Move the row of 4 walls')
    click('Cancel')
    expect(walls()).toHaveLength(4)
  })

  it('a hold from a newer version stays untouched', async () => {
    const text = JSON.stringify({ ...newGame(Date.now()), version: 99 })
    localStorage.setItem(SAVE_KEY, text)
    localStorage.setItem(BACKUP_KEY, 'older copy')
    await open()
    pass(12)
    expect(screen.getByRole('dialog', { name: 'This page is out of date' })).toBeTruthy()
    fireEvent(window, new Event('pagehide'))
    expect(localStorage.getItem(SAVE_KEY)).toBe(text)
    expect(localStorage.getItem(BACKUP_KEY)).toBe('older copy')
  })

  it('says after the introduction that a damaged save was put aside', async () => {
    localStorage.setItem(SAVE_KEY, '{"version":2,"broken":')
    const quiet = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await open()
    expect(screen.queryByText(/could not be read/)).toBeNull()
    click('Next')
    click('Next')
    click('Next')
    click('Begin')
    expect(screen.getByText(/could not be read/)).toBeTruthy()
    quiet.mockRestore()
  })

  it('a decided fight counts for those who leave before its last second', async () => {
    const start = vi.spyOn(raidRules, 'createRaid')
    await open(grown)
    click('Raids')
    click('Raid Gravel Ford')
    const world = start.mock.results.at(-1)!.value as World
    world.started = true
    world.loot.stone = 500
    world.outcome = 'done'
    const before = saved().resources.stone
    pass(0.2)
    cleanup()
    expect(saved().resources.stone).toBe(before + 500)
    expect(saved().reports).toHaveLength(1)
    start.mockRestore()
  })

  it('an open window or card says that raiders come, and leads to the fight', async () => {
    await open((s) => {
      grown(s)
      s.nextAttack = 95
    })
    click('Hero')
    const hero = screen.getByRole('region', { name: 'Hero' })
    expect(within(hero).queryByText(/^Raiders reach/)).toBeNull()
    pass(10)
    expect(within(hero).getByText(/^Raiders reach/)).toBeTruthy()
    click('Close Hero')
    click('Runeforge, level 5')
    fireEvent.click(within(screen.getByRole('region', { name: 'Runeforge' })).getByRole('button', { name: 'Defend' }))
    expect(screen.getByText('Defend the hold')).toBeTruthy()
  })
  it('a row of walls has no holes, however quick the hand', async () => {
    await open(grown)
    click('Build')
    click('Place Wall')
    Object.assign(pointer, { x: 10.5, y: 31.5 })
    fireEvent.pointerDown(canvas(), { button: 0, clientX: 0, clientY: 0 })
    pointer.x = 16.5
    fireEvent.pointerMove(window, { clientX: 90, clientY: 0 })
    fireEvent.pointerUp(window, { button: 0 })
    expect(saved().buildings.filter((b) => b.kind === 'wall').map((b) => b.x)).toEqual([4, 5, 6, 7, 8, 9, 10])
  })
  it('a drawn row ends where the stone does, and says so once', async () => {
    await open((s) => {
      grown(s)
      s.resources.stone = 45
    })
    click('Build')
    click('Place Wall')
    Object.assign(pointer, { x: 10.5, y: 31.5 })
    fireEvent.pointerDown(canvas(), { button: 0, clientX: 0, clientY: 0 })
    pointer.x = 20.5
    fireEvent.pointerMove(window, { clientX: 90, clientY: 0 })
    fireEvent.pointerUp(window, { button: 0 })
    const n = saved().buildings.filter((b) => b.kind === 'wall').length
    expect(n).toBeGreaterThan(0)
    expect(n).toBeLessThan(11)
    expect(screen.getAllByText(/^That was the last wall for now. You need .* more stone/)).toHaveLength(1)
  })
  it('a row is turned and placed with keys alone', async () => {
    await open((s) => {
      grown(s)
      for (let x = 10; x < 14; x++) s.buildings.push({ id: s.nextId++, kind: 'wall', level: 1, x, y: 25, work: null, stored: 0 })
    })
    const walls = () => saved().buildings.filter((b) => b.kind === 'wall').map((b) => `${b.x},${b.y}`)
    const enter = () => fireEvent.keyDown(document.activeElement ?? window, { code: 'Enter' })
    key('Tab')
    click('Wall, level 1')
    click('Move the row of 4 walls')
    act(() => button('Turn').focus())
    click('Turn')
    Object.assign(pointer, { x: 6 + 16.5, y: 6 + 20.5 })
    enter()
    expect(walls()).toEqual(['16,20', '16,21', '16,22', '16,23'])
    click('Move the row of 4 walls')
    key('KeyT')
    Object.assign(pointer, { x: 6 + 10.5, y: 6 + 24.5 })
    enter()
    expect(walls()).toEqual(['10,24', '11,24', '12,24', '13,24'])
  })
  it('raiders stay announced while a building is placed', async () => {
    await open((s) => {
      s.stats.dungeonsCleared = 1
      s.nextAttack = 60
      s.goal = 3
    })
    click('Build')
    click('Place Arrow Tower')
    pass(1)
    expect(screen.getByText(/^Raiders reach the walls in/)).toBeTruthy()
    expect(screen.getByText(/^Place the Arrow Tower/)).toBeTruthy()
  })
})

describe('without a mouse', () => {
  const finger = (type: 'pointerDown' | 'pointerMove' | 'pointerUp', el: Element | Window, x: number, y: number, pointerId = 1) => fireEvent[type](el, { pointerType: 'touch', button: 0, pointerId, clientX: x, clientY: y })

  it('a building waits under the finger until it is confirmed', async () => {
    await open()
    finger('pointerDown', canvas(), 5, 5)
    finger('pointerUp', canvas(), 5, 5)
    click('Next')
    expect(screen.getByText('Stick on the left')).toBeTruthy()
    click('Next')
    click('Next')
    click('Begin')
    click('Build')
    click('Place Arrow Tower')
    Object.assign(pointer, { x: 8, y: 8 })
    finger('pointerDown', canvas(), 50, 50)
    pass(0.1)
    finger('pointerUp', canvas(), 50, 50)
    expect(saved().buildings).toHaveLength(4)
    click('Build here')
    expect(saved().buildings).toHaveLength(5)
  })

  it('stick and buttons fight, and the ground takes troops', async () => {
    const start = vi.spyOn(raidRules, 'createRaid')
    await open(grown)
    finger('pointerDown', canvas(), 5, 5)
    finger('pointerUp', canvas(), 5, 5)
    click('Raids')
    click('Raid Gravel Ford')
    const world = start.mock.results.at(-1)!.value as World
    const from = { x: world.hero!.x, y: world.hero!.y }
    const stick = button('Stick to walk')
    finger('pointerDown', stick, 0, -40)
    finger('pointerDown', button('Bow'), 5, 5, 2)
    pass(0.5)
    // Up on the screen is along -x and -y on the ground.
    expect(world.hero!.x).toBeLessThan(from.x)
    expect(world.hero!.y).toBeLessThan(from.y)
    expect(world.control!.arrows).toBeLessThan(12)
    finger('pointerUp', button('Bow'), 5, 5, 2)
    finger('pointerUp', stick, 0, -40)
    pass(0.1)
    const rest = { x: world.hero!.x, y: world.hero!.y }
    pass(0.3)
    expect({ x: world.hero!.x, y: world.hero!.y }).toEqual(rest)
    click(/^Footman/)
    Object.assign(pointer, { x: 3, y: 30 })
    finger('pointerDown', canvas(), 60, 60, 3)
    pass(0.1)
    finger('pointerUp', canvas(), 60, 60, 3)
    expect(world.reserve.footman).toBe(3)
    start.mockRestore()
  })

  it('changing from finger to mouse lets go of the stick', async () => {
    const start = vi.spyOn(raidRules, 'createRaid')
    await open(grown)
    finger('pointerDown', canvas(), 5, 5)
    finger('pointerUp', canvas(), 5, 5)
    click('Raids')
    click('Raid Gravel Ford')
    const hero = (start.mock.results.at(-1)!.value as World).hero!
    finger('pointerDown', button('Stick to walk'), 0, -40)
    pass(0.2)
    fireEvent.pointerDown(button('Pause'), { pointerType: 'mouse', button: 0 })
    pass(0.1)
    const rest = { x: hero.x, y: hero.y }
    pass(0.3)
    expect({ x: hero.x, y: hero.y }).toEqual(rest)
    expect(screen.queryByRole('button', { name: 'Stick to walk' })).toBeNull()
    start.mockRestore()
  })

  it('an open building does not pull the focus back', async () => {
    await open(grown)
    act(() => button('Runeforge, level 5').focus())
    click('Runeforge, level 5')
    const pause = button('Pause')
    act(() => pause.focus())
    key('Tab')
    pass(0.5)
    expect(document.activeElement).toBe(pause)
  })

  it('buildings can be reached, moved and placed with keys', async () => {
    await open(grown)
    key('Tab')
    const forge = button('Runeforge, level 5')
    act(() => forge.focus())
    click('Runeforge, level 5')
    const card = screen.getByRole('region', { name: 'Runeforge' })
    expect(document.activeElement).toBe(card)
    fireEvent.click(within(card).getByRole('button', { name: 'Move' }))
    expect(screen.getByText(/press Enter/)).toBeTruthy()
    Object.assign(pointer, { x: 6 + 20, y: 6 + 20 })
    fireEvent.keyDown(window, { code: 'Enter' })
    expect(saved().buildings.find((b) => b.kind === 'forge')).toMatchObject({ x: 19, y: 19 })
  })
})
