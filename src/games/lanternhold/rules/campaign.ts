/** Everything that happens to the save before and after a battle. */
import { armySpent, createDefence, defenceLosses, scoreOf } from './raid'
import { idleInput, PLAYER, step, STEP, type World } from './battle'
import { addResource, advance, attacksEnabled, hallLevel } from './economy'
import { addToBag, gainXp, salvageOres } from './items'
import type { Companions } from './dungeon'
import { newSeed } from './rng'
import { addOres, gearTier, tierAtLevel } from './tiers'
import { TROOP_KINDS } from './units'
import type { BattleReport, DungeonId, Ores, Outcome, SaveState, TroopKind } from './types'

export type { Outcome }
export { armySpent }
const ATTACK_EVERY = 1200
/** Raiders announce themselves this many seconds ahead. */
export const WARNING = 90
/** The raiders are announced and will be here any moment. */
export const raidersNear = (s: SaveState) => attacksEnabled(s) && s.nextAttack <= WARNING
/** After an absence at most one attack is played, and the next one never comes at once. */
export const SHIELD = 600

const empty = (title: string): Outcome => ({
  title, won: false, stars: null, destruction: null, stone: 0, ember: 0, overflow: 0, sigils: 0, xp: 0, levels: 0,
  items: [], ores: {}, salvaged: 0, fallen: {},
})

/** Moves troops from the camp into the battle. */
export function takeTroops(save: SaveState, troops: Companions) {
  for (const [kind, n] of Object.entries(troops) as [TroopKind, number][]) {
    const sent = Math.min(save.army[kind], n)
    save.army[kind] -= sent
    save.marching[kind] += sent
  }
}
/** After a battle: the living go home, the fallen are gone. */
export function returnTroops(save: SaveState, world: World) {
  for (const kind of TROOP_KINDS) save.marching[kind] = 0
  for (const u of world.units) if (u.side === PLAYER && u.hp > 0 && u.role !== 'hero') save.army[u.kind as TroopKind]++
}
/** After a reload: the battle no longer exists, so everybody who marched is back. */
export function recallTroops(save: SaveState) {
  for (const kind of TROOP_KINDS) {
    save.army[kind] += save.marching[kind]
    save.marching[kind] = 0
  }
}

function bank(save: SaveState, out: Outcome, world: World, share = 1) {
  const stone = Math.round(world.loot.stone * share)
  const ember = Math.round(world.loot.ember * share)
  out.stone = addResource(save, 'stone', stone)
  out.ember = addResource(save, 'ember', ember)
  out.overflow = stone + ember - out.stone - out.ember
  // Ore is dug out by hand and never lost, whoever wins.
  out.ores = { ...world.loot.ores }
  addOres(save.ores, out.ores)
  for (const item of world.loot.items) {
    const gone = addToBag(save, item, (n) => {
      const kept = addResource(save, 'ember', n)
      out.ember += kept
      out.overflow += n - kept
    })
    if (gone) {
      out.salvaged++
      // Already in the save; here it is only told.
      addOres(out.ores, salvageOres(save, gone))
    }
    out.items.push(item)
  }
  out.xp = Math.round(world.loot.xp)
  out.levels = gainXp(save, out.xp)
  out.fallen = { ...world.fallen }
}

export function finishDungeon(save: SaveState, id: DungeonId, name: string, tier: number, world: World): Outcome {
  const won = world.outcome === 'won'
  const fell = (world.control?.lives ?? 0) < 0
  const out = empty(won ? `${name} cleared` : fell ? `You fell in ${name}` : `You fled from ${name}`)
  out.won = won
  // Whoever falls or flees keeps the gear but only half of the resources.
  bank(save, out, world, won ? 1 : 0.5)
  returnTroops(save, world)
  if (world.loot.sigils > 0) {
    // The boss fell, whatever happened afterwards.
    out.sigils = world.loot.sigils
    save.sigils += out.sigils
  }
  if (won) {
    save.dungeons[id] = Math.max(save.dungeons[id], tier)
    save.stats.dungeonsCleared++
  }
  return out
}

let reportId = 0
function report(save: SaveState, r: Omit<BattleReport, 'id' | 'at'>, now: number): BattleReport {
  const full = { ...r, id: now * 100 + (reportId++ % 100), at: now }
  save.reports = [full, ...save.reports].slice(0, 12)
  return full
}

/** Every new star of a camp pays ore, a beaten camp only a crumb, and a scouted hold can be raided once. */
export function raidOres(level: number, stars: number, before: number | null): Ores {
  const n = before === null ? stars * 2 : stars > before ? (stars - before) * 3 : stars > 0 ? 1 : 0
  return n ? { [gearTier(tierAtLevel(level * 2 - 1)).ore]: n } : {}
}

export function finishRaid(save: SaveState, camp: number | null, name: string, level: number, world: World, now: number): Outcome {
  const score = scoreOf(world)
  const out = empty(score.stars > 0 ? `${name} raided` : `${name} held out`)
  out.won = score.stars > 0
  out.stars = score.stars
  out.destruction = score.destruction
  addOres(world.loot.ores, raidOres(level, score.stars, camp === null ? null : save.campaign[camp]!))
  world.loot.xp += (10 + 30 * score.destruction) * 1.5 ** (level - 1)
  bank(save, out, world)
  returnTroops(save, world)
  if (camp !== null) {
    // A sigil for the first win and another for the first perfect one.
    const before = save.campaign[camp]!
    if (before === 0 && score.stars > 0) out.sigils++
    if (before < 3 && score.stars === 3) out.sigils++
    save.campaign[camp] = Math.max(before, score.stars)
  } else {
    if (score.stars === 3) out.sigils++
    // Every scouted hold can be raided once.
    save.scoutSeed = (save.scoutSeed + 7919) >>> 0
  }
  save.sigils += out.sigils
  if (out.won) save.stats.raidsWon++
  out.report = report(save, { type: 'raid', title: name, stars: score.stars, destruction: score.destruction, stone: out.stone, ember: out.ember, sigils: out.sigils, ores: { ...out.ores }, heroPresent: true }, now)
  return out
}

/** Stone, and as much ember, for a hold that stands. */
export const defenceReward = (save: SaveState) => Math.round(300 * 1.7 ** (hallLevel(save) - 1) * (1 + Math.min(10, save.threat) * 0.04))

export function finishDefence(save: SaveState, world: World, now: number): Outcome {
  const score = scoreOf(world)
  const held = score.stars === 0
  const out = empty(held ? 'The hold stands' : 'The hold was raided')
  out.won = held
  out.stars = score.stars
  out.destruction = score.destruction
  const loss = defenceLosses(save, world)
  save.resources.stone -= loss.stone
  save.resources.ember -= loss.ember
  const reward = held ? defenceReward(save) : 0
  const paid = { stone: addResource(save, 'stone', reward), ember: addResource(save, 'ember', reward) }
  if (held) out.reward = paid
  out.stone = paid.stone - loss.stone
  out.ember = paid.ember - loss.ember
  out.overflow = Math.max(0, reward * 2 - paid.stone - paid.ember)
  if (world.hero) {
    out.xp = Math.round((8 + world.kills * 2) * 1.4 ** (hallLevel(save) - 1))
    out.levels = gainXp(save, out.xp)
  }
  save.threat = held ? save.threat + 1 : Math.max(0, save.threat - 1)
  save.nextAttack = ATTACK_EVERY
  save.stats.defencesPlayed++
  if (held) save.stats.defencesHeld++
  out.report = report(save, {
    type: 'defence', title: 'Raiders at the walls', stars: score.stars, destruction: score.destruction, stone: out.stone, ember: out.ember,
    heroPresent: !!world.hero, ...(held && { reward: paid }),
  }, now)
  return out
}

/** Plays a whole attack without the hero. The layout, the towers and the garrison decide it. */
export function simulateDefence(save: SaveState, seed: number): World {
  const world = createDefence(save, seed, false)
  const input = idleInput()
  while (!world.outcome) step(world, input, STEP * 2)
  return world
}

export interface Absence { seconds: number; built: number; trained: number; attack: Outcome | null }

/** Applies the time the game was closed: work, training, collectors, and at most one attack. */
export function applyAbsence(save: SaveState, now: number, seed = newSeed()): Absence {
  // A clock set back must not undo or repeat anything.
  const seconds = Math.max(0, (now - save.savedAt) / 1000)
  let attack: Outcome | null = null
  let progress = { built: 0, trained: 0 }
  const run = (s: number) => {
    const p = advance(save, s)
    progress = { built: progress.built + p.built.length, trained: progress.trained + p.trained }
  }
  if (attacksEnabled(save) && save.nextAttack <= seconds) {
    // Build and train up to the moment the raiders came, fight, then go on.
    const until = Math.max(0, save.nextAttack)
    run(until)
    attack = finishDefence(save, simulateDefence(save, seed), save.savedAt + until * 1000)
    run(seconds - until)
    save.nextAttack = Math.max(SHIELD, save.nextAttack)
  } else run(seconds)
  save.savedAt = now
  return { seconds, built: progress.built, trained: progress.trained, attack }
}
