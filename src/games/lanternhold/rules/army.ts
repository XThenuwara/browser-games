import { capacity, housingMax, housingUsed, levelOf, missing, pay } from './economy'
import { addToBag, BAG_LIMIT, forgePowerCap, MAX_POWER, RARITY_ORDER, rollItem } from './items'
import type { Rng } from './rng'
import { fail, OK, type Cost, type Item, type Rarity, type Result, type SaveState, type Slot, type TroopKind } from './types'
import { TROOPS } from './units'

export const trainingCost = (s: SaveState, kind: TroopKind): Cost => ({
  ember: Math.round((TROOPS[kind].cost * 1.45 ** (s.troopLevels[kind] - 1)) / 5) * 5,
})

export function canTrain(s: SaveState, kind: TroopKind): Result {
  const barracks = levelOf(s, 'barracks')
  if (barracks === 0) return fail('Build a Barracks first.')
  if (barracks < TROOPS[kind].unlock) return fail(`Needs Barracks level ${TROOPS[kind].unlock}.`)
  if (housingMax(s) === 0) return fail('Build a Muster Camp first.')
  if (housingUsed(s) + TROOPS[kind].housing > housingMax(s)) return fail('Not enough room in the camps.')
  return missing(s, trainingCost(s, kind))
}

export function train(s: SaveState, kind: TroopKind): Result {
  const allowed = canTrain(s, kind)
  if (!allowed.ok) return allowed
  const cost = trainingCost(s, kind)
  pay(s, cost)
  s.training.push({ kind, remaining: TROOPS[kind].time, paid: cost.ember ?? 0 })
  return OK
}

const lastQueued = (s: SaveState, kind: TroopKind) => s.training.findLastIndex((j) => j.kind === kind)
/** Ember that comes back for the last queued troop of a kind. */
export const trainingRefund = (s: SaveState, kind: TroopKind) => s.training[lastQueued(s, kind)]?.paid ?? 0
export function canCancelTraining(s: SaveState, kind: TroopKind): Result {
  if (lastQueued(s, kind) < 0) return fail('Nothing to cancel.')
  return s.resources.ember + trainingRefund(s, kind) > capacity(s, 'ember') ? fail('Your ember storage has no room for the refund. Spend some first.') : OK
}
/** Removes the last queued troop of this kind and gives its price back. */
export function cancelTraining(s: SaveState, kind: TroopKind): Result {
  const allowed = canCancelTraining(s, kind)
  if (!allowed.ok) return allowed
  const paid = trainingRefund(s, kind)
  s.training.splice(lastQueued(s, kind), 1)
  s.resources.ember += paid
  return OK
}

export function dismiss(s: SaveState, kind: TroopKind): Result {
  if (s.army[kind] <= 0) return fail('None to dismiss.')
  s.army[kind]--
  return OK
}

export const drillCost = (s: SaveState, kind: TroopKind): Cost => ({
  ember: Math.round((220 + TROOPS[kind].cost * 5) * 2.7 ** (s.troopLevels[kind] - 1)),
})
export function canDrill(s: SaveState, kind: TroopKind): Result {
  const barracks = levelOf(s, 'barracks')
  if (barracks < TROOPS[kind].unlock) return fail(`Needs Barracks level ${TROOPS[kind].unlock}.`)
  if (s.troopLevels[kind] >= 5) return fail('Fully drilled.')
  if (s.troopLevels[kind] >= barracks) return fail(`Needs Barracks level ${s.troopLevels[kind] + 1}.`)
  return missing(s, drillCost(s, kind))
}
export function drill(s: SaveState, kind: TroopKind): Result {
  const allowed = canDrill(s, kind)
  if (!allowed.ok) return allowed
  pay(s, drillCost(s, kind))
  s.troopLevels[kind]++
  return OK
}

export const bestCraft = (forge: number): Rarity => (forge >= 4 ? 'mythic' : forge >= 2 ? 'runed' : 'fine')
export const craftPower = (forge: number) => Math.max(1, forge * 3 - 1)
export const craftCost = (forge: number): Cost => ({
  stone: Math.round(120 * 2.3 ** (forge - 1)),
  ember: Math.round(180 * 2.3 ** (forge - 1)),
})

export function canCraft(s: SaveState): Result {
  const forge = levelOf(s, 'forge')
  if (forge === 0) return fail('Build a Runeforge first.')
  if (s.hero.bag.length >= BAG_LIMIT) return fail('Your bag is full. Salvage something first.')
  return missing(s, craftCost(forge))
}
export function craft(s: SaveState, slot: Slot, rng: Rng): Item | string {
  const allowed = canCraft(s)
  if (!allowed.ok) return allowed.reason
  const forge = levelOf(s, 'forge')
  pay(s, craftCost(forge))
  const item = rollItem(rng, craftPower(forge), { slot, luck: 0.5 + forge * 0.3, best: bestCraft(forge) })
  addToBag(s, item, () => {})
  return item
}

export const temperCost = (item: Item): Cost => ({
  ember: Math.round(60 * item.power ** 1.55 * (1 + RARITY_ORDER.indexOf(item.rarity) * 0.25)),
})
export function canTemper(s: SaveState, item: Item): Result {
  const forge = levelOf(s, 'forge')
  if (forge === 0) return fail('Build a Runeforge first.')
  if (item.power >= MAX_POWER) return fail('This item cannot get any stronger.')
  if (item.power >= forgePowerCap(forge)) return fail(`Needs Runeforge level ${forge + 1}.`)
  return missing(s, temperCost(item))
}
export function temper(s: SaveState, id: string): Result {
  const item = s.hero.bag.find((i) => i.id === id)
  if (!item) return fail('That item is gone.')
  const allowed = canTemper(s, item)
  if (!allowed.ok) return allowed
  pay(s, temperCost(item))
  item.power++
  return OK
}
