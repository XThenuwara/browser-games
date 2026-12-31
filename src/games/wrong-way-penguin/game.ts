import { KM } from './rules/track'
import { readJournal, writeJournal, type Journal } from './rules/journal'
import type { Route } from './rules/land'
import { alongWay, SOULS } from './rules/souls'
import { choose, choosePath, forkAt, getUp, help, honk, kmWalked, newWorld, startTrek, step, take, type Goal, type Happening, type World } from './rules/world'
import { Sound } from './view/audio'
import { BUGLE, Stage } from './view/stage'

const ZONE_TEXT = {
  plain: 'The mountains, 70 km away. Follow the flags.',
  ice: 'Blue ice, full of cracks. Cross on the snow bridges, or slide over the narrow ones at full speed.',
  thin: 'Thin ice. White plates hold for a moment, blue ones break. Bugle can hear what is hollow (H).',
  slope: 'A long way down. Something creaks under the snow.',
  ridge: 'Up on the ridge. The wind pushes, and the edges are only snow. Stay in the middle.',
  gorge: 'Loose ice above. Stay out of the shadows, or let Bugle bring it down first (H).',
  storm: 'White-out. Lean against the wind.',
  hills: 'Up from here. Sliding does not work uphill.',
  pass: 'Almost there. Keep walking.',
}
const WAY_TEXT: Record<Route, string> = {
  lake: 'Down to the lake, along the red flags.',
  ridge: 'Up to the ridge, along the blue flags.',
  slope: 'Straight down, along the red flags.',
  gorge: 'Into the gorge, along the yellow flags.',
}
/** Seconds into the last scene at which its card appears. */
export const CARD = 19
const LEFT = ['ArrowLeft', 'KeyA']
const RIGHT = ['ArrowRight', 'KeyD']
const DOWN = ['Space', 'ArrowDown', 'KeyS']

/** Joins rules, view and sound; owns the frame loop and what is kept in the browser. */
export class Game {
  world: World
  journal: Journal = readJournal()
  paused = false
  caption = ''
  /** Goes up whenever the screen has something new to show. */
  version = 0
  private until = 0
  private clock = 0
  private last = 0
  private told = 0
  private raf = 0
  private people = false
  private met = false
  private creak = 9
  private steps = 0
  private keys = new Set<string>()
  private touch = { left: false, right: false, slide: false }
  private listeners = new Set<() => void>()
  private sound = new Sound()
  private stage: Stage

  constructor(host: HTMLElement, seed = Math.floor(Math.random() * 1e9)) {
    this.world = newWorld(seed)
    this.stage = new Stage(host)
    this.sound.mute(this.journal.muted)
    window.addEventListener('keydown', this.down)
    window.addEventListener('keyup', this.up)
    window.addEventListener('blur', this.away)
    document.addEventListener('visibilitychange', this.away)
    this.raf = requestAnimationFrame(this.frame)
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }
  snapshot = () => this.version
  private tell() {
    this.version++
    for (const fn of this.listeners) fn()
  }

  get playing() {
    return this.world.phase === 'crossing' || this.world.phase === 'trek'
  }

  choose(goal: Goal) {
    this.sound.start()
    choose(this.world, goal)
    this.say(goal === 'sea' ? 'Follow the others to the water.' : 'Follow the others to the camp.', 4)
  }
  choosePath(side: 'left' | 'right') {
    const way = choosePath(this.world, side)
    if (!way) return
    this.letGo()
    this.say(WAY_TEXT[way], 5)
  }
  help() {
    const { near, stamps } = this.world
    const s = help(this.world)
    if (!s) {
      if (near && this.world.stamps !== stamps) {
        this.sound.play('stamp')
        this.stage.hit('stamp')
        this.tell()
      }
      return
    }
    if (s.id === 'seal') {
      this.sound.play('open')
      this.stage.hit('open')
    }
    this.sound.play('help')
    this.say(SOULS[s.id].thanks, 5)
  }
  honk() {
    if (this.world.phase !== 'trek' || this.world.n < BUGLE || !honk(this.world)) return
    this.sound.honk()
  }
  take() {
    const s = take(this.world)
    if (!s) return
    this.sound.play('take')
    this.say(SOULS[s.id].take!.after, 5)
  }
  /** Straight to the last card. */
  skip() {
    this.world.since = Math.max(this.world.since, CARD)
    this.tell()
  }
  /** On to the mountains after all, with what the sea or the camp gave. */
  leave() {
    const from = this.world.ending
    if (from !== 'sea' && from !== 'camp') return
    startTrek(this.world, from)
    this.people = this.met = false
    this.say(from === 'sea' ? 'A full belly, and the wrong way again.' : 'Warm feathers, and the wrong way again.', 5)
  }
  getUp() {
    getUp(this.world)
    this.stage.jump()
    this.say('Up again. The same way.', 4)
  }
  again() {
    this.world = newWorld(Math.floor(Math.random() * 1e9))
    this.people = this.met = false
    this.caption = ''
    this.stage.jump()
    this.tell()
  }
  pause(on: boolean) {
    if (on && !this.playing) return
    this.paused = on
    this.letGo()
    this.sound.mute(on || this.journal.muted)
    this.tell()
  }
  toggleSound() {
    this.journal = { ...this.journal, muted: !this.journal.muted }
    this.sound.mute(this.journal.muted || this.paused)
    writeJournal(this.journal)
    this.tell()
  }
  hold(what: keyof Game['touch'], on: boolean) {
    this.touch[what] = on
  }

  private letGo() {
    this.keys.clear()
    this.touch = { left: false, right: false, slide: false }
  }
  private say(text: string, seconds: number) {
    this.caption = text
    this.until = this.clock + seconds
    this.tell()
  }

  private down = (e: KeyboardEvent) => {
    if (!this.playing || e.metaKey || e.ctrlKey || e.altKey) return
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (!e.repeat) this.pause(!this.paused)
      return
    }
    if (this.paused || ![...LEFT, ...RIGHT, ...DOWN, 'KeyE', 'KeyQ', 'KeyH'].includes(e.code)) return
    if (forkAt(this.world)) {
      // A key still held from steering is no answer.
      if (!e.repeat && (LEFT.includes(e.code) || RIGHT.includes(e.code))) this.choosePath(LEFT.includes(e.code) ? 'left' : 'right')
      e.preventDefault()
      return
    }
    if (e.code === 'KeyH') {
      if (!e.repeat) this.honk()
      return
    }
    if (e.code === 'KeyE' || e.code === 'KeyQ') {
      if (!e.repeat) this[e.code === 'KeyE' ? 'help' : 'take']()
      return
    }
    // Space on a focused button would press it as well.
    e.preventDefault()
    this.keys.add(e.code)
  }
  private up = (e: KeyboardEvent) => {
    if (this.keys.delete(e.code)) e.preventDefault()
  }
  private away = (e: Event) => {
    if (e.type === 'blur' || document.hidden) this.pause(true)
  }

  private input() {
    const on = (codes: string[]) => codes.some((c) => this.keys.has(c))
    const left = this.touch.left || on(LEFT)
    const right = this.touch.right || on(RIGHT)
    return { turn: (right ? 1 : 0) - (left ? 1 : 0), slide: this.touch.slide || on(DOWN) }
  }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame)
    const dt = Math.min(0.1, Math.max(0, (now - (this.last || now)) / 1000))
    this.last = now
    if (this.paused) return
    this.advance(dt)
    this.stage.draw(this.world, this.clock, dt)
  }

  /** Steps of at most 1/60 s, so a slow computer does not walk through a ridge. */
  advance(dt: number) {
    this.clock += dt
    const input = this.input()
    for (let left = dt; left > 1e-6; left -= 1 / 60) for (const h of step(this.world, input, Math.min(left, 1 / 60))) this.happened(h)
    const w = this.world
    if (w.phase === 'trek' && !this.met && w.n > BUGLE) {
      this.met = true
      this.say('This is Bugle. He has a horn, no plan, and is coming with you.', 6)
      this.honk()
    }
    this.creak -= dt
    if (this.creak < 0) {
      this.creak = 4 + Math.random() * 7
      if (w.phase === 'trek' && ['ice', 'thin', 'slope'].includes(w.zone)) this.sound.groan()
    }
    if (w.phase === 'trek' && !this.people && w.n > 52) {
      this.people = true
      this.say('People. Their rule: stand still and let the penguin pass.', 6)
    }
    if (this.caption && this.clock > this.until) {
      this.caption = ''
      this.tell()
    }
    this.steps += w.sliding ? 0 : w.speed * dt
    if (this.steps > 1) {
      this.steps = 0
      this.sound.step()
    }
    this.sound.blow(w.zone === 'storm' && w.phase === 'trek' ? 1 : 0.15 + w.daze * 0.2, this.clock)
    const scene = w.ending === 'kind' || w.ending === 'cold'
    if ((this.playing || scene) && this.clock - this.told > 0.1) {
      this.told = this.clock
      this.tell()
    }
  }

  private happened(h: Happening) {
    const w = this.world
    if (h === 'daze') {
      this.sound.play('daze')
      this.say('Something is off. Your feet want to go another way. Steer against them, or let them walk.', 8)
    } else if (h === 'turned') {
      this.say(ZONE_TEXT.plain, 6)
    } else if (h === 'zone') {
      this.say(ZONE_TEXT[w.zone], 7)
      if (w.zone === 'thin') this.honk()
    } else if (h === 'fork') {
      this.letGo()
      this.caption = ''
      this.tell()
    } else if (h === 'edge') {
      this.sound.play('shatter')
      this.sound.play('fall')
      this.stage.hit('edge')
      this.say('The edge was only snow. Bugle pulls you up again.', 3)
    } else if (h === 'drop' || h === 'crash') this.sound.play(h)
    else if (h === 'struck') {
      this.sound.play('bump')
      this.say('Right on the head.', 2)
    } else if (h === 'quake') {
      this.sound.quake()
      this.honk()
      this.say('The slope is breaking away! Slide, and stay in the middle.', 6)
    } else if (h === 'escaped') this.say('It holds. There is no way back now.', 5)
    else if (h === 'swept') {
      this.sound.play('fall')
      this.stage.hit('fall')
      this.say('Buried, dug out, and back at the top.', 3)
    } else if (h === 'splash') {
      this.sound.play('splash')
      this.stage.hit('splash')
      this.say('Cold water. Back to where the plates begin.', 3)
    } else if (h === 'crackle' || h === 'shatter') {
      this.sound.play(h)
      if (h === 'shatter') this.stage.hit('shatter')
    }
    else if (h === 'spotted') {
      const s = alongWay(w.track.souls, w.routes)[w.spotted - 1]!
      if (s.state === 'waiting') this.say(`Somebody is out there, on your ${s.e < w.e ? 'left' : 'right'}.`, 5)
    } else if (h === 'passed') this.say('You walk on. It gets smaller behind you.', 4)
    else if (h === 'fall') {
      this.sound.play('fall')
      this.stage.hit('fall')
      this.say('Into the crack, and out again.', 2.5)
    } else if (h === 'fish' || h === 'bump') {
      this.sound.play(h)
      if (h === 'bump') this.stage.hit('bump')
    }
    else if (h === 'end') this.ended()
  }

  private ended() {
    const w = this.world
    this.caption = ''
    this.letGo()
    const found = w.ending && w.ending !== 'snow' && !this.journal.found.includes(w.ending) ? [...this.journal.found, w.ending] : this.journal.found
    const over = w.ending === 'kind' || w.ending === 'cold'
    const km = over ? KM : w.ending === 'snow' ? kmWalked(w) : 0
    this.journal = { ...this.journal, found, bestKm: Math.max(this.journal.bestKm, km) }
    writeJournal(this.journal)
    if (w.ending === 'kind' || w.ending === 'cold') this.sound.play(w.ending)
    this.tell()
  }

  dispose() {
    cancelAnimationFrame(this.raf)
    window.removeEventListener('keydown', this.down)
    window.removeEventListener('keyup', this.up)
    window.removeEventListener('blur', this.away)
    document.removeEventListener('visibilitychange', this.away)
    this.sound.dispose()
    this.stage.dispose()
  }
}
