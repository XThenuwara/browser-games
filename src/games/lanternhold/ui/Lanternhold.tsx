import { Component, useEffect, useRef, useState, type ContextType, type ReactNode } from 'react'
import { Game } from '../game'
import { raidersNear } from '../rules/campaign'
import { BattleHud } from './BattleHud'
import { GameContext, useGame } from './context'
import { ConflictDialog, Intro, NewerDialog, OutcomeDialog, PauseMenu, WelcomeDialog } from './Dialogs'
import { HoldHud } from './HoldHud'
import { Button, download, Twice } from './kit'
import './lanternhold.css'

export default function Lanternhold() {
  const host = useRef<HTMLDivElement>(null)
  const floats = useRef<HTMLDivElement>(null)
  const [game, setGame] = useState<Game | null>(null)
  const [problem, setProblem] = useState(false)
  useEffect(() => {
    const title = document.title
    document.title = 'Lanternhold'
    let made: Game | null = null
    try {
      made = new Game(host.current!, floats.current!)
      // The game needs the mounted element, so it cannot exist before this effect.
      // oxlint-disable-next-line react/set-state-in-effect
      setGame(made)
    } catch (error) {
      console.error(error)
      setProblem(true)
    }
    return () => {
      document.title = title
      made?.dispose()
    }
  }, [])
  return (
    <main className="lh fixed inset-0 overflow-clip bg-[#181410]">
      <div ref={host} className="absolute inset-0 touch-none" />
      <div ref={floats} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden" />
      {problem && (
        <div className="absolute inset-0 grid place-items-center p-6">
          <div className="lh-panel max-w-md p-6">
            <h1 className="text-xl font-semibold text-[var(--lh-gold)]">The game could not start</h1>
            <p className="mt-2">It needs WebGL 2 for its 3D view. Turn on hardware acceleration in your browser or try another one.</p>
            <a href="#/" className="lh-button mt-4 inline-block">
              Back
            </a>
          </div>
        </div>
      )}
      {game && (
        <GameContext value={game}>
          <Net>
            <Hud />
          </Net>
        </GameContext>
      )}
    </main>
  )
}

/** Says what to do when drawing the screen fails, instead of leaving it empty. */
class Net extends Component<{ children: ReactNode }, { broken: boolean }> {
  static override contextType = GameContext
  declare context: ContextType<typeof GameContext>
  override state = { broken: false }
  static getDerivedStateFromError() {
    return { broken: true }
  }
  override componentDidCatch(error: Error) {
    this.context?.fail(error)
  }
  override render() {
    if (!this.state.broken) return this.props.children
    const game = this.context
    return (
      <div className="absolute inset-0 grid place-items-center overflow-y-auto p-6" role="alert">
        <div className="lh-panel max-w-md p-6">
          <h1 className="text-xl font-semibold text-[var(--lh-gold)]">Something went wrong</h1>
          <p className="mt-2">{game?.storageBroken ? 'This browser does not let the game save. Save your hold to a file before you load the page again.' : 'Your hold is saved in this browser. Loading the page again usually helps.'}</p>
          <p hidden={game?.storageBroken} className="mt-2 text-sm text-[var(--lh-soft)]">If it does not, keep your hold as a file and start a new one. The pause menu can bring the old one back.</p>
          <div className="pointer-events-auto mt-4 flex flex-wrap gap-2">
            <Button main={!game?.storageBroken} onClick={() => window.location.reload()}>
              Load again
            </Button>
            {game && <Button main={game.storageBroken} onClick={() => download(game.exportSave())}>Save to a file</Button>}
            {game && !game.storageBroken && <Twice ask="Really start again?" onConfirm={() => game.startOver()}>Start a new hold</Twice>}
          </div>
        </div>
      </div>
    )
  }
}

function Hud() {
  const game = useGame()
  // Handed to the net above, which knows what to say.
  if (game.crash) throw game.crash
  const warned = raidersNear(game.save)
  return (
    <div className="pointer-events-none absolute inset-0 isolate">
      {game.battle ? <BattleHud battle={game.battle} /> : <HoldHud />}
      {/* On a phone an open panel or card fills the lower part, and its buttons are there. While placing, the building is in the middle and the raiders may be announced above it. */}
      <div role="log" aria-live="polite" className={`absolute left-(--lh-l) z-20 grid ${game.battle && game.touch ? 'lh-above' : game.battle ? 'bottom-32 max-2xl:bottom-56 max-sm:bottom-72 [@media(height<32rem)]:bottom-28' : game.placing ? `bottom-44 max-lg:bottom-56 max-sm:bottom-auto ${warned ? 'max-sm:top-48' : 'max-sm:top-32'}` : game.panel || game.selected !== null ? 'bottom-24 max-sm:top-(--lh-t) max-sm:bottom-auto' : 'bottom-24 max-sm:bottom-32'} w-80 max-w-[calc(100vw-2rem)] gap-2`}>
        {game.toasts.map((t) => (
          <p key={t.id} className={`lh-chip px-3 py-2 text-sm ${t.tone === 'good' ? 'border-[#7ae088]!' : t.tone === 'bad' ? 'border-[#ff7a6a]!' : ''}`}>
            {t.text}
          </p>
        ))}
      </div>
      {game.newer ? <NewerDialog /> : game.conflict ? <ConflictDialog /> : game.introOpen ? <Intro /> : game.outcome ? <OutcomeDialog /> : game.welcome ? <WelcomeDialog /> : game.paused ? <PauseMenu /> : null}
    </div>
  )
}
