import { canTemper, cancelTraining, craft, dismiss, drill, temper, train } from './rules/army'
import { autoAim, deploy, FOE, idleInput, leaveCleared, lockMark, step, STEP, TAPS, type World } from './rules/battle'
import { BUILDINGS, collectorOf } from './rules/buildings'
import {
  applyAbsence, finishDefence, finishDungeon, finishRaid, recallTroops, returnTroops, simulateDefence, takeTroops, WARNING, type Absence, type Outcome,
} from './rules/campaign'
import { availableParty, canEnter, companionHousing, COMPANION_HOUSING, createDungeon, type Companions, type Run } from './rules/dungeon'
import {
  addResource, advance, attacksEnabled, build, canBuild, cancelWork, canPlaceAt, capacity, collect, collectAll, hallLevel, hurry, missing, move, moveRow, pay, RESOURCES, upgrade, upgradeWalls,
} from './rules/economy'
import { checkGoals } from './rules/goals'
import { bestSpare, equip, itemName, salvage, salvageOres, salvageValue, takeAlong } from './rules/items'
import { addOres, gearTier, isOre, ORES } from './rules/tiers'
import { make, raise, smelt } from './rules/workbench'
import { campaignBase, campaignOpen, campLevel, createDefence, createRaid, scoutBase, scoutCost, type EnemyBase } from './rules/raid'
import { createRng, newSeed } from './rules/rng'
import { keepCopy, load, openStorage, parse, readCopy, SAVE_KEY, serialize, store } from './rules/save'
import { newGame } from './rules/state'
import { fail, type BuildingKind, type DungeonId, type OreKind, type Ores, type Result, type SaveState, type Settings, type Slot, type TroopKind } from './rules/types'
import { LEAVE } from '../../leave'
import { MARGIN } from './rules/raid'
import { DUNGEONS, TIERS, troopScale, TROOPS } from './rules/units'
import { Input, keycap, learnKey, learnLayout } from './input'
import { Audio, type Sound } from './view/audio'
import { BaseView, type Placement } from './view/baseView'
import { BattleView } from './view/battleView'
import { Stage } from './view/stage'
import { CAMP_LOOKS } from './view/scenery'

/** In the order of the bar at the bottom and of the number keys. */
export const PANELS = ['build', 'army', 'hero', 'forge', 'dungeons', 'raids', 'defence'] as const
/** Pages of the Craft panel. The first two belong to the Workbench. */
export type CraftTab = 'make' | 'raise' | 'forge'
export type Panel = (typeof PANELS)[number] | null
export type Battle =
  | { type: 'dungeon'; id: DungeonId; tier: number; title: string; world: World }
  | { type: 'raid'; camp: number | null; base: EnemyBase; title: string; world: World }
  | { type: 'defence'; title: string; world: World }
export interface Toast { id: number; text: string; tone: 'info' | 'good' | 'bad'; /** Seconds it still shows. */ left: number }

const DEPLOY_EVERY = 0.13

const oreText = (ores: Ores) => (Object.entries(ores) as [OreKind, number][]).map(([ore, n]) => `, +${n} ${gearTier(ORES.indexOf(ore) + 1).name}`).join('')

/** Owns the save, the running battle and the frame loop. React reads it, buttons call it. */
export class Game {
  save: SaveState
  panel: Panel = null
  selected: number | null = null
  placing: Placement | null = null
  battle: Battle | null = null
  troop: TroopKind | null = null
  outcome: Outcome | null = null
  welcome: Absence | null = null
  /** The battle that just ended, when it can be fought again. */
  again: { type: 'dungeon'; id: DungeonId; tier: number } | { type: 'raid'; camp: number } | null = null
  /** Troops that fell and were not replaced yet, until the page closes. */
  lost: Companions = {}
  /** Who came along last time. */
  party: Companions = {}
  toasts: Toast[] = []
  /** Null until picked: then the Workbench shows, unless only a Runeforge stands. */
  craftTab: CraftTab | null = null
  /** The piece to raise when the Hero panel sent the player to the Workbench. */
  craftItem: string | null = null
  /** The run the Dungeons panel starts with when the player was sent there for an ore. */
  run: Run | null = null
  /** Pieces from the last fight, marked in the bag until the Hero panel is opened a second time. */
  readonly finds = new Set<string>()
  private findsSeen = false
  paused = false
  introOpen: boolean
  /** The link out of the game was used, so nothing holds the player up. */
  private leaving = false
  /** Another tab wrote the save; this one must not write any more. */
  conflict = false
  storageBroken = false
  /** The stored hold comes from a newer version; this page is too old and must not touch it. */
  readonly newer: boolean
  /** The outcome on screen is that of a fight the closing page ended. */
  cut = false
  /** What might have helped in the fight that was lost. */
  tip = ''
  /** An error that stopped the frame loop. */
  crash: Error | null = null
  /** The last pointer was a finger, so the fight shows a stick and buttons. */
  touch = window.matchMedia?.('(any-pointer: fine)').matches === false
  /** The last thing used was the keyboard. */
  byKey = false
  /** For now only; the volume in the settings stays as it is. */
  muted = false
  version = 0
  readonly input = new Input()
  readonly audio = new Audio()
  private readonly stage: Stage
  /** The old save was damaged. Said after the introduction, where it can be read in peace. */
  private unread = false
  private readonly storage = openStorage()
  /** Zoom the player chose, kept per kind of place until the page closes. */
  private readonly zoom: Partial<Record<'hold' | 'dungeon' | 'field', number>> = {}
  private readonly listeners = new Set<() => void>()
  private readonly frames = new Set<() => void>()
  private readonly host: HTMLElement
  private base: BaseView | null = null
  private view: BattleView | null = null
  private raf = 0
  private focused = true
  /** When the player last touched anything, on the clock of the frames. */
  private touched = 0
  private last = 0
  private rest = 0
  private sinceNotify = 0
  private sinceSave = 0
  private deployWait = 0
  private endDelay = 0
  private toastId = 0
  private readonly hero = idleInput()
  /** The fight is played by keys alone, until the mouse moves again. */
  private aimless = false
  /** Fingers on the ground, not those on buttons. Two of them zoom. */
  private readonly fingers = new Map<number, { x: number; y: number }>()
  private drag: { x: number; y: number; moved: boolean } | null = null
  /** The tile where a row of walls being drawn has got to. */
  private drawn: { x: number; y: number } | null = null
  private readonly off: (() => void)[] = []

  constructor(host: HTMLElement, overlay: HTMLElement) {
    this.host = host
    const now = Date.now()
    const loaded = load(this.storage)
    this.save = loaded.save ?? newGame(now, newSeed())
    // Those who asked their system for less motion get a calm camera from the start.
    if (!loaded.save && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) this.save.settings.shake = this.save.settings.mist = false
    this.newer = !!loaded.newer
    this.introOpen = !this.save.introSeen && !this.newer
    // The stage may throw when WebGL is missing, so nothing is written before it exists.
    this.stage = new Stage(host, overlay)
    recallTroops(this.save)
    this.tellCut()
    if (loaded.save) this.away(now)
    this.unread = !!loaded.problem
    if (loaded.problem) console.warn(`Lanternhold: the save could not be read: ${loaded.problem}`)
    this.applySettings()
    this.base = new BaseView(this.stage)
    this.listen()
    void learnLayout()
    this.last = performance.now()
    this.raf = requestAnimationFrame(this.frame)
    // Whoever opened the game last plays it: other windows see this and step back.
    if (loaded.save) this.write()
  }

  // ------------------------------------------------------------- React glue

  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }
  getVersion = () => this.version
  /** Runs after every drawn frame, for markers that follow the camera. */
  onFrame(fn: () => void) {
    this.frames.add(fn)
    return () => {
      this.frames.delete(fn)
    }
  }
  private notify() {
    this.version++
    for (const fn of this.listeners) fn()
  }
  toast(text: string, tone: Toast['tone'] = 'info') {
    const id = ++this.toastId
    this.toasts = [...this.toasts.filter((t) => t.text !== text), { id, text, tone, left: tone === 'bad' ? 5 : 3.6 }].slice(-4)
    this.notify()
  }
  /** A dialog covers the messages, so their time only runs without one. */
  private ageToasts(dt: number) {
    if (this.dialogOpen || !this.toasts.length) return
    for (const t of this.toasts) t.left -= dt
    if (this.toasts.every((t) => t.left > 0)) return
    this.toasts = this.toasts.filter((t) => t.left > 0)
    this.notify()
  }

  /** Runs a rule, plays its sound, or explains why it was refused. */
  private act(result: Result, sound: Sound = 'click', message?: string): boolean {
    if (!result.ok) {
      this.audio.play('deny')
      this.toast(result.reason, 'bad')
      return false
    }
    this.audio.play(sound)
    if (message) this.toast(message, 'good')
    this.changed()
    return true
  }
  private changed() {
    this.goals()
    this.write()
    this.notify()
  }
  private goals() {
    for (const g of checkGoals(this.save)) {
      this.audio.play('done')
      const r = Object.entries(g.reward).map(([k, n]) => `${n.toLocaleString('en')} ${isOre(k) ? gearTier(ORES.indexOf(k) + 1).name : n === 1 ? k.replace(/s$/, '') : k}`).join(', ')
      this.toast(`Goal reached: ${g.text}. Reward: ${r}.`, 'good')
    }
  }
  /**
   * What goes into the storage. A phone may drop the page at any moment, so during a fight that is
   * the hold as if the player had just left the fight. Once it goes on, the next write replaces it.
   * A defence is not decided this way: the raiders are still due when the hold is opened again.
   */
  private toKeep(): SaveState {
    const b = this.battle
    if (!b || b.type === 'defence' || !b.world.started) return this.save
    const save = structuredClone(this.save)
    const world = { ...b.world, events: [], drops: b.world.drops.map((d) => ({ ...d })), loot: { ...b.world.loot, items: [...b.world.loot.items], ores: { ...b.world.loot.ores } } }
    if (!world.outcome) this.breakOff(b, world)
    save.cut = this.settle(save, b, world, Date.now())
    delete save.cut.report
    return save
  }
  private write() {
    this.sinceSave = 0
    if (this.conflict || this.newer) return
    const ok = store(this.storage, this.toKeep())
    if (!ok && !this.storageBroken) {
      this.storageBroken = true
      this.toast('This browser does not let the game save. Progress is lost when you close the page.', 'bad')
    }
    if (ok) this.storageBroken = false
  }

  // ------------------------------------------------------------------- hold

  openPanel(panel: Panel, run: Run | null = null) {
    this.audio.play('click')
    this.run = run
    this.panel = this.panel === panel ? null : panel
    if (this.panel === 'hero') {
      if (this.findsSeen) this.finds.clear()
      this.findsSeen = true
    }
    this.placing = null
    this.selected = null
    this.notify()
  }
  openCraft(tab: CraftTab, item: string | null = null) {
    this.craftTab = tab
    this.craftItem = item
    if (this.panel === 'forge') {
      this.audio.play('click')
      this.notify()
    } else this.openPanel('forge')
  }
  select(id: number | null) {
    this.selected = id
    if (id !== null) this.panel = null
    this.notify()
  }
  /** Opens a building from a list and brings it into view. */
  show(id: number) {
    this.audio.play('click')
    this.lookAt(id)
    // On a phone the card takes the lower half, so the building goes above it.
    if (window.innerWidth < 640) this.dragGround(0, -window.innerHeight * 0.2)
    this.select(id)
  }
  startPlacing(kind: BuildingKind) {
    const allowed = canBuild(this.save, kind)
    if (!allowed.ok) return void this.act(allowed)
    this.audio.play('click')
    this.placing = { kind, moving: null }
    this.panel = null
    const at = this.freeSpot(kind)
    this.aimPlacing(at.x, at.y)
    this.notify()
  }
  startMoving(id: number, row = false) {
    const b = this.save.buildings.find((o) => o.id === id)
    if (!b) return
    this.audio.play('click')
    this.placing = { kind: b.kind, moving: id, row }
    const at = this.anchor(id)
    if (at) this.aimPlacing(at.x, at.y)
    this.notify()
  }
  /** A row of walls runs the other way from here on. */
  turnRow() {
    if (!this.placing?.row) return
    this.audio.play('click')
    this.placing = { ...this.placing, turned: !this.placing.turned }
    this.notify()
  }
  /** The point nearest to the middle of the view where this building fits. The middle itself is mostly the hall, which would hide it. */
  private freeSpot(kind: BuildingKind) {
    const r = this.host.getBoundingClientRect()
    const middle = { x: r.left + r.width / 2, y: r.top + r.height / 2 }
    for (let far = 0; far < Math.max(r.width, r.height) / 2; far += 12) for (let i = 0; i < 16; i++) {
      const x = middle.x + Math.cos((i * Math.PI) / 8) * far
      const y = middle.y + Math.sin((i * Math.PI) / 8) * far
      // Not under the resources above or the buttons below.
      if (x < r.left + r.width * 0.1 || x > r.left + r.width * 0.9 || y < r.top + r.height * 0.2 || y > r.top + r.height * 0.6) continue
      const tile = this.base?.tileAt(x, y, kind)
      if (tile && canPlaceAt(this.save, kind, tile.x, tile.y)) return { x, y }
    }
    return middle
  }
  /** Without a mouse nothing points at the ground yet, so the building starts in plain sight. */
  private aimPlacing(x: number, y: number) {
    if (!this.touch && !this.byKey) return
    this.input.x = x
    this.input.y = y
  }
  /** For fingers and keys, which cannot show a spot and confirm it in one go. */
  confirmPlacing() {
    this.placeAt()
  }
  cancelPlacing() {
    this.placing = null
    this.notify()
  }
  /** A quick hand skips tiles between two moves, so the row is filled in from the last one. */
  private drawWalls() {
    const to = this.base?.tileAt(this.input.x, this.input.y, 'wall')
    if (!to) return
    const from = this.drawn ?? to
    this.drawn = to
    const steps = Math.max(1, Math.abs(to.x - from.x), Math.abs(to.y - from.y))
    for (let i = 0; i <= steps && this.placing; i++) {
      const at = { x: Math.round(from.x + ((to.x - from.x) * i) / steps), y: Math.round(from.y + ((to.y - from.y) * i) / steps) }
      if (canPlaceAt(this.save, 'wall', at.x, at.y)) this.placeAt(at)
    }
  }
  private placeAt(spot?: { x: number; y: number }) {
    const p = this.placing
    const at = spot ?? (p && this.base?.tileAt(this.input.x, this.input.y, p.kind))
    if (!p || !at) return
    if (p.moving !== null) {
      if (this.act(p.row ? moveRow(this.save, p.moving, at.x, at.y, p.turned) : move(this.save, p.moving, at.x, at.y), 'build')) this.placing = null
    } else if (this.act(build(this.save, p.kind, at.x, at.y), 'build')) {
      // Walls come in rows, so keep going while there are more to place.
      const more = p.kind === 'wall' ? canBuild(this.save, 'wall') : null
      if (!more?.ok) this.placing = null
      if (more && !more.ok) this.toast(`That was the last wall for now. ${more.reason}`)
    }
    this.notify()
  }
  upgrade(id: number) {
    this.act(upgrade(this.save, id), 'build')
  }
  upgradeWalls(level: number) {
    const n = upgradeWalls(this.save, level)
    this.act(n ? { ok: true } : fail('Not enough stone.'), 'build', n ? `${n} walls raised to level ${level + 1}.` : undefined)
  }
  hurry(id: number) {
    this.act(hurry(this.save, id), 'done')
  }
  cancelWork(id: number) {
    if (this.act(cancelWork(this.save, id), 'click', 'Stopped. The price came back.') && !this.save.buildings.some((b) => b.id === id)) this.select(null)
  }
  collect(id: number) {
    const b = this.save.buildings.find((o) => o.id === id)
    const resource = b && collectorOf(b.kind)
    if (!resource) return
    const n = collect(this.save, id)
    this.act(n > 0 ? { ok: true } : fail(b.stored < 1 ? 'Nothing to collect yet.' : `Your ${resource} storage is full.`), 'coin', `+${Math.floor(n).toLocaleString('en')} ${resource}${this.leftOver()}`)
  }
  collectAll() {
    const waiting = this.save.buildings.some((b) => b.stored >= 1)
    const got = collectAll(this.save)
    const n = got.stone + got.ember
    this.act(n > 0 ? { ok: true } : fail(waiting ? 'Your storage is full.' : 'Nothing to collect yet.'), 'coin', `${RESOURCES.filter((r) => got[r] > 0).map((r) => `+${got[r].toLocaleString('en')} ${r}`).join(', ')}${this.leftOver()}`)
  }
  /** Why something stayed in the collectors. */
  private leftOver() {
    const full = RESOURCES.filter((r) => capacity(this.save, r) - this.save.resources[r] < 1 && this.save.buildings.some((b) => collectorOf(b.kind) === r && b.stored >= 1))
    return full.length ? `. Your ${full.join(' and ')} storage is full, the rest stays where it is.` : ''
  }
  train(kind: TroopKind, n = 1) {
    this.trainAll({ [kind]: n })
  }
  /** Queues as many of the wanted troops as room and ember allow, and says how many. */
  trainAll(order: Partial<Record<TroopKind, number>>): number {
    let wanted = 0
    let queued = 0
    let refused: Result | null = null
    for (const [kind, n] of Object.entries(order) as [TroopKind, number][]) for (let i = 0; i < n; i++) {
      wanted++
      const r = train(this.save, kind)
      if (r.ok) {
        queued++
        if (this.lost[kind]) this.lost[kind]!--
      }
      else refused = r
    }
    if (!queued) {
      this.act(refused ?? fail('Nobody to train.'))
      return 0
    }
    this.act({ ok: true })
    if (refused && !refused.ok) this.toast(`${queued} of ${wanted} are in training. ${refused.reason}`)
    return queued
  }
  /** The player does not want the fallen back. */
  forgetLost() {
    this.audio.play('click')
    this.lost = {}
    this.notify()
  }
  cancelTraining(kind: TroopKind) {
    this.act(cancelTraining(this.save, kind))
  }
  dismiss(kind: TroopKind) {
    this.act(dismiss(this.save, kind))
  }
  drill(kind: TroopKind) {
    const next = this.save.troopLevels[kind] + 1
    this.act(drill(this.save, kind), 'level', `${TROOPS[kind].name} drilled to level ${next}.`)
  }
  equip(id: string) {
    this.act(equip(this.save, id), 'item')
  }
  takeAlong(id: string, on: boolean) {
    const chosen = () => this.save.hero.bag.filter((i) => i.along)
    const before = chosen()
    const done = takeAlong(this.save, id, on)
    // One choice too many sends one home, which must not happen silently.
    const home = on ? before.filter((i) => !i.along) : []
    this.act(done, 'item', home.length ? `${home.map(itemName).join(', ')} stays at home instead.` : undefined)
  }
  /** Puts on the strongest piece of every slot where the bag has a better one. */
  equipBest() {
    const best = bestSpare(this.save)
    for (const item of best) equip(this.save, item.id)
    this.act(best.length ? { ok: true } : fail('You already wear the best you own.'), 'item', `You wear now: ${best.map(itemName).join(', ')}.`)
  }
  salvage(ids: string[]) {
    const items = this.save.hero.bag.filter((i) => ids.includes(i.id))
    let kept = 0
    const ores: Ores = {}
    for (const item of items) addOres(ores, salvageOres(this.save, item))
    for (const item of items) salvage(this.save, item.id, (n) => (kept += addResource(this.save, 'ember', n)))
    const worth = items.reduce((n, i) => n + salvageValue(i), 0)
    this.act(items.length ? { ok: true } : fail('Nothing to salvage.'), 'coin', `+${kept.toLocaleString('en')} ember${oreText(ores)}${kept < worth ? '. The rest of the ember did not fit in your vaults.' : ''}`)
  }
  craft(slot: Slot) {
    const item = craft(this.save, slot, createRng(newSeed()))
    if (typeof item === 'string') this.act(fail(item))
    else this.act({ ok: true }, 'item', `Forged: ${itemName(item)}.`)
    return typeof item === 'string' ? null : item
  }
  make(base: string, tier: number) {
    const item = make(this.save, base, tier, createRng(newSeed()))
    if (typeof item === 'string') this.act(fail(item))
    else this.act({ ok: true }, 'item', `Made: ${itemName(item)}, ${gearTier(tier).name}.`)
    return typeof item === 'string' ? null : item
  }
  smelt(tier: number, n: number) {
    this.act(smelt(this.save, tier, n), 'coin', `+${n} ${gearTier(tier).name}`)
  }
  raise(id: string) {
    const item = this.save.hero.bag.find((i) => i.id === id)
    const done = raise(this.save, id)
    this.act(done, 'level', item && done.ok ? `${itemName(item)} is ${gearTier(item.tier).name} now.` : undefined)
  }
  temper(id: string) {
    const item = this.save.hero.bag.find((i) => i.id === id)
    const ok = item ? canTemper(this.save, item) : fail('That item is gone.')
    this.act(ok.ok ? temper(this.save, id) : ok, 'level')
  }
  rescout() {
    const cost = scoutCost(this.save)
    const ok = missing(this.save, cost)
    if (ok.ok) {
      pay(this.save, cost)
      this.save.scoutSeed = newSeed()
    }
    this.act(ok)
  }
  setSettings(change: Partial<Settings>) {
    // Whoever moves the slider wants to hear something.
    if (change.master !== undefined) this.muted = false
    Object.assign(this.save.settings, change)
    this.applySettings()
    this.changed()
  }
  toggleMute() {
    this.muted = !this.muted
    this.applySettings()
    this.toast(this.muted ? `Sound off. Press ${keycap('M')} to turn it on again.` : 'Sound on.')
  }
  toggleAuto() {
    const auto = !this.save.settings.auto
    this.setSettings({ auto })
    this.audio.play('click')
    this.toast(auto ? 'Auto attack on: you strike and shoot whatever is in reach.' : 'Auto attack off.')
  }
  private applySettings() {
    const s = this.save.settings
    this.audio.setVolume(this.muted ? 0 : s.master, s.music)
    this.stage.shakeOn = s.shake
    this.stage.setShadows(s.shadows)
    this.stage.setGlow(s.glow)
    this.stage.setMist(s.mist)
  }
  closeIntro() {
    this.audio.unlock()
    this.introOpen = false
    this.save.introSeen = true
    this.changed()
    if (this.unread) this.toast('Your old save could not be read, so a new hold was started. The pause menu can save the old copy to a file.', 'bad')
    this.unread = false
  }
  openIntro() {
    this.introOpen = true
    this.notify()
  }
  closeWelcome() {
    this.welcome = null
    this.changed()
  }
  reset() {
    keepCopy(this.storage, this.save)
    this.adopt(newGame(Date.now(), newSeed()))
  }
  /** For a hold that breaks the screen: puts it aside and loads the page with a new one. */
  startOver() {
    keepCopy(this.storage, this.save)
    this.save = { ...newGame(Date.now(), newSeed()), settings: this.save.settings }
    this.write()
    window.location.reload()
  }
  /** The save as text, for a file the player keeps. */
  exportSave(): string {
    this.write()
    return serialize(this.toKeep())
  }
  /** The hold that was replaced last, by a reset, a file or a save that could not be read. */
  previousHold() {
    return readCopy(this.storage)
  }
  /** Continues a save from a file exactly where it was left. The caller has checked it with `parse`. */
  importSave(text: string) {
    const save = parse(text)
    save.savedAt = Date.now()
    recallTroops(save)
    delete save.cut
    keepCopy(this.storage, this.save)
    this.adopt(save)
    this.toast('Your hold was loaded.', 'good')
  }
  /** Sound and picture belong to this device and not to a hold, so they stay as they are. */
  private adopt(save: SaveState) {
    this.save = { ...save, settings: this.save.settings }
    this.endBattleView()
    this.battle = null
    this.outcome = this.welcome = this.again = null
    this.party = {}
    this.panel = this.placing = this.selected = null
    this.craftTab = this.craftItem = null
    this.finds.clear()
    this.lost = {}
    this.paused = false
    this.audio.setPaused(false)
    this.introOpen = !save.introSeen
    this.base?.dispose()
    this.base = new BaseView(this.stage)
    this.stage.freshPlace(false)
    this.applyZoom()
    this.applySettings()
    this.changed()
  }

  // ---------------------------------------------------------------- battles

  private place(): 'hold' | 'dungeon' | 'field' {
    return !this.battle ? 'hold' : this.battle.type === 'dungeon' ? 'dungeon' : 'field'
  }
  private applyZoom() {
    this.stage.distance = this.zoom[this.place()] ?? this.stage.distance
  }
  private begin(battle: Battle, place: { dungeon?: DungeonId; look?: number }) {
    this.base?.dispose()
    this.base = null
    this.battle = battle
    this.outcome = this.again = null
    this.cut = false
    this.tip = ''
    this.panel = this.placing = this.selected = this.troop = null
    // News from the hold would cover what the fight has to say. Warnings stay, they may be about the save.
    this.toasts = this.toasts.filter((t) => t.tone === 'bad')
    this.endDelay = this.rest = this.deployWait = 0
    this.aimless = false
    this.stage.freshPlace(true)
    this.input.clear()
    this.view = new BattleView(this.stage, this.audio, battle.world, this.save, place)
    this.applyZoom()
    this.write()
    this.notify()
  }
  startDungeon(id: DungeonId, tier: number, companions: Companions) {
    const open = canEnter(this.save, id, tier)
    if (!open.ok) return void this.act(open)
    const have = Object.entries(companions).every(([k, n]) => this.save.army[k as TroopKind] >= n)
    if (!have || companionHousing(companions) > COMPANION_HOUSING(hallLevel(this.save))) return void this.act(fail('Those troops cannot come along.'))
    const def = DUNGEONS.find((d) => d.id === id)!
    const world = createDungeon(this.save, id, tier, newSeed(), companions)
    takeTroops(this.save, companions)
    this.party = companions
    this.audio.play('portal')
    this.begin({ type: 'dungeon', id, tier, title: `${def.name}, ${TIERS[tier - 1]}`, world }, { dungeon: id })
  }
  /** The same battle once more, with the same companions as far as they are still there. */
  fightAgain() {
    const a = this.again
    if (a?.type === 'dungeon') this.startDungeon(a.id, a.tier, availableParty(this.save, this.party))
    else if (a) this.startCamp(a.camp)
  }
  startCamp(index: number) {
    if (!campaignOpen(this.save, index)) return void this.act(fail('Win the camp before it first.'))
    this.startRaid(campaignBase(this.save, index), index)
  }
  startScouted() {
    this.startRaid(scoutBase(this.save), null)
  }
  private startRaid(base: EnemyBase, camp: number | null) {
    this.audio.play('horn')
    this.begin({ type: 'raid', camp, base, title: base.name, world: createRaid(this.save, base, newSeed()) }, { look: camp === null ? base.level : CAMP_LOOKS[camp] ?? 0 })
  }
  startDefence() {
    this.audio.play('horn')
    // Once called they come: whoever closes the page in the middle finds them still due.
    if (attacksEnabled(this.save)) this.save.nextAttack = Math.min(this.save.nextAttack, WARNING)
    this.begin({ type: 'defence', title: 'Defend the hold', world: createDefence(this.save, newSeed(), true) }, { look: 0 })
  }
  /** Lets towers and garrison fight alone and shows how it went. */
  standBack() {
    this.settleAttack()
  }
  private settleAttack() {
    this.panel = this.placing = this.selected = null
    this.again = null
    this.outcome = finishDefence(this.save, simulateDefence(this.save, newSeed()), Date.now())
    this.audio.play(this.outcome.won ? 'win' : 'lose')
    this.changed()
  }
  pickTroop(kind: TroopKind | null) {
    this.audio.play('click')
    this.troop = this.troop === kind ? null : kind
    // Enter sends the troop in and must not press the button that was used last.
    if (this.troop && document.activeElement instanceof HTMLElement) document.activeElement.blur()
    this.notify()
  }
  /** Leaves the running battle: a flight from a dungeon, the end of a raid, or a defence without the hero. */
  leaveBattle() {
    const b = this.battle
    if (!b || b.world.outcome) return
    this.setPaused(false)
    if (b.type === 'raid' && !b.world.started) {
      // Nothing happened yet, so this is no raid at all.
      returnTroops(this.save, b.world)
      this.backToHold()
      return
    }
    this.breakOff(b, b.world)
    this.finish()
  }
  private breakOff(b: Battle, world: World) {
    if (b.type === 'dungeon') {
      // Once the way out is open the run is won, however the player leaves.
      if (world.dungeon?.portal) leaveCleared(world)
      else world.outcome = 'lost'
    } else if (b.type === 'raid') world.outcome = 'done'
    else {
      const idle = idleInput()
      while (!world.outcome) step(world, idle)
      world.events.length = 0
    }
  }
  /** Brings the result of a decided fight into a save. */
  private settle(save: SaveState, b: Battle, world: World, now: number): Outcome {
    if (b.type === 'dungeon') return finishDungeon(save, b.id, b.title, b.tier, world)
    if (b.type === 'raid') return finishRaid(save, b.camp, b.title, b.camp === null ? b.base.level : campLevel(b.camp), world, now)
    return finishDefence(save, world, now)
  }
  private finish() {
    const b = this.battle
    if (!b) return
    this.outcome = this.settle(this.save, b, b.world, Date.now())
    const c = b.world.control
    const [brews, casts] = [c?.brews ?? 0, c?.casts ?? 0]
    // Two of each is little for a run that ended badly. Whoever fled knows why.
    this.tip = this.outcome.won || !c || b.type === 'defence' || (b.type === 'dungeon' && b.world.hero!.hp > 0) || (brews > 1 && casts > 1) ? '' : `${brews > 1 ? 'Spells' : casts > 1 ? 'Brews' : 'Brews and spells'} would help. ${brews > 1 ? '' : 'Ward halves what hits you, and every brew costs nothing. '}${casts > 1 ? '' : 'Light comes back by itself, so spend it on Rime and Storm when many foes stand together.'}`.trim()
    this.markFinds(this.outcome)
    this.mourn(this.outcome)
    this.again = b.type === 'dungeon' ? { type: 'dungeon', id: b.id, tier: b.tier } : b.type === 'raid' && b.camp !== null ? { type: 'raid', camp: b.camp } : null
    this.audio.play(this.outcome.won ? 'win' : 'lose')
    if (this.outcome.levels) this.audio.play('level')
    if (b.type === 'dungeon' && this.outcome.won && this.save.stats.dungeonsCleared % 10 === 1) this.askToKeep()
    this.backToHold()
  }
  /** Browsers clear the storage of pages nobody opened for a while, unless asked not to. Some ask the player, so this comes seldom. */
  private askToKeep() {
    const keeper = navigator.storage
    if (!keeper?.persist) return
    void keeper.persisted().then((kept) => kept || keeper.persist()).catch(() => {})
  }
  /** A fight that is decided counts, also for those who leave before its last second is shown. */
  private wrapUp() {
    if (this.battle?.world.outcome && !this.crash) this.finish()
  }
  private endBattleView() {
    this.view?.dispose()
    this.view = null
  }
  private backToHold() {
    this.endBattleView()
    this.battle = null
    this.troop = null
    this.input.clear()
    // Raiders that were due during the battle wait until the player had a look around.
    if (attacksEnabled(this.save)) this.save.nextAttack = Math.max(this.save.nextAttack, 60)
    this.base = new BaseView(this.stage)
    this.stage.freshPlace(false)
    this.applyZoom()
    this.changed()
  }
  /** The fight that ended with the page last time. */
  private tellCut() {
    if (this.save.cut) {
      this.outcome = this.save.cut
      this.markFinds(this.outcome)
      this.mourn(this.outcome)
      this.cut = true
      delete this.save.cut
    }
  }
  /** The garrison of a defence recovers, everybody else is gone. */
  private mourn(o: Outcome) {
    if (o.report?.type === 'defence') return
    for (const [kind, n] of Object.entries(o.fallen) as [TroopKind, number][]) this.lost[kind] = (this.lost[kind] ?? 0) + n
  }
  private markFinds(o: Outcome) {
    this.finds.clear()
    for (const i of o.items) this.finds.add(i.id)
    this.findsSeen = false
  }
  closeOutcome() {
    this.audio.play('click')
    this.outcome = null
    this.cut = false
    // A fight the page cut short may have reached a goal that nobody has paid yet.
    this.changed()
  }
  /** Called by the link out of the game, just before the address changes. */
  letGo() {
    this.leaving = true
  }
  setPaused(paused: boolean) {
    if (this.paused === paused) return
    this.paused = paused
    this.leaving = false
    this.input.clear()
    this.audio.setPaused(paused)
    if (paused) this.write()
    this.notify()
  }

  // ------------------------------------------------------------------- time

  /** The gap since the save was last touched, when it is too long for normal ticking. */
  private away(now: number) {
    const absence = applyAbsence(this.save, now)
    if (absence.attack || absence.built || absence.trained || absence.seconds > 300) this.welcome = absence
  }
  private tickHold() {
    const now = Date.now()
    const seconds = (now - this.save.savedAt) / 1000
    // Raiders do not use a pause, a dialog or a battle to sneak in, also not while the tab is hidden.
    const wait = this.paused || this.introOpen || !!this.outcome || !!this.welcome || !!this.battle || this.conflict || this.newer
    if (seconds > 30 && !wait) {
      this.away(now)
      this.changed()
      return
    }
    const before = this.save.nextAttack
    const done = advance(this.save, Math.max(0, seconds))
    this.save.savedAt = now
    if (wait) this.save.nextAttack = before
    for (const b of done.built) this.toast(`${BUILDINGS[b.kind].name} ${b.level > 1 ? `reached level ${b.level}` : 'is finished'}.`, 'good')
    if (done.built.length) this.audio.play('done')
    if (done.trained && !this.save.training.length) this.toast('Your troops are ready.', 'good')
    if (done.built.length || done.trained) this.changed()
    if (!this.battle && attacksEnabled(this.save)) {
      if (before > WARNING && this.save.nextAttack <= WARNING) this.audio.play('horn')
      if (this.save.nextAttack <= 0) this.settleAttack()
    }
  }

  /**
   * Frames per second worth drawing now. Fights are always smooth; a hold
   * nobody touches, a dialog or a window in the background must not heat the machine.
   */
  private pace(t: number): number {
    if (this.battle && !this.paused) return 60
    if (!this.focused || this.paused || this.dialogOpen) return 12
    return this.placing || t - this.touched < 1500 ? 60 : 30
  }

  private frame = (t: number) => {
    this.raf = requestAnimationFrame(this.frame)
    try {
      this.draw(t)
    } catch (error) {
      console.error(error)
      this.fail(error)
    }
  }
  /** Stops everything after an error, so that no fight goes on behind the message. */
  fail(error: unknown) {
    if (this.crash) return
    cancelAnimationFrame(this.raf)
    this.crash = error instanceof Error ? error : new Error(String(error))
    this.audio.setPaused(true)
    this.notify()
  }
  private draw(t: number) {
    // A little early is fine, or a 60 Hz screen would drop every other frame.
    if (t - this.last < 1000 / this.pace(t) - 4) return
    const late = Math.max(0, (t - this.last) / 1000)
    const dt = Math.min(0.1, late)
    this.last = t
    if (this.battle && !this.paused) this.stage.keepPace(late)
    this.stage.shadowEvery = this.battle || this.placing ? 2 : 4
    this.tickHold()
    this.ageToasts(dt)
    this.audio.tick()
    this.liftView(dt)
    if (this.battle && this.view) this.battleFrame(this.battle, this.view, dt)
    else if (this.base) {
      const m = this.input.move()
      const speed = this.stage.distance * 0.55 * dt
      if (!this.paused) this.panBy(m.x * speed, m.y * speed)
      this.audio.setScene('hold')
      const at = this.placing ? this.base.tileAt(this.input.x, this.input.y, this.placing.kind) : null
      this.base.frame(dt, this.save, this.selected, this.placing, at)
    }
    this.stage.frame(this.paused ? 0 : dt)
    for (const fn of this.frames) fn()
    this.sinceNotify += dt
    if (this.sinceNotify > (this.battle ? 0.1 : 0.25)) {
      this.sinceNotify = 0
      this.notify()
    }
    this.sinceSave += dt
    if (this.sinceSave > 10) this.write()
  }

  private battleFrame(b: Battle, view: BattleView, dt: number) {
    const { world } = b
    const { input } = this
    if (input.aimless) this.aimless = true
    const aim = ((this.touch || this.aimless) && world.hero ? autoAim(world, world.hero) : this.stage.groundAt(input.x, input.y, 0.7)) ?? { x: 0, y: 0 }
    if (!this.paused && !world.outcome) {
      const deploying = this.troop !== null
      input.fill(this.hero, aim, !deploying)
      this.hero.auto = this.save.settings.auto
      this.hero.free = this.touch || this.aimless
      this.deployWait -= dt
      if (deploying && this.deployWait <= 0 && input.takeLeft()) this.deployAt()
      this.rest += dt
      let used = false
      while (this.rest >= STEP) {
        this.rest -= STEP
        step(world, this.hero)
        if (!used) {
          used = true
          input.used(deploying)
          this.hero.melee = input.melee(!deploying)
          this.hero.ranged = input.ranged()
          for (const t of TAPS) this.hero[t] = false
        }
        if (world.outcome) break
      }
      const boss = world.dungeon && world.units.find((u) => u.boss)
      const awake = world.units.some((u) => u.side === FOE && u.hp > 0 && !u.asleep)
      this.audio.setScene(b.type !== 'dungeon' ? 'battle' : boss && !boss.asleep ? 'boss' : awake ? 'battle' : 'dungeon')
    }
    view.frame(this.paused ? 0 : dt, this.rest / STEP, lockMark(world) ?? aim, this.troop !== null)
    if (world.outcome && !this.paused) {
      this.endDelay += dt
      if (this.endDelay > 1.1) this.finish()
    }
  }

  private deployAt(spot?: { x: number; y: number }) {
    const world = this.battle?.world
    const kind = this.troop
    const at = spot ?? this.stage.groundAt(this.input.x, this.input.y)
    if (!world || !kind || !at) return
    if (deploy(world, kind, at.x, at.y, troopScale(this.save.troopLevels[kind]))) {
      takeTroops(this.save, { [kind]: 1 })
      this.deployWait = DEPLOY_EVERY
      if (!world.reserve[kind]) {
        this.troop = null
        // The button held for the last troop must not start the blade.
        this.input.release()
      }
    } else {
      this.deployWait = 0.5
      this.audio.play('deny')
      this.toast('Troops cannot land there. Pick open ground that is not red.', 'bad')
    }
  }

  private lift = 0
  /** Keeps what matters clear of the controls below, and on an upright phone of the goal card above. */
  private liftView(dt: number) {
    const card = !this.battle && !this.placing && !this.panel && this.selected === null && innerWidth < 640
    const want = card ? (innerHeight < 704 ? -0.21 : -0.08) : this.battle && this.touch ? 0.06 : 0
    const left = want - this.lift
    // In a fight the aim must be right from the first frame; in the hold a jump would only confuse.
    this.lift = this.battle || Math.abs(left) < 0.002 ? want : this.lift + left * (1 - Math.exp(-dt * 10))
    this.stage.setLift(this.lift)
  }

  private panBy(x: number, y: number) {
    const pan = this.base?.pan
    if (!pan) return
    pan.x = Math.min(33, Math.max(5, pan.x + x))
    pan.y = Math.min(33, Math.max(5, pan.y + y))
  }

  // ------------------------------------------------------------------ input

  /** Moves the view to a building, for those who reach it with the Tab key. */
  lookAt(id: number) {
    const b = this.save.buildings.find((o) => o.id === id)
    const pan = this.base?.pan
    if (!b || !pan) return
    const half = BUILDINGS[b.kind].size / 2
    pan.x = b.x + MARGIN + half
    pan.y = b.y + MARGIN + half
    this.panBy(0, 0)
  }

  /** Places a DOM marker over a building; false while there is no hold on screen. */
  anchor(id: number): { x: number; y: number } | null {
    const b = this.save.buildings.find((o) => o.id === id)
    return b && this.base ? this.base.anchor(b) : null
  }

  get dialogOpen() {
    return this.introOpen || !!this.outcome || !!this.welcome || this.conflict || this.newer
  }

  /** On a phone Back closes this, like Escape. The first introduction has nothing behind it to go back to. */
  private get somethingOpen() {
    return this.introOpen ? this.save.introSeen : !!this.outcome || !!this.welcome || this.paused || !!this.placing || !!this.panel || this.selected !== null
  }

  private listen() {
    const on = <K extends keyof WindowEventMap>(target: Window | HTMLElement | Document, type: K | string, fn: (e: never) => void, options?: AddEventListenerOptions) => {
      target.addEventListener(type, fn as EventListener, options)
      this.off.push(() => target.removeEventListener(type, fn as EventListener, options))
    }
    on(window, 'keydown', (e: KeyboardEvent) => this.keyDown(e))
    on(window, 'keyup', (e: KeyboardEvent) => this.input.keyUp(e.code))
    const touch = () => (this.touched = performance.now())
    // Before anything else sees the press, so that the right controls are on screen.
    on(window, 'pointerdown', (e: PointerEvent) => {
      this.audio.unlock()
      this.byKey = false
      const finger = e.pointerType === 'touch'
      if (finger === this.touch || !e.pointerType) return
      this.touch = finger
      // The stick and the buttons go away and could not be let go any more.
      this.input.clear()
      this.notify()
    }, { capture: true })
    for (const type of ['pointermove', 'pointerdown', 'wheel', 'keydown', 'keyup']) on(window, type, touch, { passive: true })
    on(window, 'focus', () => (this.focused = true))
    on(this.host, 'webglcontextlost', () => {
      if (this.battle) this.setPaused(true)
      this.write()
      this.toast(`The graphics were interrupted. The picture should come back by itself; if not, reload the page.${this.storageBroken ? '' : ' Your hold is saved.'}`, 'bad')
    }, { capture: true })
    on(window, 'blur', () => {
      this.focused = false
      this.input.clear()
      this.fingers.clear()
      // Nobody should die while answering a message in another window.
      if (this.battle && !this.battle.world.outcome) this.setPaused(true)
    })
    on(window, 'beforeunload', (e: BeforeUnloadEvent) => {
      if (this.battle && !this.crash && !this.battle.world.outcome && (this.battle.type !== 'raid' || this.battle.world.started)) e.preventDefault()
    })
    on(window, 'pointermove', (e: PointerEvent) => this.pointerMove(e))
    on(window, 'pointerup', (e: PointerEvent) => {
      // Browsers count a tap only when the finger leaves, and only then allow sound.
      this.audio.unlock()
      this.pointerUp(e)
    })
    // The system took the pointer away, so no release will follow.
    on(window, 'pointercancel', (e: PointerEvent) => {
      this.fingers.delete(e.pointerId)
      this.input.left = this.input.right = false
      this.drag = null
    })
    on(this.host, 'pointerdown', (e: PointerEvent) => this.pointerDown(e))
    on(this.host, 'contextmenu', (e: Event) => e.preventDefault())
    on(this.host, 'wheel', (e: WheelEvent) => {
      e.preventDefault()
      // A mouse wheel sends one big step, a trackpad many small ones, a pinch even smaller ones.
      const pixels = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 100 : 1) * (e.ctrlKey ? 6 : 1)
      this.zoomBy(Math.exp(Math.min(100, Math.max(-100, pixels)) * 0.0007))
    }, { passive: false })
    on(document, 'visibilitychange', () => {
      if (!document.hidden) return
      if (this.battle) this.setPaused(true)
      this.write()
    })
    on(window, 'pagehide', () => {
      this.wrapUp()
      this.write()
    })
    // Back from the browser's memory: another tab may have played on in the meantime.
    on(window, 'pageshow', (e: PageTransitionEvent) => {
      if (e.persisted) window.location.reload()
    })
    // Sent by the site before the browser's Back button closes the game.
    on(window, LEAVE, (e: Event) => {
      if (this.leaving || this.crash || this.conflict || this.newer || this.battle?.world.outcome) return
      // A paused fight is left the second time.
      if (this.battle ? this.paused : !this.somethingOpen) return
      e.preventDefault()
      if (this.battle) this.setPaused(true)
      else this.escape()
    })
    on(window, 'storage', (e: StorageEvent) => {
      if (e.key !== SAVE_KEY && e.key !== null) return
      this.conflict = true
      this.setPaused(true)
      this.notify()
    })
  }

  private zoomBy(by: number) {
    const [min, max] = this.battle ? [18, 52] as const : [22, 58] as const
    this.stage.distance = this.zoom[this.place()] = Math.min(max, Math.max(min, this.stage.distance * by))
  }

  private keyDown(e: KeyboardEvent) {
    if (this.crash) return
    this.byKey = true
    if (!e.altKey && !e.ctrlKey && !e.metaKey) learnKey(e.code, e.key)
    const el = e.target as HTMLElement | null
    // A slider keeps its arrow keys, but Escape always works.
    if ((el instanceof HTMLInputElement && e.code !== 'Escape') || e.metaKey || e.ctrlKey || e.altKey) return
    this.audio.unlock()
    if (e.code === 'Escape' && !e.repeat) return this.escape()
    if (e.code === 'KeyM' && !e.repeat) return this.toggleMute()
    if (this.dialogOpen || this.paused) return
    // By what is printed on the key, since it sits elsewhere on every keyboard.
    if (e.key === '+' || e.key === '=') return this.zoomBy(0.92)
    if (e.key === '-') return this.zoomBy(1.08)
    if (this.battle) {
      // Space must roll, not press the button that was clicked last.
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
      if (e.code === 'KeyY' && !e.repeat) return this.toggleAuto()
      const slot = e.shiftKey ? /^Digit([1-6])$/.exec(e.code) : null
      if (slot) {
        if (this.battle.type !== 'raid' || e.repeat) return
        const kind = (Object.keys(TROOPS) as TroopKind[])[Number(slot[1]) - 1]!
        if (this.battle.world.reserve[kind]) this.pickTroop(kind)
        return
      }
      // Without a pointer the troop lands where the hero stands. Held down, more follow.
      if (e.code === 'Enter' && this.troop && !(el instanceof HTMLButtonElement)) {
        e.preventDefault()
        const hero = this.battle.world.hero
        if (hero && hero.hp > 0 && this.deployWait <= 0) this.deployAt({ x: hero.x, y: hero.y })
        return
      }
    } else {
      const panel = PANELS[Number(/^Digit([1-7])$/.exec(e.code)?.[1]) - 1]
      if (panel && !e.repeat) return this.openPanel(panel)
      if (e.code === 'KeyC' && !e.repeat) return this.collectAll()
      if (this.placing && e.code === 'Enter' && !e.repeat && !(el instanceof HTMLButtonElement)) return this.confirmPlacing()
      if (this.placing?.row && e.code === 'KeyT' && !e.repeat) return this.turnRow()
      if (this.panel) return
    }
    this.input.keyDown(e.code)
  }
  private escape() {
    if (this.conflict || this.newer) return
    if (this.introOpen) {
      // Whoever knows it already may close it on any page.
      if (this.save.introSeen) this.closeIntro()
      return
    }
    if (this.outcome) this.closeOutcome()
    else if (this.welcome) this.closeWelcome()
    else if (this.paused) this.setPaused(false)
    else if (this.placing) this.cancelPlacing()
    else if (this.troop) this.pickTroop(null)
    else if (this.panel || this.selected !== null) {
      this.panel = null
      this.select(null)
    } else this.setPaused(true)
  }

  private pointerDown(e: PointerEvent) {
    this.aimless = false
    this.input.x = e.clientX
    this.input.y = e.clientY
    if (e.pointerType === 'touch') {
      this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (this.fingers.size > 1) {
        // A second finger zooms, so the first one no longer drags or presses.
        this.input.release()
        this.drag = null
        return
      }
      // In a fight the ground only takes troops; the hero listens to the stick and the buttons.
      if (this.battle && !this.troop) return
    }
    // Leave a focused button, so that the keyboard drives the hero again.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    this.input.press(e.button)
    if (this.battle) {
      if (e.button === 1) {
        e.preventDefault()
        this.input.tap('lock')
      }
      return
    }
    if (e.button === 2) {
      if (this.placing) this.cancelPlacing()
      return
    }
    this.drag = { x: e.clientX, y: e.clientY, moved: false }
    this.drawn = this.placing?.kind === 'wall' ? this.base?.tileAt(e.clientX, e.clientY, 'wall') ?? null : null
  }
  private pointerMove(e: PointerEvent) {
    const wall = this.placing?.kind === 'wall' && this.placing.moving === null
    if (e.pointerType === 'touch') {
      const old = this.fingers.get(e.pointerId)
      // This finger is on a button.
      if (!old) return
      if (this.fingers.size > 1) return this.pinch(e, old)
      this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    }
    this.input.x = e.clientX
    this.input.y = e.clientY
    this.aimless = false
    if (!this.drag || this.battle) return
    const dx = e.clientX - this.drag.x
    const dy = e.clientY - this.drag.y
    if (!this.drag.moved && Math.hypot(dx, dy) < 6) return
    this.drag.moved = true
    if (wall) return this.drawWalls()
    this.drag.x = e.clientX
    this.drag.y = e.clientY
    this.dragGround(dx, dy)
  }
  /** Two fingers: apart is closer, and together they move the ground. */
  private pinch(e: PointerEvent, old: { x: number; y: number }) {
    const other = [...this.fingers].find(([id]) => id !== e.pointerId)![1]
    const before = Math.hypot(old.x - other.x, old.y - other.y)
    const after = Math.hypot(e.clientX - other.x, e.clientY - other.y)
    if (before > 20 && after > 20) this.zoomBy(before / after)
    if (!this.battle) this.dragGround((e.clientX - old.x) / 2, (e.clientY - old.y) / 2)
    this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }
  private dragGround(dx: number, dy: number) {
    const k = this.stage.distance / 1500
    // Drag right moves the ground right, so the camera goes left.
    this.panBy(-(dx + dy * 1.4) * k, (dx - dy * 1.4) * k)
  }
  private pointerUp(e: PointerEvent) {
    if (e.pointerType === 'touch' && !this.fingers.delete(e.pointerId)) return
    if (e.button === 0) this.input.left = false
    if (e.button === 2) this.input.right = false
    const drag = this.drag
    this.drag = null
    if (!drag || drag.moved || this.battle || !this.base || e.button !== 0) return
    // A finger hides what it points at, so the building waits there for the button. Walls go down at once.
    if (this.placing && e.pointerType === 'touch' && (this.placing.kind !== 'wall' || this.placing.moving !== null)) return
    if (this.placing) return this.placeAt()
    const id = this.base.pick(this.save, e.clientX, e.clientY)
    const b = this.save.buildings.find((o) => o.id === id)
    if (b) this.audio.play('click')
    this.select(b ? b.id : null)
    if (!b && this.panel) {
      this.panel = null
      this.notify()
    }
  }

  dispose() {
    cancelAnimationFrame(this.raf)
    for (const fn of this.off) fn()
    this.listeners.clear()
    this.wrapUp()
    this.write()
    this.endBattleView()
    this.base?.dispose()
    this.stage.dispose()
    this.audio.dispose()
    this.frames.clear()
  }
}
