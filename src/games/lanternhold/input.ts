import { TAPS, type HeroInput, type Tap } from './rules/battle'

const ROOT_HALF = Math.SQRT1_2
const TAP_KEYS: Record<string, Tap> = {
  Space: 'roll', KeyQ: 'special', KeyH: 'rally', KeyL: 'lock',
  // Blades on the digits, the bow on R and T, everything to drink on the lower row, spells beside the walking keys.
  Digit1: 'blade1', Digit2: 'blade2', Digit3: 'blade3', Digit4: 'blade4', Digit5: 'blade5', KeyT: 'bow',
  KeyZ: 'potion', KeyX: 'fury', KeyC: 'ward', KeyV: 'haste', KeyB: 'gleam', KeyE: 'lance', KeyF: 'rime', KeyG: 'storm',
}

const printed = new Map<string, string>()
/** Remembers what is printed on a key: on a German or French keyboard the letters sit elsewhere. */
export function learnKey(code: string, key: string) {
  if (/^Key[A-Z]$/.test(code) && /^[!-~]$/.test(key)) printed.set(code, key.toUpperCase())
}
/** What the player's keyboard shows where an English one has this letter. */
export const keycap = (letter: string) => printed.get(`Key${letter}`) ?? letter
/** Some browsers tell the whole layout at once; elsewhere it is learned key by key. */
export async function learnLayout() {
  try {
    const { keyboard } = navigator as { keyboard?: { getLayoutMap?: () => Promise<Map<string, string>> } }
    const layout = await keyboard?.getLayoutMap?.()
    layout?.forEach((key, code) => learnKey(code, key))
  } catch {
    // Not allowed here, so the English names stay until a key is pressed.
  }
}

/** Keyboard and pointer state. Taps stay latched until a simulation step has used them. */
export class Input {
  x = 0
  y = 0
  left = false
  right = false
  /** The stick on a touch screen: right and down, up to 1 long. */
  private readonly stick = { x: 0, y: 0 }
  /** Blade and bow buttons on a touch screen. `quick` keeps a tap shorter than a frame. */
  private readonly pads = { melee: { held: false, quick: false }, ranged: { held: false, quick: false } }
  /** A click shorter than a frame still counts once. */
  private quick = { left: false, right: false }
  private readonly keys = new Set<string>()
  private readonly taps = new Set<Tap>()

  keyDown(code: string) {
    const tap = TAP_KEYS[code]
    if (tap && !this.keys.has(code)) this.taps.add(tap)
    // For trackpads, where holding a right click while aiming is close to impossible.
    if (code === 'KeyR' && !this.keys.has(code)) this.quick.right = true
    if (code === 'KeyJ' && !this.keys.has(code)) this.pads.melee.quick = true
    if (code === 'KeyK' && !this.keys.has(code)) this.pads.ranged.quick = true
    this.keys.add(code)
  }
  press(button: number) {
    if (button === 0) this.left = this.quick.left = true
    if (button === 2) this.right = this.quick.right = true
  }
  steer(x: number, y: number) {
    this.stick.x = x
    this.stick.y = y
  }
  pad(which: 'melee' | 'ranged', on: boolean) {
    this.pads[which].held = on
    if (on) this.pads[which].quick = true
  }
  tap(what: Tap) {
    this.taps.add(what)
  }
  /** Lets go of the mouse buttons without counting a click. */
  release() {
    this.left = this.right = this.quick.left = this.quick.right = false
  }
  /** True while the left button is down, and once for a quick click. */
  takeLeft(): boolean {
    const hit = this.left || this.quick.left
    this.quick.left = false
    return hit
  }
  keyUp(code: string) {
    this.keys.delete(code)
    // A Mac does not report keys that are let go while Cmd is down, and the hero would walk on alone.
    if (code.startsWith('Meta')) this.keys.clear()
  }
  clear() {
    this.keys.clear()
    this.taps.clear()
    this.release()
    this.steer(0, 0)
    for (const p of Object.values(this.pads)) p.held = p.quick = false
  }
  /** Blade or bow by a key that needs no pointer: then the hero aims alone. */
  get aimless() {
    return this.keys.has('KeyJ') || this.keys.has('KeyK')
  }
  private held(...codes: string[]) {
    return codes.some((c) => this.keys.has(c)) ? 1 : 0
  }
  /** Movement on the ground. Up on the screen is away from the camera, along -x and -z. */
  move(): { x: number; y: number } {
    let sx = this.held('KeyD', 'ArrowRight') - this.held('KeyA', 'ArrowLeft')
    let sy = this.held('KeyS', 'ArrowDown') - this.held('KeyW', 'ArrowUp')
    let d = Math.hypot(sx, sy)
    if (!d) {
      sx = this.stick.x
      sy = this.stick.y
      d = 1
    }
    return { x: ((sx + sy) * ROOT_HALF) / d, y: ((sy - sx) * ROOT_HALF) / d }
  }
  /** Whether the blade swings now. `mouse` is false while the left button belongs to a troop. */
  melee(mouse: boolean) {
    return (mouse && (this.left || this.quick.left)) || this.keys.has('KeyJ') || this.pads.melee.held || this.pads.melee.quick
  }
  ranged() {
    return this.right || this.quick.right || this.keys.has('KeyR') || this.keys.has('KeyK') || this.pads.ranged.held || this.pads.ranged.quick
  }
  fill(out: HeroInput, aim: { x: number; y: number }, attack: boolean) {
    const m = this.move()
    out.mx = m.x
    out.my = m.y
    out.aimX = aim.x
    out.aimY = aim.y
    out.melee = this.melee(attack)
    out.ranged = this.ranged()
    for (const t of TAPS) out[t] = this.taps.has(t)
  }
  /** A step has read the input. While a troop is picked the click still belongs to it. */
  used(deploying: boolean) {
    this.taps.clear()
    this.quick.right = this.pads.melee.quick = this.pads.ranged.quick = false
    if (!deploying) this.quick.left = false
  }
}
