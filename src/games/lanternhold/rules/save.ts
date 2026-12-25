import { BUILDINGS, GRID } from './buildings'
import { ITEM_BASES, MAX_POWER, PERKS, RARITIES, SLOTS } from './items'
import { CAMPAIGN_SIZE, newGame, SAVE_VERSION } from './state'
import { MAX_GEAR_TIER, tierOfOldItem } from './tiers'
import type { Item, Outcome, SaveState } from './types'
import { MAX_TIER, TROOPS } from './units'

export const SAVE_KEY = 'rainy-day:lanternhold:save'
export const BACKUP_KEY = 'rainy-day:lanternhold:save-backup'

type Raw = Record<string, unknown>

/** Each entry turns a save of version `key` into the next version. */
const MIGRATIONS: Record<number, (raw: Raw) => Raw> = {
  // 1 kept one volume and had neither battle reports nor a raider threat level.
  1: (raw) => {
    const { volume, ...rest } = raw
    return {
      ...rest,
      threat: 0,
      reports: [],
      settings: { master: typeof volume === 'number' ? volume : 0.7, music: 0.5, shake: true, shadows: true, glow: true },
    }
  },
  // 2 had neither ore nor tiers, and three goals less.
  2: (raw) => {
    const tiered = (list: unknown) => (Array.isArray(list) ? list.map((i: Item) => ({ ...i, tier: i.slot === 'relic' ? 1 : tierOfOldItem(i.power) })) : list)
    const hero = raw.hero as Raw | undefined
    const cut = raw.cut as Raw | undefined
    const goal = Number(raw.goal)
    return {
      ...raw,
      hero: { ...hero, bag: tiered(hero?.bag) },
      ...(cut && { cut: { ...cut, items: tiered(cut.items), ores: {} } }),
      // Goals that were reached stay reached, and none is paid twice. New ones are asked for only where they come next.
      goal: goal <= 4 ? goal : goal <= 8 ? goal + 2 : goal === 9 ? 11 : goal + 3,
    }
  },
}

export function migrate(raw: Raw): Raw {
  let version = Number(raw.version)
  if (!Number.isInteger(version) || version < 1) throw new Error('not a save')
  if (version > SAVE_VERSION) throw new NewerSave('save is from a newer version of the game')
  let out = raw
  while (version < SAVE_VERSION) {
    const next = MIGRATIONS[version]
    if (!next) throw new Error(`no migration from version ${version}`)
    out = { ...next(out), version: ++version }
  }
  return out
}

export const serialize = (save: SaveState) => JSON.stringify(save)

const count = (n: unknown, max = Infinity): boolean => typeof n === 'number' && n >= 0 && n <= max && !Number.isNaN(n)
const whole = (n: unknown, max: number) => count(n, max) && Number.isInteger(n)
const every = (record: object, test: (n: unknown) => boolean) => Object.values(record).every(test)

/** Whether the game can run on this save. Whatever passes here must not break a screen later. */
const soundItem = (i: Item) => Array.isArray(i?.perks) && typeof i.id === 'string' && i.base in ITEM_BASES && ITEM_BASES[i.base]!.slot === i.slot && i.rarity in RARITIES && whole(i.power, MAX_POWER) && whole(i.tier, MAX_GEAR_TIER) && i.tier > 0 && i.perks.every((p) => p in PERKS)
const soundOres = (ores: Outcome['ores']) => typeof ores === 'object' && ores !== null && every(ores, (n) => whole(n, 1e9))
const soundOutcome = (o: Outcome) =>
  typeof o?.title === 'string' && [o.stone, o.ember, o.overflow, o.sigils, o.xp, o.levels, o.salvaged].every((n) => count(n)) && (o.stars === null || whole(o.stars, 3)) && (o.destruction === null || count(o.destruction, 1)) &&
  Array.isArray(o.items) && o.items.every(soundItem) && soundOres(o.ores) && typeof o.fallen === 'object' && o.fallen !== null && Object.entries(o.fallen).every(([k, n]) => k in TROOPS && whole(n, 1e6))

function sound(s: SaveState): boolean {
  if (![s.buildings, s.training, s.reports, s.campaign, s.hero?.bag].every(Array.isArray) || !s.hero.bag.every(soundItem)) return false
  const ids = new Set(s.buildings.map((b) => b.id))
  return (
    [s.savedAt, s.nextId, s.sigils, s.goal, s.threat, s.scoutSeed].every((n) => count(n, Number.MAX_SAFE_INTEGER)) && Number.isFinite(s.nextAttack) &&
    ids.size === s.buildings.length && s.buildings.filter((b) => b.kind === 'hall' && b.level > 0).length === 1 &&
    s.buildings.every((b) => b.kind in BUILDINGS && whole(b.id, Number.MAX_SAFE_INTEGER) && whole(b.level, BUILDINGS[b.kind].maxLevel) && whole(b.x, GRID - BUILDINGS[b.kind].size) && whole(b.y, GRID - BUILDINGS[b.kind].size) && (b.work === null || count(b.work, 1e9)) && count(b.stored, 1e9)) &&
    every(s.resources, (n) => count(n, 1e12)) && every(s.ores, (n) => whole(n, 1e9)) && every(s.army, (n) => whole(n, 1e6)) && every(s.marching, (n) => whole(n, 1e6)) && every(s.troopLevels, (n) => whole(n, 5) && n !== 0) &&
    every(s.dungeons, (n) => whole(n, MAX_TIER)) && every(s.stats, (n) => count(n, Number.MAX_SAFE_INTEGER)) &&
    s.training.every((j) => j.kind in TROOPS && count(j.remaining, 1e9) && count(j.paid, 1e9)) &&
    s.campaign.length === CAMPAIGN_SIZE && s.campaign.every((n) => whole(n, 3)) &&
    whole(s.hero.level, 1e6) && s.hero.level > 0 && count(s.hero.xp, Number.MAX_SAFE_INTEGER) && typeof s.hero.equipped === 'object' && s.hero.equipped !== null &&
    s.reports.every((r) => [r.id, r.at, r.destruction].every((n) => count(n)) && whole(r.stars, 3) && Number.isFinite(r.stone) && Number.isFinite(r.ember) && (r.sigils === undefined || whole(r.sigils, 1e6)) && (r.ores === undefined || soundOres(r.ores))) &&
    count(s.settings.master, 1) && count(s.settings.music, 1)
  )
}

/** Thrown for a save this copy of the game is too old for. */
export class NewerSave extends Error {}

export function parse(text: string): SaveState {
  const raw = migrate(JSON.parse(text) as Raw)
  const base = newGame(0) as unknown as Raw
  const save = { ...base, ...raw } as unknown as SaveState
  // Fill keys added inside the nested records, so older saves of the same version still load.
  for (const key of ['resources', 'ores', 'army', 'marching', 'troopLevels', 'dungeons', 'stats', 'settings'] as const) {
    Object.assign(save, { [key]: { ...(base[key] as object), ...(raw[key] as object) } })
  }
  // Only a message, so nothing worth refusing a hold for.
  if (save.cut && !soundOutcome(save.cut)) delete save.cut
  if (!sound(save)) throw new Error('save is damaged')
  // Small slips that can be put right without refusing the hold.
  save.nextId = Math.max(save.nextId, ...save.buildings.map((b) => b.id + 1))
  save.hero.bag = save.hero.bag.filter((item, i, bag) => bag.findIndex((o) => o.id === item.id) === i)
  for (const item of save.hero.bag) if (item.along !== true || (item.slot !== 'blade' && item.slot !== 'bow')) delete item.along
  for (const r of save.reports) if (r.reward !== undefined && !(count(r.reward?.stone) && count(r.reward.ember))) delete r.reward
  for (const slot of SLOTS) if (save.hero.bag.find((i) => i.id === save.hero.equipped[slot])?.slot !== slot) save.hero.equipped[slot] = null
  return save
}

/** Browsers may refuse access to the storage altogether; the game then runs without saving. */
export function openStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  try {
    return window.localStorage
  } catch {
    return {
      getItem: () => null,
      setItem: () => {
        throw new Error('storage is blocked')
      },
    }
  }
}

export interface Loaded { save: SaveState | null; problem: string | null; /** Written by a newer version, so it is fine and must stay untouched. */ newer?: boolean }

/** A save that cannot be read is put aside, never thrown away. */
export function load(storage: Pick<Storage, 'getItem' | 'setItem'>): Loaded {
  let text: string | null = null
  try {
    text = storage.getItem(SAVE_KEY)
    if (!text) return { save: null, problem: null }
    return { save: parse(text), problem: null }
  } catch (error) {
    if (error instanceof NewerSave) return { save: null, problem: error.message, newer: true }
    try {
      if (text) storage.setItem(BACKUP_KEY, text)
    } catch {
      // Storage is full or blocked; the original is still under its own key until the next save.
    }
    return { save: null, problem: error instanceof Error ? error.message : 'unknown problem' }
  }
}

/**
 * `savedAt` stays what it is: the moment up to which the hold has been moved forward.
 * A tab that sat in the background for hours still owes the hold that time when it closes.
 */
export function store(storage: Pick<Storage, 'setItem'>, save: SaveState): boolean {
  try {
    storage.setItem(SAVE_KEY, serialize(save))
    return true
  } catch {
    return false
  }
}

/** Puts a hold aside before another one takes its place. One where nothing happened yet is not worth the older copy. */
export function keepCopy(storage: Pick<Storage, 'setItem'>, save: SaveState) {
  if (!save.stats.collected && !save.stats.dungeonsCleared) return
  try {
    storage.setItem(BACKUP_KEY, serialize(save))
  } catch {
    // No room for a copy.
  }
}

export interface Copy { text: string; save: SaveState | null }
/** The hold that was put aside; `save` is null when it cannot be read. */
export function readCopy(storage: Pick<Storage, 'getItem'>): Copy | null {
  let text: string | null = null
  try {
    text = storage.getItem(BACKUP_KEY)
    return text ? { text, save: parse(text) } : null
  } catch {
    return text ? { text, save: null } : null
  }
}
