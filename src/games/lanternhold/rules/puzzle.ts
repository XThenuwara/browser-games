/** Riddles that hold the way out of a maze shut. All rules, no drawing. */
import type { Rng } from './rng'

export type Hue = 'amber' | 'blue' | 'green' | 'rose'
export const HUES: Hue[] = ['amber', 'blue', 'green', 'rose']

export interface Stone { x: number; y: number; hue: Hue; lit: boolean; /** When it was struck last, in the time of the fight. */ at: number }
export interface Puzzle {
  room: number
  /** `order`: light them one after the other as the clues say. `chain`: each one also changes its neighbours in the row. */
  kind: 'order' | 'chain'
  stones: Stone[]
  /** For `order`: indexes of the stones in the right order. */
  order: number[]
  clues: string[]
  /** Tiles that open once it is solved. */
  seal: number[]
  solved: boolean
  /** Wrong lanterns, or for `chain` all blows so far. After enough of them help is offered. */
  tries: number
}

interface Clue { text: string; holds: (order: Hue[]) => boolean }
const big = (h: Hue) => h[0]!.toUpperCase() + h.slice(1)
const before = (a: Hue, b: Hue): Clue => ({ text: `${big(a)} burns before ${b}.`, holds: (o) => o.indexOf(a) < o.indexOf(b) })
const after = (a: Hue, b: Hue): Clue => ({ text: `${big(b)} comes right after ${a}.`, holds: (o) => o.indexOf(b) === o.indexOf(a) + 1 })
const last = (a: Hue): Clue => ({ text: `${big(a)} is the last.`, holds: (o) => o.at(-1) === a })
const first = (a: Hue): Clue => ({ text: `${big(a)} is the first.`, holds: (o) => o[0] === a })
const notFirst = (a: Hue): Clue => ({ text: `${big(a)} is not the first.`, holds: (o) => o[0] !== a })
const inside = (a: Hue): Clue => ({ text: `${big(a)} is neither first nor last.`, holds: (o) => o[0] !== a && o.at(-1) !== a })
const edge = (a: Hue): Clue => ({ text: `${big(a)} is either first or last.`, holds: (o) => o[0] === a || o.at(-1) === a })

export const RIDDLES = 3
/** Clues that leave only this one order. */
export function riddle(order: Hue[], variant: number): Clue[] {
  const [a, b, c, d] = order as [Hue, Hue, Hue, Hue?]
  if (d) return [[after(b, c), last(d), before(a, b)], [before(b, c), edge(d), first(a)], [after(c, d), notFirst(c), after(a, b)]][variant]!
  return [[last(c), before(a, b)], [before(a, c), inside(b)], [notFirst(c), after(a, b)]][variant]!
}

export function makePuzzle(kind: Puzzle['kind'], room: number, spots: { x: number; y: number }[], seal: number[], rng: Rng): Puzzle {
  const stones = spots.map((s, i): Stone => ({ ...s, hue: HUES[i]!, lit: false, at: -9 }))
  const p: Puzzle = { room, kind, stones, order: [], clues: [], seal, solved: false, tries: 0 }
  if (kind === 'order') {
    p.order = rng.shuffle(stones.map((_, i) => i))
    p.clues = riddle(p.order.map((i) => stones[i]!.hue), rng.int(0, RIDDLES - 1)).map((c) => c.text)
  } else {
    // Any start can be solved; only the finished one would be no riddle.
    const start = rng.int(0, 2 ** stones.length - 2)
    stones.forEach((s, i) => (s.lit = !!(start & (1 << i))))
    p.clues = ['Each lantern also changes the ones beside it in this row.', 'Light them all.']
  }
  return p
}

/** Strikes one stone. `null` when nothing changes, because it already burns in its place. */
export function strikeStone(p: Puzzle, i: number): 'lit' | 'wrong' | 'solved' | null {
  if (p.solved) return null
  if (p.kind === 'order') {
    if (p.stones[i]!.lit) return null
    if (p.order[p.stones.filter((s) => s.lit).length] !== i) {
      for (const s of p.stones) s.lit = false
      p.tries++
      return 'wrong'
    }
    p.stones[i]!.lit = true
  } else {
    p.tries++
    for (const k of [i - 1, i, i + 1]) if (p.stones[k]) p.stones[k].lit = !p.stones[k].lit
  }
  if (!p.stones.every((s) => s.lit)) return 'lit'
  p.solved = true
  return 'solved'
}

/** Tries before the game points at the next lantern: a riddle must never end a run. */
export const PATIENCE = { order: 3, chain: 8 }
/** The lantern to point at for somebody who is stuck. */
export const helpWith = (p: Puzzle): Stone | null => (!p.solved && p.tries >= PATIENCE[p.kind] ? p.stones[nextStone(p)]! : null)

/** The stone to strike next, also for the bots that prove every maze can be left. */
export function nextStone(p: Puzzle): number {
  if (p.kind === 'order') return p.order[p.stones.filter((s) => s.lit).length]!
  const n = p.stones.length
  let best: number[] = []
  for (let plan = 1; plan < 2 ** n; plan++) {
    const lit = p.stones.map((s) => s.lit)
    const hits = lit.flatMap((_, i) => (plan & (1 << i) ? [i] : []))
    for (const i of hits) for (const k of [i - 1, i, i + 1]) if (k in lit) lit[k] = !lit[k]
    if (lit.every(Boolean) && (!best.length || hits.length < best.length)) best = hits
  }
  return best[0]!
}
