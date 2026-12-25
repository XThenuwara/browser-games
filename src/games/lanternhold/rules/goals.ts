import { countOf, hallLevel, levelOf } from './economy'
import { ORES } from './tiers'
import type { Cost, SaveState } from './types'

export interface Goal {
  text: string
  hint: string
  done: (s: SaveState) => boolean
  reward: Cost
}

/** The guided path through the first loop. Each goal opens the next. */
export const GOALS: Goal[] = [
  { text: 'Collect from your Quarry and Emberwell', hint: 'Pick the markers over the buildings, or press Collect.', done: (s) => s.stats.collected > 0, reward: { stone: 100 } },
  { text: 'Build an Arrow Tower', hint: 'Open Build, pick the tower and then a free spot near the hall.', done: (s) => countOf(s, 'arrow') > 0, reward: { ember: 100 } },
  { text: 'Clear the Mosswood at Dusk', hint: 'Open Wilds. The boss waits behind the last gate.', done: (s) => s.dungeons.mosscrypt > 0, reward: { ember: 200 } },
  { text: 'Equip something you found', hint: 'Open Hero and compare the items in your bag.', done: (s) => s.stats.itemsEquipped > 0, reward: { stone: 200 } },
  { text: 'Build a Workbench', hint: 'Foes in the wilds leave ore behind. The Workbench turns it into gear you choose.', done: (s) => levelOf(s, 'workbench') > 0, reward: { bogiron: 6 } },
  { text: 'Craft something at the Workbench', hint: 'Open Craft and pick a recipe. More Bogiron lies in the Mosswood.', done: (s) => s.stats.crafted > 0, reward: { ember: 200 } },
  { text: 'Build a Muster Camp and a Barracks', hint: 'Troops need a place to sleep and a place to train.', done: (s) => levelOf(s, 'camp') > 0 && levelOf(s, 'barracks') > 0, reward: { ember: 300 } },
  { text: 'Train 6 troops', hint: 'Open Army. Footmen in front, slingers behind.', done: (s) => s.stats.troopsTrained >= 6, reward: { ember: 150 } },
  { text: 'Win a star in a raid', hint: 'Open Raids. Pick a troop, then the ground where it should land, and fight beside it.', done: (s) => s.stats.raidsWon > 0, reward: { stone: 300 } },
  { text: 'Defend your hold', hint: 'Open Defence and light the beacon when your towers and walls are ready.', done: (s) => s.stats.defencesPlayed > 0, reward: { stone: 300, ember: 200 } },
  { text: 'Raise the Lantern Hall to level 2', hint: 'It costs a sigil. Bosses and raids give them. You may need a Stone Vault first.', done: (s) => hallLevel(s) >= 2, reward: { sigils: 1 } },
  { text: 'Raise a piece to Kilnbronze', hint: 'The next ore makes a piece stronger for good. It takes Workbench level 2 and ore from the Ember Canyon, or from the Mosswood at Midnight.', done: (s) => s.stats.raised > 0, reward: { kilnbronze: 6 } },
  { text: 'Build a Runeforge', hint: 'It raises the power of what you own and makes random runed gear.', done: (s) => levelOf(s, 'forge') > 0, reward: { ember: 400 } },
  { text: 'Clear the Ember Canyon', hint: 'Fusebugs explode. Keep your distance or roll away.', done: (s) => s.dungeons.embermine > 0, reward: { stone: 800 } },
  { text: 'Reach Lantern Hall level 3', hint: 'Bulwarks, magpies and the Rimefell come with it.', done: (s) => hallLevel(s) >= 3, reward: { sigils: 2 } },
  { text: 'Clear the Rimefell', hint: 'Kill hexlights first, they heal the others.', done: (s) => s.dungeons.rimevault > 0, reward: { ember: 3000 } },
  { text: 'Clear the Umbral Mire', hint: 'Needs Lantern Hall level 4.', done: (s) => s.dungeons.umbralkeep > 0, reward: { sigils: 4 } },
  { text: 'Take all three stars from the Crown of Cinders', hint: 'The last camp on the raid map.', done: (s) => s.campaign[9] === 3, reward: { sigils: 10 } },
]

/** Pays out every goal that is met and returns them. */
export function checkGoals(s: SaveState): Goal[] {
  const finished: Goal[] = []
  for (const goal of GOALS.slice(s.goal)) {
    if (!goal.done(s)) break
    // Paid in full even above the storage limit: a reward must not shrink because the vaults are full.
    s.resources.stone += goal.reward.stone ?? 0
    s.resources.ember += goal.reward.ember ?? 0
    s.sigils += goal.reward.sigils ?? 0
    for (const ore of ORES) s.ores[ore] += goal.reward[ore] ?? 0
    s.goal++
    finished.push(goal)
  }
  return finished
}
