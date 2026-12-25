import type { Building, BuildingKind, SaveState, TroopKind } from './types'
import { TROOP_KINDS } from './units'

export const SAVE_VERSION = 3
const FIRST_ATTACK = 300
export const CAMPAIGN_SIZE = 10

const zeroTroops = (value = 0) => Object.fromEntries(TROOP_KINDS.map((k) => [k, value])) as Record<TroopKind, number>

export function newGame(now: number, seed = 1): SaveState {
  const buildings: Building[] = []
  const add = (kind: BuildingKind, x: number, y: number, stored = 0) =>
    buildings.push({ id: buildings.length + 1, kind, level: 1, x, y, work: null, stored })
  add('hall', 11, 11)
  add('quarry', 6, 9, 300)
  add('emberwell', 17, 9, 300)
  add('hut', 12, 17)
  return {
    version: SAVE_VERSION,
    savedAt: now,
    resources: { stone: 900, ember: 600 },
    sigils: 0,
    ores: { bogiron: 0, kilnbronze: 0, rimesteel: 0, duskglass: 0, lanternsteel: 0 },
    buildings,
    nextId: buildings.length + 1,
    army: zeroTroops(),
    marching: zeroTroops(),
    training: [],
    troopLevels: zeroTroops(1),
    hero: {
      xp: 0,
      level: 1,
      bag: [
        { id: 'start-blade', base: 'sword', slot: 'blade', rarity: 'plain', power: 1, tier: 1, perks: [] },
        { id: 'start-bow', base: 'shortbow', slot: 'bow', rarity: 'plain', power: 1, tier: 1, perks: [] },
        { id: 'start-armour', base: 'leather', slot: 'armour', rarity: 'plain', power: 1, tier: 1, perks: [] },
      ],
      equipped: { blade: 'start-blade', bow: 'start-bow', armour: 'start-armour', relic: null },
    },
    dungeons: { mosscrypt: 0, embermine: 0, rimevault: 0, umbralkeep: 0 },
    campaign: Array.from({ length: CAMPAIGN_SIZE }, () => 0),
    scoutSeed: seed,
    nextAttack: FIRST_ATTACK,
    threat: 0,
    reports: [],
    goal: 0,
    introSeen: false,
    stats: { collected: 0, dungeonsCleared: 0, raidsWon: 0, defencesPlayed: 0, defencesHeld: 0, itemsEquipped: 0, crafted: 0, raised: 0, troopsTrained: 0 },
    settings: { master: 0.7, music: 0.5, shake: true, shadows: true, glow: true, mist: true, auto: false },
  }
}
