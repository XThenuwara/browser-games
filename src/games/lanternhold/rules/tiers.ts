import type { OreKind, Ores, Slot } from './types'

export interface GearTier {
  ore: OreKind
  name: string
  /** Of the ore in the menus and of the metal on the hero. */
  color: string
  /** Multiplies damage of weapons and health of armour. */
  bonus: number
  /** Added to the share of damage that armour takes away. */
  guard: number
  /** Dungeon runs and raids where the ore lies. */
  source: string
}

/** The ladder of materials. Rarity says how many runes a piece has, power how well it is tempered, the tier what it is made of. */
export const GEAR_TIERS: GearTier[] = [
  { ore: 'bogiron', name: 'Bogiron', color: '#b39c7c', bonus: 1, guard: 0, source: 'Mosswood at Dusk and holds of hall level 1' },
  { ore: 'kilnbronze', name: 'Kilnbronze', color: '#e08a3c', bonus: 1.12, guard: 0.02, source: 'Ember Canyon at Dusk, Mosswood at Midnight and holds of hall level 2' },
  { ore: 'rimesteel', name: 'Rimesteel', color: '#9adcf2', bonus: 1.26, guard: 0.04, source: 'Rimefell at Dusk, Ember Canyon at Midnight, Mosswood at Eclipse and holds of hall level 3' },
  { ore: 'duskglass', name: 'Duskglass', color: '#a58af2', bonus: 1.42, guard: 0.06, source: 'Umbral Mire at Dusk, Rimefell at Midnight, Ember Canyon at Eclipse and holds of hall level 4' },
  { ore: 'lanternsteel', name: 'Lanternsteel', color: '#ffe08a', bonus: 1.6, guard: 0.08, source: 'Umbral Mire at Midnight and Eclipse, Rimefell at Eclipse and holds of hall level 5' },
]
export const MAX_GEAR_TIER = GEAR_TIERS.length
export const ORES = GEAR_TIERS.map((t) => t.ore)
export const isOre = (key: string): key is OreKind => (ORES as string[]).includes(key)
export const gearTier = (tier: number): GearTier => GEAR_TIERS[tier - 1]!
/** Relics are not made of ore. */
export const hasTier = (slot: Slot) => slot !== 'relic'

const clampTier = (n: number, max = MAX_GEAR_TIER) => Math.min(max, Math.max(1, n))
/** Ore that foes of a level leave behind. Dungeons step by two levels, holds of hall level n have foes of level 2n - 1. */
export const tierAtLevel = (level: number) => clampTier(Math.floor((level + 1) / 2))
/** Best tier of finished gear that is ever found. Lanternsteel has to be made. */
export const MAX_FOUND_TIER = 4
/** What a piece from before the tiers was made of. */
export const tierOfOldItem = (power: number) => clampTier(Math.floor((power + 2) / 3), MAX_FOUND_TIER)

export function addOres(into: Ores, more: Ores) {
  for (const [ore, n] of Object.entries(more) as [OreKind, number][]) into[ore] = (into[ore] ?? 0) + n
}
