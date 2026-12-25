export type ResourceKind = 'stone' | 'ember'
/** Ore from the deep, lowest first. Each one is also the name of a gear tier. */
export type OreKind = 'bogiron' | 'kilnbronze' | 'rimesteel' | 'duskglass' | 'lanternsteel'
export type Ores = Partial<Record<OreKind, number>>
export type Cost = Partial<Record<ResourceKind | 'sigils' | OreKind, number>>

export type BuildingKind =
  | 'hall'
  | 'quarry'
  | 'emberwell'
  | 'stonevault'
  | 'embervault'
  | 'hut'
  | 'camp'
  | 'barracks'
  | 'forge'
  | 'workbench'
  | 'arrow'
  | 'cannon'
  | 'bombard'
  | 'frost'
  | 'wall'

export type TroopKind = 'footman' | 'slinger' | 'sapper' | 'bulwark' | 'magpie' | 'emberwing'
export type MobKind = 'husk' | 'quill' | 'fusebug' | 'stoneback' | 'hexlight'
export type BossKind = 'mossback' | 'kilnmother' | 'rimecaller' | 'hollowwarden'
export type UnitKind = 'hero' | TroopKind | MobKind | BossKind

export type DungeonId = 'mosscrypt' | 'embermine' | 'rimevault' | 'umbralkeep'

export type Slot = 'blade' | 'bow' | 'armour' | 'relic'
export type Rarity = 'plain' | 'fine' | 'runed' | 'mythic'
export type PerkId =
  | 'leech'
  | 'burning'
  | 'chain'
  | 'crit'
  | 'swift'
  | 'thorns'
  | 'chill'
  | 'multishot'
  | 'siege'
  | 'captain'
  | 'vigour'

export interface Item {
  id: string
  base: string
  slot: Slot
  rarity: Rarity
  power: number
  /** What it is made of, 1 to 5. Relics stay at 1. */
  tier: number
  perks: PerkId[]
  /** Chosen by the player to come along as a second or third weapon. */
  along?: boolean
}

export interface Building {
  id: number
  kind: BuildingKind
  /** 0 while the first construction is still running. */
  level: number
  x: number
  y: number
  /** Seconds of builder work left; null when idle. */
  work: number | null
  /** Resource waiting in a collector. */
  stored: number
}

export interface TrainingJob {
  kind: TroopKind
  remaining: number
  /** Ember paid, so cancelling returns exactly that. */
  paid: number
}

export interface HeroSave {
  xp: number
  level: number
  bag: Item[]
  equipped: Record<Slot, string | null>
}

export interface BattleReport {
  id: number
  at: number
  type: 'defence' | 'raid'
  title: string
  stars: number
  destruction: number
  stone: number
  ember: number
  heroPresent: boolean
  /** Missing in reports from before the log told them. */
  sigils?: number
  ores?: Ores
  reward?: Outcome['reward']
}

export interface Stats {
  collected: number
  dungeonsCleared: number
  raidsWon: number
  defencesPlayed: number
  defencesHeld: number
  itemsEquipped: number
  /** Pieces made, and pieces raised to a better ore, at the Workbench. */
  crafted: number
  raised: number
  troopsTrained: number
}

export interface Settings {
  master: number
  music: number
  shake: boolean
  shadows: boolean
  glow: boolean
  mist: boolean
  /** The hero strikes and shoots alone at whatever is in reach. */
  auto: boolean
}

export interface Outcome {
  title: string
  won: boolean
  stars: number | null
  destruction: number | null
  /** Gained (or lost, when negative) resources that really reached the vaults. */
  stone: number
  ember: number
  overflow: number
  /** What a hold that stood was paid, already counted in `stone` and `ember`. */
  reward?: Record<ResourceKind, number>
  sigils: number
  xp: number
  levels: number
  items: Item[]
  ores: Ores
  salvaged: number
  fallen: Partial<Record<TroopKind, number>>
  report?: BattleReport
}

export interface SaveState {
  version: number
  savedAt: number
  resources: Record<ResourceKind, number>
  sigils: number
  ores: Record<OreKind, number>
  buildings: Building[]
  nextId: number
  army: Record<TroopKind, number>
  /** Troops in a running battle. They come home when the page closes before it ends. */
  marching: Record<TroopKind, number>
  training: TrainingJob[]
  troopLevels: Record<TroopKind, number>
  hero: HeroSave
  /** Highest cleared tier (0 = none) per dungeon. */
  dungeons: Record<DungeonId, number>
  /** Best stars per campaign camp. */
  campaign: number[]
  scoutSeed: number
  /** Seconds until raiders arrive. They only come once the first dungeon is cleared. */
  nextAttack: number
  threat: number
  reports: BattleReport[]
  /** A fight that ended because the page closed, until the player has been told. */
  cut?: Outcome
  goal: number
  introSeen: boolean
  stats: Stats
  settings: Settings
}

export type Result = { ok: true } | { ok: false; reason: string }
export const OK: Result = { ok: true }
export const fail = (reason: string): Result => ({ ok: false, reason })
