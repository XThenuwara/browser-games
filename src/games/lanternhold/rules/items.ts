import type { Rng } from './rng'
import { fail, OK, type Item, type Ores, type PerkId, type Rarity, type Result, type SaveState, type Slot } from './types'
import { addOres, gearTier, hasTier, MAX_FOUND_TIER, tierAtLevel } from './tiers'
import { HERO_BODY } from './units'

export const SLOTS: Slot[] = ['blade', 'bow', 'armour', 'relic']
export const SLOT_NAMES: Record<Slot, string> = { blade: 'Blade', bow: 'Bow', armour: 'Armour', relic: 'Relic' }

export const RARITIES: Record<Rarity, { name: string; color: string; perks: number; bonus: number; weight: number }> = {
  plain: { name: 'Plain', color: '#b9c0c9', perks: 0, bonus: 1, weight: 58 },
  fine: { name: 'Fine', color: '#5fc46a', perks: 1, bonus: 1.08, weight: 28 },
  runed: { name: 'Runed', color: '#f0709c', perks: 2, bonus: 1.18, weight: 11 },
  mythic: { name: 'Mythic', color: '#ff9b3d', perks: 3, bonus: 1.32, weight: 3 },
}
export const RARITY_ORDER: Rarity[] = ['plain', 'fine', 'runed', 'mythic']

export const PERKS: Record<PerkId, { name: string; text: string; slots: Slot[] }> = {
  leech: { name: 'Leeching', text: 'Blade hits heal you for 6% of the damage.', slots: ['blade'] },
  burning: { name: 'Burning', text: 'Hits set targets on fire for 3 seconds.', slots: ['blade', 'bow'] },
  chain: { name: 'Chained', text: 'One in four hits jumps to two nearby enemies.', slots: ['blade', 'bow'] },
  crit: { name: 'Keen', text: '15% chance to deal double damage.', slots: ['blade', 'bow'] },
  swift: { name: 'Swift', text: 'You move 10% faster and roll more often.', slots: ['armour', 'relic'] },
  thorns: { name: 'Thorned', text: 'Returns 40% of melee damage to the attacker.', slots: ['armour'] },
  chill: { name: 'Chilling', text: 'Hits slow targets for 2 seconds.', slots: ['blade', 'bow'] },
  multishot: { name: 'Twinned', text: 'Shoots one more arrow each time.', slots: ['bow'] },
  siege: { name: 'Siegebreaker', text: 'You deal 60% more damage to buildings and walls.', slots: ['blade', 'relic'] },
  captain: { name: "Captain's", text: 'Your troops deal 20% more damage.', slots: ['armour', 'relic'] },
  vigour: { name: 'Vigorous', text: 'Potion and brews are ready 25% sooner, and the potion heals more.', slots: ['armour', 'relic'] },
}

/** How much harder every third swing hits. */
const FINISHER = 1.6
export interface BladeBase { slot: 'blade'; name: string; blurb: string; damage: number; interval: number; range: number; arc: number; knock: number; /** Every third swing hits this many times as hard. */ finisher?: number; /** Times the damage against buildings and walls. */ breaks?: number; /** Seconds the third swing stuns, bosses aside. */ stun?: number }
export interface BowBase { slot: 'bow'; name: string; blurb: string; damage: number; interval: number; count: number; spread: number; pierce: number; speed: number; /** Bursts on impact, this wide. */ splash?: number; /** Slows whoever it hits, in seconds. */ snare?: number; /** Turns after the nearest foe, in radians a second. */ seek?: number; shot?: 'axe' | 'spark' }
export interface ArmourBase { slot: 'armour'; name: string; blurb: string; hp: number; guard: number; speed: number; /** Shorter waits: 0.7 is 30% sooner. */ roll?: number; recharge?: number }
export type RelicPower = 'nova' | 'banner' | 'frost' | 'storm'
export interface RelicBase { slot: 'relic'; name: string; blurb: string; power: RelicPower; amount: number; cooldown: number }
export type ItemBase = BladeBase | BowBase | ArmourBase | RelicBase

export const ITEM_BASES: Record<string, ItemBase> = {
  sword: { slot: 'blade', name: 'Watch Sword', blurb: 'Balanced, with a wide swing.', damage: 17, interval: 0.42, range: 1.9, arc: 2.2, knock: 0.35 },
  maul: { slot: 'blade', name: 'Grave Maul', blurb: 'Slow, hits everything around you.', damage: 34, interval: 0.85, range: 2.1, arc: 6.3, knock: 0.9 },
  knives: { slot: 'blade', name: 'Twin Knives', blurb: 'Very fast, short reach.', damage: 10.5, interval: 0.24, range: 1.5, arc: 1.7, knock: 0.12 },
  glaive: { slot: 'blade', name: 'Marsh Glaive', blurb: 'Long, narrow thrusts that keep foes away.', damage: 25, interval: 0.62, range: 3.1, arc: 0.95, knock: 0.7 },
  cleaver: { slot: 'blade', name: 'Cairn Cleaver', blurb: 'Every third swing lands like a falling rock.', damage: 17, interval: 0.55, range: 1.9, arc: 1.9, knock: 0.3, finisher: 2.7 },
  pick: { slot: 'blade', name: 'Quarry Pick', blurb: 'A tool first. It takes walls and buildings apart.', damage: 18, interval: 0.6, range: 1.8, arc: 1.4, knock: 0.3, breaks: 2.4 },
  scythe: { slot: 'blade', name: 'Reed Scythe', blurb: 'Long, wide sweeps through a crowd.', damage: 21, interval: 0.7, range: 2.6, arc: 3.3, knock: 0.2 },
  flail: { slot: 'blade', name: 'Watch Flail', blurb: 'Every third swing leaves foes dazed.', damage: 20, interval: 0.62, range: 2.2, arc: 2.4, knock: 0.45, stun: 0.9 },
  shortbow: { slot: 'bow', name: 'Hollow Bow', blurb: 'Quick single arrows.', damage: 19, interval: 0.5, count: 1, spread: 0, pierce: 0, speed: 17 },
  longbow: { slot: 'bow', name: 'Spine Longbow', blurb: 'Slow arrows that pass through three enemies.', damage: 40, interval: 1, count: 1, spread: 0, pierce: 3, speed: 21 },
  fanbow: { slot: 'bow', name: 'Fan Crossbow', blurb: 'Three bolts in a cone.', damage: 12, interval: 0.75, count: 3, spread: 0.36, pierce: 0, speed: 15 },
  snarebow: { slot: 'bow', name: 'Snare Bow', blurb: 'Light arrows that slow whoever they hit.', damage: 16, interval: 0.5, count: 1, spread: 0, pierce: 0, speed: 17, snare: 1.6 },
  firepot: { slot: 'bow', name: 'Firepot Sling', blurb: 'Lobs pots that burst among a crowd.', damage: 25, interval: 0.95, count: 1, spread: 0, pierce: 0, speed: 12, splash: 1.7 },
  axes: { slot: 'bow', name: 'Throwing Axes', blurb: 'Heavy, short flight, through one foe into the next.', damage: 29, interval: 0.7, count: 1, spread: 0, pierce: 1, speed: 12, shot: 'axe' },
  wand: { slot: 'bow', name: 'Spark Wand', blurb: 'Sparks that turn after the nearest foe.', damage: 14, interval: 0.44, count: 1, spread: 0, pierce: 0, speed: 12, seek: 6, shot: 'spark' },
  leather: { slot: 'armour', name: 'Scout Leathers', blurb: 'Light. You move faster.', hp: 28, guard: 0.06, speed: 1.08 },
  mail: { slot: 'armour', name: 'Watch Mail', blurb: 'A fair mix of health and protection.', hp: 44, guard: 0.14, speed: 1 },
  plate: { slot: 'armour', name: 'Tomb Plate', blurb: 'Heavy. Very hard to bring down.', hp: 68, guard: 0.24, speed: 0.92 },
  cloak: { slot: 'armour', name: 'Moth Cloak', blurb: 'Thin, but you can roll again much sooner.', hp: 24, guard: 0.05, speed: 1.04, roll: 0.6 },
  lampcoat: { slot: 'armour', name: 'Lampkeeper Coat', blurb: 'Special, potion and brews are ready again sooner.', hp: 38, guard: 0.1, speed: 1, recharge: 0.75 },
  nova: { slot: 'relic', name: 'Cinder Heart', blurb: 'A burst of fire around you.', power: 'nova', amount: 44, cooldown: 12 },
  banner: { slot: 'relic', name: 'Mending Banner', blurb: 'Heals you and nearby troops.', power: 'banner', amount: 34, cooldown: 18 },
  frost: { slot: 'relic', name: 'Winter Bell', blurb: 'Freezes enemies around you for a moment.', power: 'frost', amount: 16, cooldown: 15 },
  storm: { slot: 'relic', name: 'Splinter Rose', blurb: 'Fires twelve bolts in a ring.', power: 'storm', amount: 26, cooldown: 12 },
}
const basesFor = (slot: Slot) => Object.keys(ITEM_BASES).filter((k) => ITEM_BASES[k]!.slot === slot)

const powerScale = (power: number) => 1 + 0.17 * (power - 1)
export const BAG_LIMIT = 40
export const MAX_POWER = 16
/** The forge can raise an item up to this power. */
export const forgePowerCap = (forgeLevel: number) => (forgeLevel <= 0 ? 0 : 1 + forgeLevel * 3)

export function rollRarity(rng: Rng, luck = 0, best: Rarity = 'mythic'): Rarity {
  const top = RARITY_ORDER.indexOf(best)
  const weights = RARITY_ORDER.map((r, i) => (i > top ? 0 : RARITIES[r].weight * (1 + luck * i)))
  let roll = rng.next() * weights.reduce((a, b) => a + b, 0)
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i]!
    if (roll < 0) return RARITY_ORDER[i]!
  }
  return 'plain'
}

/** Found gear is mostly one step behind the ore of the place, so making your own stays worth it. */
function rollTier(rng: Rng, slot: Slot, power: number): number {
  if (!hasTier(slot)) return 1
  const top = Math.min(MAX_FOUND_TIER, tierAtLevel(power))
  return rng.chance(0.3) ? top : Math.max(1, top - 1)
}

export function rollItem(
  rng: Rng,
  power: number,
  options: { luck?: number; slot?: Slot; rarity?: Rarity; best?: Rarity; base?: string; tier?: number } = {},
): Item {
  const slot = options.slot ?? rng.pick(SLOTS)
  const rarity = options.rarity ?? rollRarity(rng, options.luck, options.best)
  const possible = (Object.keys(PERKS) as PerkId[]).filter((p) => PERKS[p].slots.includes(slot))
  const level = Math.min(MAX_POWER, Math.max(1, Math.round(power)))
  return {
    id: `i${rng.int(0, 0xffffff).toString(36)}${rng.int(0, 0xffffff).toString(36)}`,
    base: options.base ?? rng.pick(basesFor(slot)),
    slot,
    rarity,
    power: level,
    tier: options.tier ?? rollTier(rng, slot, level),
    perks: rng.shuffle(possible).slice(0, RARITIES[rarity].perks),
  }
}

export function itemName(item: Item): string {
  const base = ITEM_BASES[item.base]!.name
  return item.perks.length ? `${PERKS[item.perks[0]!].name} ${base}` : base
}

/** Everything about a piece that multiplies its damage, health or healing. */
const itemScale = (item: Item) => powerScale(item.power) * RARITIES[item.rarity].bonus * gearTier(item.tier).bonus
const itemGuard = (item: Item) => (ITEM_BASES[item.base] as ArmourBase).guard + gearTier(item.tier).guard

/** One number of a piece. `less` marks those where a smaller number is better. */
export interface Stat { name: string; value: number; text: string; less?: boolean }

/** The numbers of a piece, the same the battle uses. */
export function statList(item: Item): Stat[] {
  const base = ITEM_BASES[item.base]!
  const scale = itemScale(item)
  const stat = (name: string, value: number, text = String(value), less?: boolean): Stat => ({ name, value, text, ...(less && { less }) })
  const sooner = (share: number) => Math.round((1 - share) * 100)
  switch (base.slot) {
    case 'blade': {
      const damage = Math.round(base.damage * scale)
      return [
        stat('damage', damage), stat('damage a second', Math.round((base.damage * scale * (2 + (base.finisher ?? FINISHER))) / 3 / base.interval)), stat('swings a second', Number((1 / base.interval).toFixed(1))), stat('reach', base.range),
        stat('third swing', Math.round(base.damage * scale * (base.finisher ?? FINISHER))),
        ...(base.breaks ? [stat('against buildings', base.breaks, `x${base.breaks}`)] : []), ...(base.stun ? [stat('daze', base.stun, `${base.stun}s`)] : []),
      ]
    }
    case 'bow': {
      const damage = Math.round(base.damage * scale)
      const count = base.count + (item.perks.includes('multishot') ? 1 : 0)
      return [
        stat('damage', damage * count, `${damage}${count > 1 ? ` x${count}` : ''}`), stat('damage a second', Math.round((base.damage * scale * count) / base.interval)), stat('shots a second', Number((1 / base.interval).toFixed(1))),
        ...(base.pierce ? [stat('foes pierced', base.pierce)] : []), ...(base.splash ? [stat('burst reach', base.splash)] : []), ...(base.snare ? [stat('slow', base.snare, `${base.snare}s`)] : []),
      ]
    }
    case 'armour': {
      const hp = Math.round(base.hp * scale)
      const guard = Math.round(itemGuard(item) * 100)
      const speed = Math.round(base.speed * 100 - 100)
      return [
        stat('health', hp, `+${hp}`), stat('protection', guard, `${guard}%`), ...(speed ? [stat('speed', speed, `${speed > 0 ? '+' : ''}${speed}%`)] : []),
        ...(base.roll ? [stat('sooner roll', sooner(base.roll), `${sooner(base.roll)}%`)] : []), ...(base.recharge ? [stat('sooner special, potion and brews', sooner(base.recharge), `${sooner(base.recharge)}%`)] : []),
      ]
    }
    case 'relic':
      return [stat(base.power === 'banner' ? 'healing' : 'damage', Math.round(base.amount * scale)), stat('recharge', base.cooldown, `${base.cooldown}s`, true)]
  }
}
/** The same as short lines. */
export const itemStats = (item: Item) => statList(item).map((s) => `${s.text} ${s.name}`)

/** Rough strength of an item, used to mark upgrades in the bag. */
export const itemScore = (item: Item) =>
  itemScale(item) * (1 + 0.06 * item.perks.length)

export interface BladeKit { /** Null for bare hands. */ item: Item | null; damage: number; interval: number; range: number; arc: number; knock: number; finisher: number; breaks: number; stun: number; perks: PerkId[] }
export interface BowKit { item: Item | null; damage: number; interval: number; count: number; spread: number; pierce: number; speed: number; splash: number; snare: number; seek: number; shot: 'arrow' | 'fire' | 'axe' | 'spark'; perks: PerkId[] }

/** How many weapons of each slot go into a fight: a blade for each of the keys 1 to 5. */
export const CARRIED = { blade: 5, bow: 3 } as const
/** What the hold lends, so that nobody goes out with a single weapon. */
const LOANS: Record<'blade' | 'bow', string[]> = { blade: ['pick', 'flail', 'knives', 'glaive', 'maul'], bow: ['wand', 'axes', 'snarebow'] }
/** What the hero can change between in a fight: the worn piece, then what the player chose, then the strongest of other kinds in the bag, then plain loans of the same ore. */
export function carried(save: SaveState, slot: 'blade' | 'bow'): Item[] {
  const worn = equippedItem(save, slot)
  const out = worn ? [worn] : []
  const loans = LOANS[slot].map((base): Item => ({ id: `loan-${base}`, base, slot, rarity: 'plain', power: worn?.power ?? 1, tier: worn?.tier ?? 1, perks: [] }))
  // Owned pieces come first among equals: the sort keeps the order.
  const own = save.hero.bag.filter((i) => i.slot === slot).sort((a, b) => itemScore(b) - itemScore(a))
  for (const item of [...own.filter((i) => i.along), ...own.filter((i) => itemScore(i) >= itemScore(loans[0]!)), ...loans]) if (out.length < CARRIED[slot] && !out.some((o) => o.base === item.base)) out.push(item)
  return out
}

/** True for a spare weapon that goes into the next fight, by choice or as the best of its kind. */
export const comesAlong = (save: SaveState, item: Item) => (item.slot === 'blade' || item.slot === 'bow') && !isEquipped(save, item) && carried(save, item.slot).includes(item)

export interface HeroLoadout {
  level: number
  maxHp: number
  guard: number
  speed: number
  rollCooldown: number
  /** In hand now; one of `blades` and `bows`. */
  blade: BladeKit
  bow: BowKit
  blades: BladeKit[]
  bows: BowKit[]
  /** Multiplies the damage of spells: they grow with the better weapon. */
  magic: number
  /** The power of the worn relic. Without one the lantern itself flares up. */
  special: { power: RelicPower | 'flare'; amount: number; cooldown: number }
  thorns: boolean
  siege: number
  troopDamage: number
  potionHeal: number
  potionCooldown: number
}

/** Weaker than any relic, so that finding one is worth it. */
const FLARE = { amount: 18, cooldown: 16 }
const levelBonus = (level: number) => 1 + 0.05 * (level - 1)

export function heroLoadout(save: SaveState): HeroLoadout {
  const { hero } = save
  const items = SLOTS.map((slot) => equippedItem(save, slot))
  const [blade, bow, armour, relic] = items
  const scale = itemScale
  const has = (perk: PerkId) => items.some((i) => i?.perks.includes(perk))
  const bonus = levelBonus(hero.level)
  // Bare hands still work, so a player who salvages everything is never stuck.
  const bladeKit = (item: Item | null): BladeKit => {
    const b: Omit<BladeBase, 'slot' | 'name' | 'blurb'> = item ? (ITEM_BASES[item.base] as BladeBase) : { damage: 11, interval: 0.45, range: 1.6, arc: 2, knock: 0.3 }
    return { item, damage: b.damage * (item ? scale(item) : 1) * bonus, interval: b.interval, range: b.range, arc: b.arc, knock: b.knock, finisher: b.finisher ?? FINISHER, breaks: b.breaks ?? 1, stun: b.stun ?? 0, perks: item?.perks ?? [] }
  }
  const bowKit = (item: Item | null): BowKit => {
    const w: Omit<BowBase, 'slot' | 'name' | 'blurb'> = item ? (ITEM_BASES[item.base] as BowBase) : { damage: 9, interval: 0.8, count: 1, spread: 0, pierce: 0, speed: 14 }
    const twin = item?.perks.includes('multishot') ? 1 : 0
    return {
      item, damage: w.damage * (item ? scale(item) : 1) * bonus, interval: w.interval, count: w.count + twin, spread: w.spread + twin * 0.12,
      pierce: w.pierce, speed: w.speed, splash: w.splash ?? 0, snare: w.snare ?? 0, seek: w.seek ?? 0, shot: w.shot ?? (w.splash ? 'fire' : 'arrow'), perks: item?.perks ?? [],
    }
  }
  const blades = [...(blade ? [] : [null]), ...carried(save, 'blade')].slice(0, CARRIED.blade).map(bladeKit)
  const bows = [...(bow ? [] : [null]), ...carried(save, 'bow')].slice(0, CARRIED.bow).map(bowKit)
  const a: Omit<ArmourBase, 'slot' | 'name' | 'blurb'> = armour ? (ITEM_BASES[armour.base] as ArmourBase) : { hp: 0, guard: 0, speed: 1 }
  const r = relic ? (ITEM_BASES[relic.base] as RelicBase) : null
  return {
    level: hero.level,
    maxHp: Math.round((HERO_BODY.hp + a.hp * (armour ? scale(armour) : 1)) * bonus),
    guard: armour ? itemGuard(armour) : 0,
    speed: HERO_BODY.speed * a.speed * (has('swift') ? 1.1 : 1),
    rollCooldown: (has('swift') ? 0.8 : 1.15) * (a.roll ?? 1),
    blade: blades[0]!,
    bow: bows[0]!,
    blades,
    bows,
    magic: bonus * Math.max(1, blade ? scale(blade) : 0, bow ? scale(bow) : 0),
    special: r && relic ? { power: r.power, amount: r.amount * scale(relic) * bonus, cooldown: r.cooldown * (a.recharge ?? 1) } : { power: 'flare', amount: FLARE.amount * bonus, cooldown: FLARE.cooldown * (a.recharge ?? 1) },
    thorns: has('thorns'),
    siege: has('siege') ? 1.6 : 1,
    troopDamage: has('captain') ? 1.2 : 1,
    potionHeal: has('vigour') ? 0.75 : 0.55,
    potionCooldown: (has('vigour') ? 16.5 : 22) * (a.recharge ?? 1),
  }
}

export const equippedItem = (save: SaveState, slot: Slot): Item | undefined =>
  save.hero.bag.find((i) => i.id === save.hero.equipped[slot])
export const isEquipped = (save: SaveState, item: Item) => save.hero.equipped[item.slot] === item.id

/** The foes this gear is made for: fine pieces of that level, one ore below what lies there. */
export function gearLevel(save: SaveState): number {
  const slots = SLOTS.filter(hasTier)
  const worn = slots.reduce((n, slot) => {
    const item = equippedItem(save, slot)
    return n + (item ? itemScale(item) : 0.7)
  }, 0) / slots.length
  const par = (level: number) => powerScale(level) * RARITIES.fine.bonus * gearTier(Math.max(1, tierAtLevel(level) - 1)).bonus
  let level = 1
  // A little below still does, for whoever plays well.
  while (level < MAX_POWER && worn >= par(level + 1) * 0.93) level++
  return level
}

/** True when this piece beats what is worn in its slot. */
export function isBetter(save: SaveState, item: Item): boolean {
  const worn = equippedItem(save, item.slot)
  return !worn || itemScore(item) > itemScore(worn)
}
export const betterInBag = (save: SaveState) => save.hero.bag.some((i) => isBetter(save, i))

/** The strongest piece for every slot where the bag beats what is worn. */
export const bestSpare = (save: SaveState): Item[] =>
  SLOTS.flatMap((slot) => {
    const better = save.hero.bag.filter((i) => i.slot === slot && isBetter(save, i))
    return better.length ? [better.reduce((a, b) => (itemScore(b) > itemScore(a) ? b : a))] : []
  })

export function equip(save: SaveState, id: string): Result {
  const item = save.hero.bag.find((i) => i.id === id)
  if (!item) return fail('That item is gone.')
  if (isEquipped(save, item)) return fail('Already equipped.')
  // Two chosen weapons change places, so the one taken off still comes along.
  const before = equippedItem(save, item.slot)
  if (before) before.along = item.along
  delete item.along
  save.hero.equipped[item.slot] = id
  save.stats.itemsEquipped++
  return OK
}

/** Takes a spare weapon along into every fight, or leaves it at home. Of a kind only one can come, and the oldest choice makes room. */
export function takeAlong(save: SaveState, id: string, on: boolean): Result {
  const item = save.hero.bag.find((i) => i.id === id)
  if (!item) return fail('That item is gone.')
  if (item.slot !== 'blade' && item.slot !== 'bow') return fail('Only weapons can be changed in a fight.')
  if (isEquipped(save, item)) return fail('You wear this already.')
  if (!on) {
    delete item.along
    return OK
  }
  if (equippedItem(save, item.slot)?.base === item.base) return fail('You already wear one of this kind.')
  const chosen = save.hero.bag.filter((i) => i.slot === item.slot && i.along && i !== item && !isEquipped(save, i))
  for (const i of chosen) if (i.base === item.base) delete i.along
  const others = chosen.filter((i) => i.along)
  for (const i of others.slice(0, Math.max(0, others.length - (CARRIED[item.slot] - 2)))) delete i.along
  item.along = true
  // The end of the bag is the newest choice.
  save.hero.bag = [...save.hero.bag.filter((i) => i !== item), item]
  return OK
}

export const salvageValue = (item: Item) =>
  Math.round(20 * item.power ** 1.35 * (1 + RARITY_ORDER.indexOf(item.rarity)))

/** Ore that comes out of a piece at the Workbench: always far less than went in. */
export function salvageOres(save: SaveState, item: Item): Ores {
  if (!hasTier(item.slot) || !save.buildings.some((b) => b.kind === 'workbench' && b.level > 0)) return {}
  return { [gearTier(item.tier).ore]: 1 + RARITY_ORDER.indexOf(item.rarity) }
}

export function salvage(save: SaveState, id: string, addEmber: (n: number) => void): Result {
  const item = save.hero.bag.find((i) => i.id === id)
  if (!item) return fail('That item is gone.')
  if (isEquipped(save, item)) return fail('Take it off first by equipping something else.')
  save.hero.bag = save.hero.bag.filter((i) => i.id !== id)
  addOres(save.ores, salvageOres(save, item))
  addEmber(salvageValue(item))
  return OK
}

/**
 * Puts an item in the bag. When it is full the weakest spare piece, old or
 * new, is salvaged instead, so a great find never makes way for junk.
 * Returns the piece that was given up.
 */
export function addToBag(save: SaveState, item: Item, addEmber: (n: number) => void): Item | null {
  save.hero.bag.push(item)
  if (save.hero.bag.length <= BAG_LIMIT) return null
  const free = save.hero.bag.filter((i) => !isEquipped(save, i))
  const spare = free.some((i) => !i.along) ? free.filter((i) => !i.along) : free
  // By strength and not by worth in ember, or a plain piece raised to a rare ore would go first.
  const worst = spare.reduce((a, b) => (itemScore(b) < itemScore(a) ? b : a))
  save.hero.bag = save.hero.bag.filter((i) => i !== worst)
  addOres(save.ores, salvageOres(save, worst))
  addEmber(salvageValue(worst))
  return worst
}

export const xpForNext = (level: number) => Math.round(60 * level ** 1.5)
export const MAX_HERO_LEVEL = 30
export function gainXp(save: SaveState, amount: number): number {
  const { hero } = save
  const before = hero.level
  hero.xp += Math.round(amount)
  while (hero.level < MAX_HERO_LEVEL && hero.xp >= xpForNext(hero.level)) {
    hero.xp -= xpForNext(hero.level)
    hero.level++
  }
  if (hero.level >= MAX_HERO_LEVEL) hero.xp = 0
  return hero.level - before
}
