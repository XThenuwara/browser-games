import { expect, test } from 'vitest'
import { alongWay } from '../rules/souls'
import { help } from '../rules/world'
import { careful, WAYS, wrongWalks } from './bots'

test.each(WAYS.map((way) => [way.join(' and '), way] as const))('by the %s, whoever stops for everybody still gets there, and is not alone', (_, way) => {
  expect(wrongWalks('kind', (w) => careful(w, help), way, (w) => alongWay(w.track.souls, way).every((s) => s.state === 'helped'))).toEqual([])
})
