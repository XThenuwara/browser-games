import { beforeEach, expect, test } from 'vitest'
import { help } from '../rules/world'
import { noteWalk, readWalk, resumeWalk, writeWalk, type Walk } from '../rules/walk'
import { choosePath, forkAt, newWorld, startTrek, step } from '../rules/world'
import { careful, DT, run, WAYS } from './bots'

const KEY = 'wrong-way-penguin.walk'
beforeEach(() => localStorage.clear())

/** All the walks that are kept on one way to the mountains. */
function stretches(seed: number, way: (typeof WAYS)[number]) {
  const w = newWorld(seed)
  startTrek(w, 'sea')
  const kept = [noteWalk(w)]
  let input = careful(w, help)
  for (let i = 0; i < 36000 && w.phase === 'trek'; i++) {
    const fork = forkAt(w)
    if (fork) choosePath(w, way.includes(fork.left) ? 'left' : 'right')
    if (i % 6 === 0) input = careful(w, help)
    if (step(w, input, DT).includes('zone')) kept.push(noteWalk(w))
  }
  return { w, kept }
}

test.each(WAYS.map((way) => [way.join(' and '), way] as const))('by the %s, a walk goes on from every stretch as it was, to the same end', (_, way) => {
  const { w, kept } = stretches(5, way)
  expect(w.ending).toBe('kind')
  expect(kept.length).toBeGreaterThan(5)
  for (const walk of kept) {
    expect(writeWalk(walk)).toBe(true)
    expect(readWalk()).toEqual(walk)
    const again = resumeWalk(readWalk()!)
    expect(noteWalk(again)).toEqual(walk)
    expect(again).toMatchObject({ phase: 'trek', n: walk.mark, strength: walk.strength })
    run(again, (x) => careful(x, help), 600, way)
    expect(again.ending).toBe('kind')
  }
})

test('what no walk could have left behind is ignored', () => {
  const good = stretches(5, WAYS[0]!).kept.find((k) => k.routes.length === 2)!
  const bad: unknown[] = [
    'rubbish', null, 7, {}, { ...good, v: 2 }, { ...good, seed: 'x' }, { ...good, mark: 601 }, { ...good, mark: -5 }, { ...good, routes: ['lake'] },
    { ...good, routes: ['slope', 'lake'] }, { ...good, strength: 0 }, { ...good, strength: 1e9 }, { ...good, strength: null }, { ...good, eaten: 'all' },
  ]
  for (const b of bad) {
    localStorage.setItem(KEY, JSON.stringify(b))
    expect(readWalk()).toBeNull()
  }
  localStorage.setItem(KEY, '{broken')
  expect(readWalk()).toBeNull()
  localStorage.setItem(KEY, JSON.stringify({ ...good, souls: { chick: 'eaten', rope: 'helped' }, eaten: [0, 'x', 99999], gift: 'moon' } as unknown as Walk))
  const w = resumeWalk(readWalk()!)
  expect(w.track.souls.slice(0, 2).map((s) => s.state)).toEqual(['waiting', 'helped'])
  expect(w.gift).toBeNull()
})
