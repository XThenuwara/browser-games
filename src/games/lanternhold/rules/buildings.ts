import type { BuildingKind, Cost, ResourceKind } from './types'

export const GRID = 26

export interface WeaponDef {
  damage: number
  interval: number
  range: number
  minRange?: number
  splash?: number
  air: boolean
  /** How the defence chooses between units in range. */
  prefers: 'nearest' | 'strongest' | 'cluster' | 'all'
}

export interface BuildingDef {
  name: string
  blurb: string
  size: number
  hp: number
  /** Cost of level 1; each level multiplies it by `growth`. */
  cost: Cost
  growth: number
  /** Seconds for level 1..5. */
  time: number[]
  /** How many are allowed at hall level 1..5. */
  limit: number[]
  maxLevel: number
  category: 'core' | 'resource' | 'army' | 'defence' | 'wall'
  weapon?: WeaponDef
}

export const BUILDINGS: Record<BuildingKind, BuildingDef> = {
  hall: {
    name: 'Lantern Hall',
    blurb: 'The heart of the hold. Its level limits every other building and opens further wilds.',
    size: 4,
    hp: 1500,
    cost: {},
    growth: 1,
    time: [0, 120, 600, 1800, 5400],
    limit: [1, 1, 1, 1, 1],
    maxLevel: 5,
    category: 'core',
  },
  quarry: {
    name: 'Quarry',
    blurb: 'Cuts stone over time, also while you are away. Collect it before it is full.',
    size: 3,
    hp: 450,
    cost: { ember: 150 },
    growth: 2.6,
    time: [10, 60, 240, 900, 2700],
    limit: [1, 2, 3, 3, 4],
    maxLevel: 5,
    category: 'resource',
  },
  emberwell: {
    name: 'Emberwell',
    blurb: 'Draws ember from below over time. Ember pays for troops and gear.',
    size: 3,
    hp: 450,
    cost: { stone: 150 },
    growth: 2.6,
    time: [10, 60, 240, 900, 2700],
    limit: [1, 2, 3, 3, 4],
    maxLevel: 5,
    category: 'resource',
  },
  stonevault: {
    name: 'Stone Vault',
    blurb: 'Raises the stone you can hold. Raiders love it, so put it behind walls.',
    size: 3,
    hp: 700,
    cost: { ember: 300 },
    growth: 2.6,
    time: [15, 90, 420, 1500, 3600],
    limit: [1, 1, 2, 2, 3],
    maxLevel: 5,
    category: 'resource',
  },
  embervault: {
    name: 'Ember Vault',
    blurb: 'Raises the ember you can hold. Raiders love it, so put it behind walls.',
    size: 3,
    hp: 700,
    cost: { stone: 300 },
    growth: 2.6,
    time: [15, 90, 420, 1500, 3600],
    limit: [1, 1, 2, 2, 3],
    maxLevel: 5,
    category: 'resource',
  },
  hut: {
    name: "Builder's Hut",
    blurb: 'Houses one builder. Every builder can work on one building at a time.',
    size: 2,
    hp: 250,
    cost: { stone: 400 },
    growth: 1,
    time: [10],
    limit: [2, 2, 3, 3, 4],
    maxLevel: 1,
    category: 'core',
  },
  camp: {
    name: 'Muster Camp',
    blurb: 'Gives troops a place to sleep. Troops at home also help to defend the hold.',
    size: 4,
    hp: 400,
    cost: { stone: 200 },
    growth: 3,
    time: [15, 90, 420, 1500, 3600],
    limit: [1, 1, 2, 2, 3],
    maxLevel: 5,
    category: 'army',
  },
  barracks: {
    name: 'Barracks',
    blurb: 'Trains troops. Each level unlocks new kinds and raises how far troops can be drilled.',
    size: 3,
    hp: 500,
    cost: { stone: 200 },
    growth: 3,
    time: [15, 90, 420, 1500, 3600],
    limit: [1, 1, 1, 1, 1],
    maxLevel: 5,
    category: 'army',
  },
  forge: {
    name: 'Runeforge',
    blurb: 'Makes random runed gear and raises its power. Higher levels allow better rarities.',
    size: 3,
    hp: 500,
    cost: { stone: 250 },
    growth: 3,
    time: [15, 90, 420, 1500, 3600],
    limit: [1, 1, 1, 1, 1],
    maxLevel: 5,
    category: 'army',
  },
  workbench: {
    name: 'Workbench',
    blurb: 'Turns ore into weapons and armour of your choice. Each level masters the next ore.',
    size: 2,
    hp: 420,
    cost: { stone: 180 },
    growth: 3,
    time: [10, 60, 300, 1200, 3000],
    limit: [1, 1, 1, 1, 1],
    maxLevel: 5,
    category: 'army',
  },
  arrow: {
    name: 'Arrow Tower',
    blurb: 'Quick shots at the nearest raider, on the ground or in the air.',
    size: 2,
    hp: 480,
    cost: { stone: 250 },
    growth: 3,
    time: [10, 60, 300, 1200, 3000],
    limit: [1, 2, 3, 4, 5],
    maxLevel: 5,
    category: 'defence',
    weapon: { damage: 14, interval: 0.7, range: 8, air: true, prefers: 'nearest' },
  },
  cannon: {
    name: 'Ram Cannon',
    blurb: 'Heavy shots at the toughest raider in range. Cannot hit flyers.',
    size: 2,
    hp: 620,
    cost: { stone: 300 },
    growth: 3,
    time: [10, 60, 300, 1200, 3000],
    limit: [1, 2, 3, 3, 4],
    maxLevel: 5,
    category: 'defence',
    weapon: { damage: 48, interval: 1.7, range: 7, air: false, prefers: 'strongest' },
  },
  bombard: {
    name: 'Bombard',
    blurb: 'Lobs shells into the thickest crowd. Blind up close and cannot hit flyers.',
    size: 3,
    hp: 520,
    cost: { stone: 700 },
    growth: 3,
    time: [30, 120, 480, 1500, 3600],
    limit: [0, 1, 1, 2, 3],
    maxLevel: 5,
    category: 'defence',
    weapon: { damage: 40, interval: 3.4, range: 11, minRange: 3, splash: 1.9, air: false, prefers: 'cluster' },
  },
  frost: {
    name: 'Frost Spire',
    blurb: 'Pulses cold that slows every raider around it, flyers too. Little damage by itself.',
    size: 2,
    hp: 560,
    cost: { ember: 1000 },
    growth: 2.6,
    time: [30, 120, 480, 1500, 3600],
    limit: [0, 0, 1, 2, 2],
    maxLevel: 5,
    category: 'defence',
    weapon: { damage: 9, interval: 1.6, range: 6, air: true, prefers: 'all' },
  },
  wall: {
    name: 'Wall',
    blurb: 'Holds ground raiders up while your towers work. Your own people can pass.',
    size: 1,
    hp: 320,
    cost: { stone: 15 },
    growth: 3,
    time: [0, 0, 0, 0, 0],
    limit: [28, 50, 75, 100, 130],
    maxLevel: 5,
    category: 'wall',
  },
}

export const BUILDING_KINDS = Object.keys(BUILDINGS) as BuildingKind[]

const HALL_COSTS: Cost[] = [
  {},
  { stone: 2400, sigils: 1 },
  { stone: 6000, sigils: 4 },
  { stone: 19000, sigils: 8 },
  { stone: 40000, sigils: 14 },
]

const round = (n: number) => (n < 100 ? Math.round(n / 5) * 5 : Math.round(n / 10) * 10)

/** Cost to reach `level` (1 = build it). */
export function buildingCost(kind: BuildingKind, level: number): Cost {
  if (kind === 'hall') return HALL_COSTS[level - 1] ?? {}
  const def = BUILDINGS[kind]
  const out: Cost = {}
  for (const [key, value] of Object.entries(def.cost)) out[key as keyof Cost] = round(value * def.growth ** (level - 1))
  return out
}

export const buildingTime = (kind: BuildingKind, level: number) => BUILDINGS[kind].time[level - 1] ?? 0
export const buildingHp = (kind: BuildingKind, level: number) =>
  Math.round(BUILDINGS[kind].hp * 1.34 ** (Math.max(1, level) - 1))
export const weaponDamage = (kind: BuildingKind, level: number) =>
  (BUILDINGS[kind].weapon?.damage ?? 0) * 1.24 ** (Math.max(1, level) - 1)

const HALL_CAP = [2000, 3000, 5000, 8000, 12000]
const VAULT_CAP = [2000, 4000, 9000, 18000, 36000]
const RATE = [900, 1600, 2800, 4800, 8000]
const HOLD = [900, 2000, 4500, 9500, 20000]

export const hallCap = (level: number) => HALL_CAP[level - 1] ?? 0
export const vaultCap = (level: number) => VAULT_CAP[level - 1] ?? 0
/** Resource per hour. */
export const collectorRate = (level: number) => RATE[level - 1] ?? 0
export const collectorHold = (level: number) => HOLD[level - 1] ?? 0
export const campHousing = (level: number) => (level > 0 ? 12 + 5 * (level - 1) : 0)

export const collectorOf = (kind: BuildingKind): ResourceKind | null =>
  kind === 'quarry' ? 'stone' : kind === 'emberwell' ? 'ember' : null
export const vaultOf = (kind: BuildingKind): ResourceKind | null =>
  kind === 'stonevault' ? 'stone' : kind === 'embervault' ? 'ember' : null
