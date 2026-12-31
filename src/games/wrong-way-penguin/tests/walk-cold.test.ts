import { expect, test } from 'vitest'
import { take } from '../rules/world'
import { careful, idle, WAYS, wrongWalks } from './bots'

const ways = WAYS.map((way) => [way.join(' and '), way] as const)
test.each(ways)('by the %s, whoever walks past everybody gets there alone', (_, way) => {
  expect(wrongWalks('cold', (w) => careful(w), way)).toEqual([])
})
test.each([ways[0]!, ways[3]!])('by the %s, whoever takes from the weak gets there alone', (_, way) => {
  expect(wrongWalks('cold', (w) => careful(w, take), way)).toEqual([])
})
test.each([ways[0]!, ways[3]!])('by the %s, nobody gets there without steering', (_, way) => {
  expect(wrongWalks('snow', idle, way)).toEqual([])
})
