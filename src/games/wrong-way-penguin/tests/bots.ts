import { FORKS, lane, trail, type Route } from '../rules/land'
import { kindOf, middle, plateAt, THIN, wear } from '../rules/plates'
import { alongWay } from '../rules/souls'
import { DROPS } from '../rules/track'
import { choosePath, forkAt, newWorld, startTrek, step, type Ending, type Input, type World } from '../rules/world'

export const DT = 1 / 60
export const WAYS: Route[][] = [['lake', 'slope'], ['lake', 'gorge'], ['ridge', 'slope'], ['ridge', 'gorge']]
/** Takes the given way at every fork. */
function decide(w: World, way: Route[]) {
  const fork = forkAt(w)
  if (fork) choosePath(w, fork.left === way[FORKS.indexOf(fork)] ? 'left' : 'right')
}
export function run(w: World, pilot: (w: World) => Input, seconds: number, way = WAYS[0]!) {
  let input = pilot(w)
  // Ten decisions a second are plenty for a pilot, and make the long walks quick to test.
  for (let i = 0; i < seconds * 60 && w.phase !== 'end'; i++) {
    if (i % 6 === 0) {
      decide(w, way)
      input = pilot(w)
    }
    step(w, input, DT)
  }
  return w
}
export const idle = () => ({ turn: 0, slide: false })
/** Steers for the next bridge, soul or fish and around rocks and falling ice, as a player who looks ahead does. */
export function careful(w: World, meet?: (w: World) => unknown): Input {
  if (w.near) meet?.(w)
  if (w.zone === 'thin' && w.n > THIN.from - 5 && w.n < THIN.to) return hop(w)
  const mine = (e: number, n: number) => Math.abs(e - lane(n, w.routes)) < 24
  const soul = meet && alongWay(w.track.souls, w.routes).find((s) => s.state === 'waiting' && s.n > w.n - 3 && s.n < w.n + 38)
  const crack = w.track.cracks.find((c) => c.n > w.n && c.n < w.n + 26 && mine(c.middle, c.n))
  // A fish on the way to somebody is taken along, and a hungry penguin goes further for it.
  const fish = w.track.fish.find((f) => !f.eaten && mine(f.e, f.n) && f.n > w.n + 1 && f.n < (soul ? soul.n - 3 : w.n + 40) && (!soul || Math.abs(soul.e - f.e) < (soul.n - f.n) * (w.strength < 60 ? 1.4 : 0.9)) && Math.abs(f.e - w.e) < (f.n - w.n) * 1.5)
  const goal = crack && !(soul && soul.n < crack.n) ? { e: crack.bridge, n: crack.n } : (fish ?? soul)
  // How far beside the middle of the way to be, so that a bend is not cut.
  let aside = goal ? goal.e - lane(goal.n, w.routes) : 0
  const now = w.e - lane(w.n, w.routes)
  const rock = w.track.ridges.find((r) => r.n > w.n - 0.5 && r.n < w.n + (w.sliding ? 16 : 7) && Math.abs(r.e - lane(r.n, w.routes) - now) < r.r + 1)
  if (rock) {
    const at = rock.e - lane(rock.n, w.routes)
    aside = at + (now >= at ? 1 : -1) * (rock.r + 1.6)
  }
  if (w.zone === 'slope') aside = Math.max(-7, Math.min(7, aside))
  if (w.zone === 'ridge') aside = Math.max(-3.4, Math.min(3.4, aside))
  if (w.zone === 'gorge') aside = clear(w, aside)
  const far = w.sliding ? 9 : 5
  const want = Math.atan2(lane(w.n + far, w.routes) + aside - w.e - w.gust * 0.9, far)
  const off = Math.max(-1.35, Math.min(1.35, want)) - w.heading
  return { turn: Math.abs(off) < 0.05 ? 0 : Math.sign(off), slide: w.zone === 'slope' && w.n > 603 }
}

/** The place across the gorge that is furthest from what is coming down, and not far from where it wants to be. */
function clear(w: World, aside: number) {
  let best = { aside, bad: Infinity }
  for (let a = -6.5; a <= 6.5; a += 0.5) {
    let bad = Math.abs(a - aside) * 0.1 + Math.abs(a - (w.e - lane(w.n, w.routes))) * 0.15
    w.track.drops.forEach((d, i) => {
      const age = w.drops.get(i)
      if (age === undefined || age >= DROPS.time || d.n < w.n - 2) return
      bad += 6 * Math.max(0, 1 - Math.abs(d.e - lane(d.n, w.routes) - a) / 3)
    })
    if (bad < best.bad) best = { aside: a, bad }
  }
  return best.aside
}

/** Over the thin ice: the cheapest chain of plates to the far side, by what can be seen from above. */
function hop(w: World): Input {
  const [q0, r0] = plateAt(w.e, Math.max(w.n, THIN.from))
  const cost = new Map([[`${q0},${r0}`, 0]])
  const open: { q: number; r: number; cost: number; first?: [number, number] }[] = [{ q: q0, r: r0, cost: 0 }]
  let goal: [number, number] = [q0, r0 + 1]
  while (open.length) {
    open.sort((a, b) => b.cost - a.cost)
    const at = open.pop()!
    if (middle(at.q, at.r).n >= THIN.to - 1) {
      if (at.first) goal = at.first
      break
    }
    for (const [dq, dr] of [[0, 1], [-1, 1], [1, 0], [-1, 0]] as const) {
      const [q, r] = [at.q + dq, at.r + dr]
      const m = middle(q, r)
      if (Math.abs(m.e - trail(m.n)) > 34 || wear(w.plates, w.seed, q, r) >= 0.7) continue
      const total = at.cost + (kindOf(w.seed, q, r) === 'thin' ? 8 : 1)
      if (total >= (cost.get(`${q},${r}`) ?? Infinity)) continue
      cost.set(`${q},${r}`, total)
      open.push({ q, r, cost: total, first: at.first ?? [q, r] })
    }
  }
  const to = middle(...goal)
  const off = Math.max(-1.35, Math.min(1.35, Math.atan2(to.e - w.e, to.n - w.n))) - w.heading
  return { turn: Math.abs(off) < 0.06 ? 0 : Math.sign(off), slide: false }
}

/** Walks many different ways to the end and names those that do not end as they should. */
export function wrongWalks(ending: Ending, pilot: (w: World) => Input, way: Route[], fine: (w: World) => boolean = () => true) {
  const wrong: string[] = []
  for (let seed = 1; seed <= 40; seed++) {
    const w = newWorld(seed)
    startTrek(w)
    run(w, pilot, 600, way)
    if (w.ending !== ending || !fine(w)) wrong.push(`${seed}: ${w.ending} at ${Math.round(w.n)}, ${w.track.souls.map((s) => s.state).join(' ')}`)
  }
  return wrong
}
