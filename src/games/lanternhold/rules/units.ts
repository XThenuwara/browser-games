import type { BossKind, DungeonId, MobKind, TroopKind, UnitKind } from './types'

export type Preference = 'any' | 'defence' | 'wall' | 'resource'
export type AttackStyle = 'melee' | 'ranged' | 'burst' | 'heal'

export interface UnitDef {
  name: string
  hp: number
  damage: number
  interval: number
  range: number
  speed: number
  radius: number
  attack: AttackStyle
  flying?: boolean
  splash?: number
  /** Which buildings a raider walks to first. */
  prefers: Preference
  /** Damage multiplier against walls / the preferred category. */
  wallBonus?: number
  preferBonus?: number
}

export interface TroopDef extends UnitDef {
  blurb: string
  housing: number
  cost: number
  time: number
  /** Barracks level that unlocks it. */
  unlock: number
}

export const TROOPS: Record<TroopKind, TroopDef> = {
  footman: {
    name: 'Footman',
    blurb: 'Steady line fighter. Attacks whatever is closest and will turn on defenders.',
    housing: 1, cost: 25, time: 5, unlock: 1,
    hp: 85, damage: 13, interval: 0.9, range: 0.7, speed: 2.9, radius: 0.32, attack: 'melee', prefers: 'any',
  },
  slinger: {
    name: 'Slinger',
    blurb: 'Fragile, but hits over walls from a distance. Keep someone tougher in front.',
    housing: 1, cost: 40, time: 6, unlock: 1,
    hp: 42, damage: 12, interval: 0.9, range: 4.5, speed: 3, radius: 0.3, attack: 'ranged', prefers: 'any',
  },
  sapper: {
    name: 'Sapper',
    blurb: 'Runs at the nearest wall and blows it open. Lost in the blast.',
    housing: 2, cost: 80, time: 10, unlock: 2,
    hp: 60, damage: 45, interval: 1, range: 0.8, speed: 3.8, radius: 0.3, attack: 'burst', splash: 1.8, prefers: 'wall', wallBonus: 22,
  },
  bulwark: {
    name: 'Bulwark',
    blurb: 'Slow and very tough. Ignores everything except defences and soaks up their fire.',
    housing: 5, cost: 220, time: 25, unlock: 3,
    hp: 640, damage: 26, interval: 1.6, range: 0.8, speed: 1.9, radius: 0.5, attack: 'melee', prefers: 'defence', preferBonus: 1.3,
  },
  magpie: {
    name: 'Magpie',
    blurb: 'Very quick thief. Goes straight for vaults and collectors, doing double damage there.',
    housing: 1, cost: 55, time: 7, unlock: 3,
    hp: 50, damage: 12, interval: 0.7, range: 0.7, speed: 4.6, radius: 0.28, attack: 'melee', prefers: 'resource', preferBonus: 2,
  },
  emberwing: {
    name: 'Emberwing',
    blurb: 'Flies over walls and drops fire in a small area. Only arrow towers and frost can reach it.',
    housing: 4, cost: 260, time: 25, unlock: 4,
    hp: 190, damage: 42, interval: 1.5, range: 1.4, speed: 2.7, radius: 0.45, attack: 'ranged', flying: true, splash: 1.3, prefers: 'any',
  },
}

export const TROOP_KINDS = Object.keys(TROOPS) as TroopKind[]

export const MOBS: Record<MobKind, UnitDef> = {
  husk: { name: 'Husk', hp: 48, damage: 9, interval: 1.2, range: 0.6, speed: 2.7, radius: 0.34, attack: 'melee', prefers: 'any' },
  quill: { name: 'Quillkin', hp: 34, damage: 8, interval: 1.9, range: 7, speed: 2.4, radius: 0.32, attack: 'ranged', prefers: 'any' },
  fusebug: { name: 'Fusebug', hp: 24, damage: 26, interval: 1, range: 0.9, speed: 3.9, radius: 0.3, attack: 'burst', splash: 1.9, prefers: 'wall', wallBonus: 14 },
  stoneback: { name: 'Stoneback', hp: 130, damage: 18, interval: 2.1, range: 0.9, speed: 1.7, radius: 0.55, attack: 'melee', prefers: 'defence' },
  hexlight: { name: 'Hexlight', hp: 44, damage: 14, interval: 2.4, range: 5.5, speed: 2.2, radius: 0.32, attack: 'heal', prefers: 'any' },
}

export type BossMove = 'slam' | 'charge' | 'volley' | 'rain' | 'summon'

export interface BossDef extends UnitDef {
  title: string
  moves: BossMove[]
}

export const BOSSES: Record<BossKind, BossDef> = {
  mossback: {
    name: 'Old Mossback', title: 'Sleeper under the Roots', moves: ['slam', 'summon', 'slam', 'charge'],
    hp: 640, damage: 20, interval: 1.6, range: 1, speed: 2.1, radius: 0.95, attack: 'melee', prefers: 'any',
  },
  kilnmother: {
    name: 'The Kilnmother', title: 'Keeper of the Deep Fires', moves: ['rain', 'volley', 'slam', 'rain', 'summon'],
    hp: 700, damage: 19, interval: 1.7, range: 1, speed: 1.9, radius: 0.95, attack: 'melee', prefers: 'any',
  },
  rimecaller: {
    name: 'Rimecaller', title: 'Voice of the Long Winter', moves: ['volley', 'charge', 'rain', 'volley', 'summon'],
    hp: 740, damage: 19, interval: 1.5, range: 1, speed: 2.5, radius: 0.8, attack: 'melee', prefers: 'any',
  },
  hollowwarden: {
    name: 'The Hollow Warden', title: 'Last Lord of the Umbral Mire', moves: ['charge', 'slam', 'rain', 'volley', 'summon', 'slam'],
    hp: 860, damage: 21, interval: 1.4, range: 1.1, speed: 2.5, radius: 0.95, attack: 'melee', prefers: 'any',
  },
}

export const HERO_BODY: UnitDef = {
  name: 'Warden', hp: 110, damage: 0, interval: 0.45, range: 1.6, speed: 5, radius: 0.34, attack: 'melee', prefers: 'any',
}

export function unitDef(kind: UnitKind): UnitDef {
  if (kind === 'hero') return HERO_BODY
  if (kind in TROOPS) return TROOPS[kind as TroopKind]
  if (kind in MOBS) return MOBS[kind as MobKind]
  return BOSSES[kind as BossKind]
}
export const isBoss = (kind: UnitKind): kind is BossKind => kind in BOSSES

export const mobHpScale = (level: number) => 1.2 ** (level - 1)
export const mobDamageScale = (level: number) => 1.135 ** (level - 1)
export const troopScale = (level: number) => 1.32 ** (Math.max(1, level) - 1)

export interface DungeonDef {
  id: DungeonId
  name: string
  /** What kind of country it is. */
  biome: string
  blurb: string
  boss: BossKind
  hall: number
  rooms: number
  mobs: MobKind[]
  /** What the pools of its rooms are filled with. */
  pools: 'water' | 'lava'
}

export const DUNGEONS: DungeonDef[] = [
  { id: 'mosscrypt', name: 'Mosswood', biome: 'Old forest', blurb: 'Hedges, fallen trunks and drowned graves under tall trees. The water slows whoever wades in it.', boss: 'mossback', hall: 1, rooms: 5, mobs: ['husk', 'husk', 'quill'], pools: 'water' },
  { id: 'embermine', name: 'Ember Canyon', biome: 'Burning desert', blurb: 'Red cliffs, dry thorns and old diggings beside open magma. Watch your feet.', boss: 'kilnmother', hall: 2, rooms: 6, mobs: ['husk', 'quill', 'fusebug', 'fusebug'], pools: 'lava' },
  { id: 'rimevault', name: 'Rimefell', biome: 'Snowfields', blurb: 'Snowed-in pines and blue ice, guarded by slow, heavy things.', boss: 'rimecaller', hall: 3, rooms: 6, mobs: ['husk', 'quill', 'stoneback', 'hexlight'], pools: 'water' },
  { id: 'umbralkeep', name: 'Umbral Mire', biome: 'Twilight swamp', blurb: 'Giant glowing caps and dead trees where the sun never comes. Everything you met before lives here.', boss: 'hollowwarden', hall: 4, rooms: 7, mobs: ['husk', 'quill', 'fusebug', 'stoneback', 'hexlight'], pools: 'lava' },
]
export const TIERS = ['Dusk', 'Midnight', 'Eclipse'] as const
export const MAX_TIER = TIERS.length
export const dungeonLevel = (index: number, tier: number) => 1 + index * 2 + (tier - 1) * 2
