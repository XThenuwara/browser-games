import { createContext, useContext, useSyncExternalStore } from 'react'
import type { Game } from '../game'

export const GameContext = createContext<Game | null>(null)

/** The game, with a new render whenever it reports a change. */
export function useGame(): Game {
  const game = useContext(GameContext)
  if (!game) throw new Error('useGame needs a GameContext')
  useSyncExternalStore(game.subscribe, game.getVersion)
  return game
}
