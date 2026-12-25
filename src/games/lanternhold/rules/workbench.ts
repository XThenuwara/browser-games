/** Gear of one's own choice: recipes, and a better ore for a piece one wants to keep. */
import { levelOf, missing, pay } from './economy'
import { addToBag, BAG_LIMIT, ITEM_BASES, rollItem, salvageValue } from './items'
import type { Rng } from './rng'
import { gearTier, hasTier, MAX_GEAR_TIER } from './tiers'
import { fail, OK, type Cost, type Item, type Rarity, type Result, type SaveState } from './types'

/** Workbench level that knows how to make a piece. */
export const RECIPES: Record<string, number> = {
  sword: 1, knives: 1, maul: 2, glaive: 2, pick: 1, flail: 2, scythe: 3, cleaver: 3,
  shortbow: 1, fanbow: 2, snarebow: 2, wand: 1, axes: 2, longbow: 3, firepot: 3,
  leather: 1, mail: 1, cloak: 2, plate: 3, lampcoat: 3,
}
export const benchLevel = (s: SaveState) => levelOf(s, 'workbench')
/** What leaves the bench is as well tempered as a new piece of the Runeforge. */
export const makePower = (tier: number) => tier * 3 - 1
export const makeRarity = (bench: number): Rarity => (bench >= 3 ? 'runed' : 'fine')

/** What a recipe gives, without the runes: those are only known once it is made. */
export const sample = (base: string, tier: number, bench: number): Item => ({
  id: 'sample', base, slot: ITEM_BASES[base]!.slot, rarity: makeRarity(bench), power: makePower(tier), tier, perks: [],
})

/** Ember is always more than salvage would give back, so making and salvaging never pays. */
export function makeCost(base: string, tier: number, bench: number): Cost {
  const ember = Math.ceil((salvageValue(sample(base, tier, bench)) * 1.3) / 10) * 10
  return { [gearTier(tier).ore]: ITEM_BASES[base]!.slot === 'armour' ? 10 : 8, stone: Math.round((150 * 2.3 ** (tier - 1)) / 10) * 10, ember }
}
const needsBench = (bench: number, level: number): Result =>
  bench === 0 ? fail('Build a Workbench first.') : bench < level ? fail(`Needs Workbench level ${level}.`) : OK

export function canMake(s: SaveState, base: string, tier: number): Result {
  const bench = benchLevel(s)
  const known = needsBench(bench, Math.max(tier, RECIPES[base] ?? Infinity))
  if (!known.ok) return known
  if (s.hero.bag.length >= BAG_LIMIT) return fail('Your bag is full. Salvage something first.')
  return missing(s, makeCost(base, tier, bench))
}
export function make(s: SaveState, base: string, tier: number, rng: Rng): Item | string {
  const allowed = canMake(s, base, tier)
  if (!allowed.ok) return allowed.reason
  const bench = benchLevel(s)
  pay(s, makeCost(base, tier, bench))
  const item = rollItem(rng, makePower(tier), { slot: ITEM_BASES[base]!.slot, base, tier, rarity: makeRarity(bench) })
  addToBag(s, item, () => {})
  s.stats.crafted++
  return item
}

/** Pieces of one ore that become one of the next, so that what lies around late in the game still has a use. */
export const SMELT = 5
/** How many of an ore the ones below it would give now. */
export const smeltMax = (s: SaveState, tier: number) => Math.floor(s.ores[gearTier(tier - 1).ore] / SMELT)
function canSmelt(s: SaveState, tier: number, n = 1): Result {
  if (tier < 2 || tier > MAX_GEAR_TIER || !Number.isInteger(n) || n < 1) return fail('That ore cannot be made.')
  const known = needsBench(benchLevel(s), tier)
  return known.ok ? missing(s, { [gearTier(tier - 1).ore]: SMELT * n }) : known
}
/** How many of an ore are short for a price and could be melted from the one below without touching what the price needs of that. */
export function smeltFor(s: SaveState, cost: Cost, tier: number): number {
  const short = (cost[gearTier(tier).ore] ?? 0) - s.ores[gearTier(tier).ore]
  if (short <= 0 || !canSmelt(s, tier, short).ok) return 0
  const below = gearTier(tier - 1).ore
  return s.ores[below] - short * SMELT >= (cost[below] ?? 0) ? short : 0
}
export function smelt(s: SaveState, tier: number, n = 1): Result {
  const allowed = canSmelt(s, tier, n)
  if (!allowed.ok) return allowed
  pay(s, { [gearTier(tier - 1).ore]: SMELT * n })
  s.ores[gearTier(tier).ore] += n
  return OK
}

/** Cost of the next ore for a piece. */
export const raiseCost = (item: Item): Cost => ({
  [gearTier(item.tier + 1).ore]: 6, [gearTier(item.tier).ore]: 4, ember: Math.round((150 * 2.3 ** (item.tier - 1)) / 10) * 10,
})
export function canRaise(s: SaveState, item: Item): Result {
  if (!hasTier(item.slot)) return fail('Relics are not made of ore.')
  if (item.tier >= MAX_GEAR_TIER) return fail('There is no better ore.')
  const known = needsBench(benchLevel(s), item.tier + 1)
  return known.ok ? missing(s, raiseCost(item)) : known
}
export const raised = (item: Item): Item => ({ ...item, tier: item.tier + 1 })
/** Runes, rarity and power stay. */
export function raise(s: SaveState, id: string): Result {
  const item = s.hero.bag.find((i) => i.id === id)
  if (!item) return fail('That item is gone.')
  const allowed = canRaise(s, item)
  if (!allowed.ok) return allowed
  pay(s, raiseCost(item))
  item.tier++
  s.stats.raised++
  return OK
}
