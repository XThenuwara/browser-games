import type { Route } from './land'

/** Those who need help along the way. Stopping costs strength; some have a fish that could be taken instead. */
export type SoulId = 'chick' | 'rope' | 'seal' | 'petrel' | 'skua' | 'old' | 'walker'
export type SoulState = 'waiting' | 'helped' | 'passed' | 'robbed'
export type Soul = { id: SoulId; e: number; n: number; state: SoulState; via?: Route }

/** via: only met on that way. */
type About = { n: number; via?: Route; name: string; plight: string; help: string; cost: number; thanks: string; take?: { label: string; gain: number; after: string } }
export const SOULS: Record<SoulId, About> = {
  chick: { n: 46, name: 'The lost chick', plight: 'A chick, far from the camp. It has no idea where it is.', help: 'Show it the way home', cost: 6, thanks: 'It runs off along your footprints, back to the camp.' },
  rope: {
    n: 90, name: 'The one in the rope', plight: 'Caught in an old rope, just out of reach of its catch.', help: 'Bite through the rope', cost: 7, thanks: 'The rope gives. It shakes itself and looks at you for a long time.',
    take: { label: 'Take its catch', gain: 18, after: 'It watches you eat.' },
  },
  seal: { n: 302, via: 'lake', name: 'The seal pup', plight: 'A seal pup. Its breathing hole has frozen over.', help: 'Break the ice', cost: 9, thanks: 'Dark water. The pup is gone with hardly a splash.' },
  petrel: { n: 306, via: 'ridge', name: 'The snow petrel', plight: 'A snow petrel, pinned under a slab of ice at the edge.', help: 'Push the slab away', cost: 9, thanks: 'It hops twice, spreads its wings and lets the wind take it.' },
  skua: { n: 452, name: 'The skua', plight: 'A skua with a hurt wing, out in the wind. Skuas eat penguin eggs.', help: 'Shield it from the wind', cost: 8, thanks: 'It waits for a lull, then lifts off without a sound.' },
  old: {
    n: 498, name: 'The old penguin', plight: 'An old penguin, too tired to open its last fish.', help: 'Stay and feed it', cost: 9, thanks: 'It eats slowly. Then it gets up.',
    take: { label: 'Take the fish', gain: 22, after: 'It does not even try to stop you.' },
  },
  walker: {
    n: 802, name: 'The other walker', plight: 'Someone else who went the wrong way. It has stopped walking.', help: 'Get it back on its feet', cost: 12, thanks: 'It stands. It looks at the mountains, then at you.',
    take: { label: 'Take its fish', gain: 22, after: 'The snow is already covering it.' },
  },
}
export const SOUL_IDS = Object.keys(SOULS) as SoulId[]

const WORTH = { waiting: 0, helped: 2, passed: -1, robbed: -3 }
export const honour = (souls: Soul[]) => souls.reduce((sum, s) => sum + WORTH[s.state], 0)
/** Those who live on the chosen way. */
export const alongWay = (souls: Soul[], routes: Route[]) => souls.filter((s) => !s.via || routes.includes(s.via))
