import { alongWay, honour, SOULS, type Soul } from './souls'
import { CREST, FLOOR, FORKS, lane, laneHeading, slopeAt, smooth, type Fork, type Route } from './land'
import { isBroken, isPlated, nameOf, plateAt, THIN, type Plates } from './plates'
import { BREAK, BRIDGE, brokenTo, DROPS, KM, makeTrack, SIDE, TREK, zoneAt, type Track, type ZoneId } from './track'

/** e is metres to the east, n metres to the north, where the mountains are. A heading of 0 looks north, a positive one east. */
export type Goal = 'sea' | 'camp'
export type Ending = Goal | 'kind' | 'cold' | 'snow'
export type Phase = 'choice' | 'crossing' | 'trek' | 'end'
export type Input = { turn: number; slide: boolean }
export type Happening = 'daze' | 'turned' | 'fish' | 'bump' | 'fall' | 'zone' | 'spotted' | 'passed' | 'crackle' | 'shatter' | 'splash' | 'quake' | 'swept' | 'escaped' | 'fork' | 'edge' | 'drop' | 'crash' | 'struck' | 'end'

export type World = {
  phase: Phase
  goal: Goal
  ending: Ending | null
  e: number
  n: number
  heading: number
  speed: number
  sliding: boolean
  /** Seconds left before the penguin is back on its feet. */
  stun: number
  /** 0 to 1: how lost it is. */
  daze: number
  walked: number
  time: number
  /** Seconds since the ending began. */
  since: number
  /** Seconds left of helping somebody. */
  busy: number
  /** Who is close enough to help. */
  near: Soul | null
  /** Hits left until the ice over the seal's hole breaks, 0 when nobody is stamping. */
  stamps: number
  /** The plates of thin ice that were stepped on. */
  plates: Plates
  /** The ways chosen so far, one for each fork. */
  routes: Route[]
  /** Seconds since each piece of loose ice in the gorge began to fall, by its number. */
  drops: Map<number, number>
  /** How far north the slope has broken away, 0 while it holds. */
  front: number
  /** Seconds left in which the horn shows what is hollow, and until Bugle has his breath back. */
  ring: number
  breath: number
  /** Who has come into sight, by number along the way. */
  spotted: number
  strength: number
  /** What the sea or the camp gave for the way. */
  gift: Goal | null
  zone: ZoneId
  /** Sideways push of the wind, in metres a second. */
  gust: number
  /** Where "Get up again" starts from. */
  mark: number
  risen: number
  track: Track
  seed: number
}

export const SHORE = 70
/** This far north there is no doubt about where the feet are going. */
export const LOST = 48
export const FULL = 100
/** Seconds into the ending at which the walk is over. */
export const REST = 6
/** How close is close enough to help. */
export const REACH = 5
export const STAMPS = 6
/** Strength after getting up again. */
export const RESTED = 75
const WALK = 3.7
const SLIDE = 8.5
/** From this speed on a slide carries over a narrow crack. */
export const LEAP = 6

export function newWorld(seed: number): World {
  return {
    phase: 'choice', goal: 'sea', ending: null, e: 0, n: 0, heading: 0, speed: 0, sliding: false, stun: 0, daze: 0, walked: 0, time: 0, since: 0, busy: 0, near: null, spotted: 0, stamps: 0, plates: new Map(), routes: [], drops: new Map(), front: 0, ring: 0, breath: 0,
    strength: FULL, gift: null, zone: 'plain', gust: 0, mark: 0, risen: 0, track: makeTrack(seed), seed,
  }
}

export function choose(w: World, goal: Goal) {
  if (w.phase !== 'choice') return
  w.phase = 'crossing'
  w.goal = goal
  w.heading = goal === 'sea' ? -Math.PI / 2 : Math.PI / 2
}

export function startTrek(w: World, gift: Goal | null = null) {
  Object.assign(w, { phase: 'trek', ending: null, e: 0, n: 0, heading: 0, speed: WALK, sliding: false, stun: 0, daze: 0.35, strength: gift === 'sea' ? FULL * 1.3 : FULL, gift, zone: 'plain', gust: 0, mark: 0, risen: 0 })
  Object.assign(w, { since: 0, busy: 0, near: null, spotted: 0, stamps: 0, plates: new Map(), routes: [], drops: new Map(), front: 0, ring: 0, breath: 0 })
  w.track = makeTrack(w.seed)
}

/** After lying down in the snow: on from the start of the last stretch, less rested than before. */
export function getUp(w: World) {
  if (w.ending !== 'snow') return
  // A fork that lies ahead again can be decided anew.
  w.routes = w.routes.filter((_, i) => FORKS[i]!.n <= w.mark)
  Object.assign(w, { phase: 'trek', ending: null, e: lane(w.mark, w.routes), n: w.mark, heading: laneHeading(w.mark, w.routes), drops: new Map(), speed: 0, since: 0, near: null, stamps: 0, plates: new Map(), front: 0, sliding: false, stun: 0, busy: 0, ring: 0, breath: 0, gust: 0, strength: RESTED, risen: w.risen + 1 })
  // The fish ahead are there again, those behind stay eaten.
  for (const f of w.track.fish) if (f.n > w.mark) f.eaten = false
  // Whoever was passed by lies ahead again. What was done stays done.
  for (const s of w.track.souls) if (s.n > w.mark && s.state === 'passed') s.state = 'waiting'
  w.spotted = alongWay(w.track.souls, w.routes).filter((s) => s.n <= w.mark).length
}

/** The fork somebody stands at and has not decided yet. */
export const forkAt = (w: World): Fork | null => {
  const next = FORKS[w.routes.length]
  return w.phase === 'trek' && next && w.n >= next.n ? next : null
}
export function choosePath(w: World, side: 'left' | 'right'): Route | null {
  const fork = forkAt(w)
  if (!fork) return null
  w.routes.push(fork[side])
  return fork[side]
}

/** What helping or taking would change right now, in the whole numbers on the screen. */
export const price = (w: World, s: Soul) => Math.min(SOULS[s.id].cost, Math.max(0, Math.ceil(w.strength) - 1))
export const gain = (w: World, s: Soul) => Math.min(SOULS[s.id].take?.gain ?? 0, Math.max(0, FULL - Math.ceil(w.strength)))
/** Not while it lies there dazed or is still busy with somebody. */
export const canAct = (w: World) => w.phase === 'trek' && !!w.near && w.busy <= 0 && w.stun <= 0
/** Leaves the ice over the seal's hole as it is. */
export function stopStamping(w: World) {
  if (!w.stamps) return false
  w.stamps = 0
  return true
}
/** On which side of the penguin somebody is, for whoever follows the flags round the next bend. */
export const sideOf = (w: World, s: Soul) => (s.e - lane(s.n, w.routes) < w.e - lane(w.n, w.routes) ? 'left' : 'right')

/** Stops for whoever is near. Gives what is left, if it is not enough. */
export function help(w: World): Soul | null {
  const s = w.near
  if (!s || !canAct(w)) return null
  if (s.id === 'seal') {
    // Ice does not break by itself: every call is one stamp.
    if (!w.stamps) w.stamps = STAMPS
    else w.stamps--
    if (w.stamps) return null
  }
  s.state = 'helped'
  w.strength = Math.max(1, w.strength - SOULS[s.id].cost)
  w.busy = 2.6
  w.near = null
  return s
}

/** Bugle blows his horn. Over ice the echo tells what is hollow. */
export function honk(w: World) {
  if ((w.phase !== 'trek' && w.phase !== 'crossing') || w.breath > 0) return false
  w.ring = 4
  w.breath = 6
  // In the gorge the blast brings down what hangs loose ahead, before anybody is under it.
  if (w.zone === 'gorge') w.track.drops.forEach((d, i) => {
    if (d.n > w.n + 3 && d.n < w.n + 50 && !w.drops.has(i)) w.drops.set(i, 0)
  })
  return true
}

export function take(w: World): Soul | null {
  const s = w.near
  const loot = s && SOULS[s.id].take
  if (!loot || w.stamps > 0 || !canAct(w)) return null
  s.state = 'robbed'
  w.strength = Math.min(Math.max(FULL, w.strength), w.strength + loot.gain)
  w.busy = 1.2
  w.near = null
  return s
}

export const kmWalked = (w: World) => Math.min(KM, (Math.max(0, w.n) / TREK) * KM)

const toward = (from: number, to: number, by: number) => (from < to ? Math.min(to, from + by) : Math.max(to, from - by))
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

function end(w: World, ending: Ending): Happening[] {
  w.phase = 'end'
  w.ending = ending
  w.since = 0
  w.near = null
  w.sliding = false
  return ['end']
}

/** Moves everything on by dt seconds (at most 0.05) and says what happened. */
export function step(w: World, input: Input, dt: number): Happening[] {
  w.time += dt
  if (w.phase === 'crossing') return cross(w, input, dt)
  if (w.phase === 'trek') return trek(w, input, dt)
  if (w.phase === 'end') w.since += dt
  // Slower and slower over the pass, until it sits down.
  if ((w.ending === 'kind' || w.ending === 'cold') && w.since < REST) {
    w.speed = 2.4 * (1 - w.since / REST) + 0.4
    w.heading = toward(w.heading, 0, dt)
    w.n += Math.cos(w.heading) * w.speed * dt
  } else w.speed = 0
  return []
}

function cross(w: World, input: Input, dt: number): Happening[] {
  const out: Happening[] = []
  w.speed = toward(w.speed, 3.4, 4 * dt)
  w.sliding = false
  const before = w.daze
  w.daze = Math.min(1, Math.max(0, (w.walked - 16) / 18))
  if (before === 0 && w.daze > 0) out.push('daze')
  // The mountains pull in waves. Steering is stronger than the pull, but only just.
  const pull = w.daze * (0.8 + 0.4 * Math.sin(w.time * 0.9))
  w.heading = wrap(w.heading + input.turn * 1.7 * dt)
  w.heading = toward(w.heading, 0, pull * dt)
  w.e += Math.sin(w.heading) * w.speed * dt
  w.n = Math.max(-25, w.n + Math.cos(w.heading) * w.speed * dt)
  w.walked += w.speed * dt
  if (w.e <= -SHORE) return [...out, ...end(w, 'sea')]
  if (w.e >= SHORE) return [...out, ...end(w, 'camp')]
  if (w.n >= LOST) {
    startTrek(w)
    out.push('turned')
  }
  return out
}

function trek(w: World, input: Input, dt: number): Happening[] {
  const out: Happening[] = []
  if (forkAt(w)) {
    const arrived = w.speed > 0
    w.speed = 0
    w.sliding = false
    w.near = null
    return arrived ? ['fork'] : []
  }
  const slope = slopeAt(w.e, w.n, w.heading)
  w.ring = Math.max(0, w.ring - dt)
  w.breath = Math.max(0, w.breath - dt)
  w.gust = w.zone === 'storm' ? 2.3 * Math.sin(w.time * 0.7) + 0.7 * Math.sin(w.time * 1.9) : w.zone === 'ridge' ? 1.7 * Math.sin(w.time * 0.8) + 1.1 * Math.sin(w.time * 0.27) + 0.4 * Math.sin(w.time * 2.1) : toward(w.gust, 0, 2 * dt)
  if (w.stun > 0) {
    w.stun = Math.max(0, w.stun - dt)
    w.speed = 0
    w.sliding = false
  } else if (w.busy > 0) {
    w.busy = Math.max(0, w.busy - dt)
    w.speed = 0
    w.sliding = false
  } else if (w.stamps > 0) {
    w.speed = 0
    w.sliding = false
  } else {
    w.sliding = input.slide
    // Uphill a belly is no use, downhill nothing is faster.
    const top = w.sliding ? Math.min(13.5, Math.max(1.5, SLIDE - slope * 28)) : Math.min(4.6, Math.max(1.6, WALK - slope * 3))
    w.speed = toward(w.speed, top, (w.speed < top ? 5 : 7) * dt)
    if (input.turn) w.heading += input.turn * (w.sliding ? 1 : 2.1) * dt
    else w.heading = toward(w.heading, laneHeading(w.n, w.routes), 1.1 * dt)
    w.heading = Math.min(1.4, Math.max(-1.4, w.heading))
  }
  const from = w.n
  const middle = lane(w.n, w.routes)
  const most = room(w)
  w.e = Math.min(middle + most, Math.max(middle - most, w.e + (Math.sin(w.heading) * w.speed + (w.stun || w.busy ? 0 : w.gust)) * dt))
  w.n += Math.cos(w.heading) * w.speed * dt

  thinIce(w, dt, out)
  slide(w, dt, out)
  narrow(w, dt, out)
  for (const r of w.track.ridges) {
    const dn = w.n - r.n
    if (dn > 3 || dn < -3) continue
    const de = w.e - r.e
    const far = Math.hypot(de, dn)
    const least = r.r + 0.45
    if (far >= least) continue
    const hard = w.speed > 5
    // Pushed out to the side it is nearer to, so that nobody gets stuck head on.
    const side = de >= 0 ? 1 : -1
    w.e = r.e + side * Math.max(Math.abs(de), 0.2) * (least / Math.max(far, 0.3))
    w.n = r.n + dn * (least / Math.max(far, 0.3))
    w.e += side * 1.5 * dt
    w.speed = Math.min(w.speed, 1.6)
    if (hard) {
      w.strength -= 7
      w.stun = 0.7
      out.push('bump')
    }
  }
  for (const c of w.track.cracks) {
    if (from >= c.n || w.n < c.n || Math.abs(w.e - c.bridge) < BRIDGE || Math.abs(w.e - c.middle) > c.reach) continue
    if (!c.wide && w.sliding && w.speed >= LEAP) continue
    w.n = c.n - 4
    w.heading = 0
    w.stun = 1.3
    w.strength -= 16
    out.push('fall')
  }
  for (const f of w.track.fish) {
    if (f.eaten || Math.abs(f.n - w.n) > 1.7 || Math.hypot(f.e - w.e, f.n - w.n) > 1.7) continue
    f.eaten = true
    w.strength = Math.min(Math.max(FULL, w.strength), w.strength + 18)
    out.push('fish')
  }

  w.near = null
  alongWay(w.track.souls, w.routes).forEach((s, i) => {
    if (i >= w.spotted && s.n - w.n < 42) {
      w.spotted = i + 1
      out.push('spotted')
    }
    if (s.state !== 'waiting') return
    if (Math.abs(s.n - w.n) < REACH && Math.hypot(s.e - w.e, s.n - w.n) < REACH) w.near = s
    else if (w.n > s.n + 12) {
      s.state = 'passed'
      out.push('passed')
    }
  })

  const cold = w.zone === 'storm' ? 1.2 : w.zone === 'gorge' ? 0.8 : 1
  const effort = w.sliding ? (w.zone === 'ice' || w.zone === 'thin' || slope < -0.08 ? 0.3 : 1.5) : 0
  w.strength -= (0.66 * cold + effort) * (w.gift === 'camp' ? 0.8 : 1) * dt

  const zone = zoneAt(w.n, w.routes)
  if (zone.id !== w.zone && zone.from > w.mark) {
    w.zone = zone.id
    w.mark = zone.from
    out.push('zone')
  }
  if (w.n >= TREK) return [...out, ...end(w, honour(alongWay(w.track.souls, w.routes)) > 0 ? 'kind' : 'cold')]
  if (w.strength <= 0) {
    w.strength = 0
    return [...out, ...end(w, 'snow')]
  }
  return out
}

/** Plates crack from the first step on and go on cracking when it has moved on. */
function thinIce(w: World, dt: number, out: Happening[]) {
  if (w.n < THIN.from - 6 || w.n > THIN.to + 25) return
  for (const [name, age] of w.plates) {
    const [q, r] = name.split(',').map(Number) as [number, number]
    const held = !isBroken(w.plates, w.seed, q, r)
    w.plates.set(name, age + dt)
    if (held && isBroken(w.plates, w.seed, q, r)) out.push('shatter')
  }
  if (!isPlated(w.e, w.n)) return
  const [q, r] = plateAt(w.e, w.n)
  if (isBroken(w.plates, w.seed, q, r)) {
    // Out of the water where the plates begin. They have frozen over again.
    Object.assign(w, { n: THIN.from - 4, e: lane(THIN.from - 4, w.routes), heading: 0, speed: 0, sliding: false, stun: 1.4, plates: new Map() })
    w.strength -= 7
    out.push('splash')
  } else if (!w.plates.has(nameOf(q, r))) {
    w.plates.set(nameOf(q, r), 0)
    out.push('crackle')
  }
}

/** The slope breaks away behind the penguin and comes after it. On its belly it is faster. */
function slide(w: World, dt: number, out: Happening[]) {
  if (!w.front) {
    if (!w.routes.includes('slope') || w.n < BREAK.wake || w.n > BREAK.wake + 20) return
    w.front = BREAK.from
    out.push('quake')
  }
  if (w.front >= BREAK.to) return
  // Never far behind, so that the way down stays a race.
  w.front += (5.4 + Math.max(0, w.n - w.front - 14) * 0.35) * dt
  if (w.front >= BREAK.to) {
    w.front = BREAK.to
    out.push('escaped')
  } else if (w.n < brokenTo(w.front, w.e, w.n)) {
    Object.assign(w, { n: BREAK.from - 2, e: lane(BREAK.from - 2, w.routes), heading: laneHeading(BREAK.from, w.routes), speed: 0, sliding: false, stun: 1.4, front: 0 })
    w.strength -= 12
    out.push('swept')
  }
}

/** How far from the middle there is ground to walk on. The land leads into the gorge and onto the ridge bit by bit. */
function room(w: World) {
  if (w.routes.includes('gorge') && w.n > 520 && w.n < 694) return FLOOR + (SIDE - FLOOR) * (1 - smooth(520, 600, w.n))
  if (w.routes.includes('ridge') && w.n > 112 && w.n < 196) return CREST - 0.4 + (SIDE - CREST + 0.4) * (1 - smooth(112, 190, w.n))
  return SIDE
}

/** The two other ways: an edge that gives way, and ice that falls. */
function narrow(w: World, dt: number, out: Happening[]) {
  if (w.routes.includes('ridge') && w.n > 196 && w.n < 392 && Math.abs(w.e - lane(w.n, w.routes)) > CREST) {
    const n = w.n - 5
    Object.assign(w, { n, e: lane(n, w.routes), heading: laneHeading(n, w.routes), speed: 0, sliding: false, stun: 1.3 })
    w.strength -= 16
    out.push('edge')
  }
  if (!w.routes.includes('gorge') || w.n < 590 || w.n > 716) return
  w.track.drops.forEach((d, i) => {
    const age = w.drops.get(i)
    if (age === undefined) {
      if (d.n - w.n < d.wake && d.n > w.n) {
        w.drops.set(i, 0)
        out.push('drop')
      }
      return
    }
    if (age >= DROPS.time) return
    w.drops.set(i, age + dt)
    if (age + dt < DROPS.time) return
    out.push('crash')
    if (Math.hypot(d.e - w.e, d.n - w.n) > DROPS.reach) return
    w.strength -= 8
    w.stun = 0.9
    out.push('struck')
  })
}
