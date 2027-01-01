// Falldown: how well the cart handles, its stats, the power cell that turns up when the battery is low, and lightning.
// scripts/falldown.mjs copies this beside the game and calls it from there. Nothing here knows about Three.js.

/** 1 for a new cart, up to 6 from the steering kit and up to 3 from the levels of all other upgrades: 10 is the best there is. */
export const HANDS = 6
const OTHERS = 3
export function handling(up) {
  let rest = 0
  for (const k in up) if (k !== 'steer') rest += up[k]
  return 1 + Math.min(HANDS, up.steer || 0) + Math.min(OTHERS, rest * 0.1)
}

/** What a level of handling does. A new cart is already a little easier than Falldown was before. */
const kept = new Map()
export function feel(level) {
  const e = Math.round(level * 10) / 10
  let f = kept.get(e)
  if (!f) {
    f = {
      turn: 1.045 + 0.035 * e, // how fast it turns
      fade: 1 / (1.07 + 0.08 * e), // how much of that is lost at speed
      quick: 7.5 + 0.5 * e, // how soon it answers
      grab: 1.1 + 0.1 * e, // how soon a slide ends
      stop: 1.05 + 0.05 * e, // brakes
      rough: 1 / (0.92 + 0.08 * e), // how much grass and sand hold it back
      air: 0.97 + 0.03 * e, // drone and jet
    }
    kept.set(e, f)
  }
  return f
}

const V50 = 50 / 3.6
/** The radius of a turn at 50 km/h, in metres. */
export const turnRadius = (level) => {
  const f = feel(level)
  return (V50 * (1 + V50 * 0.035 * f.fade)) / (1.7 * f.turn)
}
/** Metres from 50 km/h to a stop. */
export const stopWay = (level) => (V50 * V50) / 2 / (12 * feel(level).stop)

/** The speed the cart really settles at on the flat, in m/s. The motor pulls less the faster it goes, and the air pushes back. */
export function topSpeed(vm, pull) {
  let a = 0
  let b = vm * 1.05
  for (let i = 0; i < 30; i++) {
    const v = (a + b) / 2
    if (pull * Math.min(1, 1.05 - v / vm) > 0.004 * v * v + 0.25) a = v
    else b = v
  }
  return a
}

/** Metres a charge lasts at speed v without any sun. */
export const range = (charge, v, saved = 0) => (charge / (0.62 * Math.min(1, v / 20) * (1 - saved))) * v

/** rows: [name, value, unit, share of the best there is, what raises it] */
export const specHtml = (rows) =>
  `<h3>Cart stats</h3><div class="specs">${rows
    .map(([n, v, u, q, by]) => `<div><span>${n}</span><b>${v}<i>${u}</i></b><u><s style="width:${Math.round(Math.max(0.03, Math.min(1, q)) * 100)}%"></s></u><small>${by}</small></div>`)
    .join('')}</div>`

/** Below this share of the battery, help may turn up. Once per time the battery runs low. */
export const LOW = 0.2
export const AGAIN = 0.4
/** 'cell' half of the time, 'storm' otherwise. */
export const rescue = (r) => (r < 0.5 ? 'cell' : 'storm')

/** Lightning: a ring on the ground shows for WARN seconds where it will strike. */
export const WARN = 1.4
export const STRIKE = 3.2
export const FULL = 4
export const lucky = (r) => r < 0.1
/** Where the next bolt goes: around the place the cart will have reached by then. */
export function aim(at, v, r1, r2) {
  const d = 12 * r1
  const a = r2 * Math.PI * 2
  return [at.x + v.x * WARN + Math.cos(a) * d, at.z + v.z * WARN + Math.sin(a) * d]
}

/** People to help before a companion comes to find you, however early on the trail that is. */
export const HELP = { pip: 1, scout: 3, volt: 6 }
