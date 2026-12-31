import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { CARD, Game } from '../game'
import { ENDINGS } from '../rules/journal'
import { FORKS, type Route } from '../rules/land'
import { alongWay, SOULS, type SoulState } from '../rules/souls'
import { KM, TREK } from '../rules/track'
import { canAct, forkAt, FULL, gain, kmWalked, price, RESTED, STAMPS, type Ending } from '../rules/world'
import './penguin.css'

export default function WrongWayPenguin() {
  const host = useRef<HTMLDivElement>(null)
  const [game, setGame] = useState<Game | null>(null)
  const [problem, setProblem] = useState(false)
  useEffect(() => {
    const title = document.title
    document.title = 'Wrong Way, Penguin'
    let made: Game | null = null
    try {
      made = new Game(host.current!)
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
    <main className="wp fixed inset-0 overflow-clip bg-[#c9d5df]">
      <div ref={host} className="absolute inset-0 touch-none" />
      {problem && (
        <div className="absolute inset-0 grid place-items-center p-6">
          <div className="wp-panel max-w-md p-6">
            <h1 className="text-xl font-semibold">The game could not start</h1>
            <p className="mt-2">It needs WebGL 2 for its 3D view. Turn on hardware acceleration in your browser or try another one.</p>
            <a href="#/" className="wp-button mt-4">
              Back to all games
            </a>
          </div>
        </div>
      )}
      {game && <Hud game={game} />}
    </main>
  )
}

/** Also on F. An iPhone cannot do it, so there is no button there. */
function FullScreen() {
  const [on, setOn] = useState(() => !!document.fullscreenElement)
  useEffect(() => {
    const change = () => setOn(!!document.fullscreenElement)
    const key = (e: KeyboardEvent) => {
      if (e.code === 'KeyF' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) toggleFullScreen()
    }
    document.addEventListener('fullscreenchange', change)
    window.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('fullscreenchange', change)
      window.removeEventListener('keydown', key)
      // The list of games has no button to get out of it again.
      if (document.fullscreenElement) toggleFullScreen()
    }
  }, [])
  if (!document.fullscreenEnabled) return null
  const name = on ? 'Leave full screen' : 'Full screen'
  return (
    <button type="button" aria-label={name} title={`${name} (F)`} className="wp-button wp-square pointer-events-auto" onClick={toggleFullScreen}>
      <svg aria-hidden viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d={on ? 'M8 3v5H3M12 3v5h5M8 17v-5H3M12 17v-5h5' : 'M3 8V3h5M17 8V3h-5M3 12v5h5M17 12v5h-5'} />
      </svg>
    </button>
  )
}
function toggleFullScreen() {
  if (!document.fullscreenEnabled) return
  // A browser may refuse. Then the game just stays as it is.
  void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})
}

function Hud({ game }: { game: Game }) {
  useSyncExternalStore(game.subscribe, game.snapshot)
  const w = game.world
  return (
    <div className="wp-screen pointer-events-none absolute inset-0 isolate flex flex-col">
      {w.phase === 'crossing' && <div aria-hidden className="wp-daze absolute inset-0 -z-10" style={{ opacity: w.daze }} />}
      <header className="flex items-start justify-between gap-3">
        <a href="#/" className="wp-button pointer-events-auto text-sm">
          All games
        </a>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="wp-button pointer-events-auto text-sm" onClick={() => game.toggleSound()}>
            Sound {game.journal.muted ? 'off' : 'on'}
          </button>
          <FullScreen />
          {game.playing && (
            <button type="button" className="wp-button pointer-events-auto text-sm" onClick={() => game.pause(true)}>
              Pause
            </button>
          )}
        </div>
      </header>
      {w.phase === 'trek' && <Meters game={game} />}
      <p aria-live="polite" className={game.caption && !game.paused && !w.near ? 'wp-panel mx-auto mt-3 max-w-md px-4 py-2 text-center' : 'sr-only'}>
        {/* Whoever cannot see the panel hears who is there. */}
        {w.near && !w.stamps ? SOULS[w.near.id].plight : <Caption text={game.caption} />}
      </p>
      {w.phase === 'choice' && <Choice game={game} />}
      {w.near && !game.paused && <Meeting game={game} />}
      {forkAt(w) && !game.paused && <Crossroads game={game} />}
      {game.playing && !game.paused && !forkAt(w) && <Pads game={game} slide={w.phase === 'trek'} />}
      {game.paused && (
        <Card title="Paused">
          {game.interrupted && <p className="mt-2">The graphics were interrupted. The picture should come back by itself. If it does not, reload the page.</p>}
          {/* Above the reading, or a phone on its side would hide them. */}
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className="wp-button wp-main" disabled={game.interrupted} onClick={() => game.pause(false)}>
              Walk on
            </button>
            {game.interrupted && (
              <button type="button" className="wp-button" onClick={() => window.location.reload()}>
                Reload the page
              </button>
            )}
            <button type="button" className="wp-button" disabled={game.interrupted} onClick={() => game.again()}>
              Back to the choice
            </button>
          </div>
          <p className="wp-key mt-4 text-[var(--wp-soft)]">Steer with the left and right arrows or A and D. Hold Space to slide on your belly. H lets Bugle blow his horn, which shows hollow ice and brings down loose ice. When somebody needs help, E helps and Q takes. {document.fullscreenEnabled && 'F fills the screen.'}</p>
          <p className="wp-touch mt-2 text-[var(--wp-soft)]">Steer with the two arrows. Hold Slide to slide on your belly. Honk lets Bugle blow his horn, which shows hollow ice and brings down loose ice.</p>
          <p className="mt-2 text-[var(--wp-soft)]">Fish give you strength. How you treat those you meet will be remembered.</p>
          {w.phase === 'trek' && (
            <p className="mt-2 text-[var(--wp-soft)]">
              {game.walkKept ? `You can leave and go on later from the start of this stretch, at kilometre ${markKm(w)}.` : 'This browser does not keep the walk. Leaving ends it here.'}
              <Met game={game} />
            </p>
          )}
        </Card>
      )}
      {(w.ending === 'kind' || w.ending === 'cold') && w.since < CARD && <LastScene game={game} kind={w.ending === 'kind'} />}
      {w.ending && (w.since >= CARD || !['kind', 'cold'].includes(w.ending)) && <End key={w.ending} game={game} ending={w.ending} />}
    </div>
  )
}

/** The key is named only where there is a keyboard. A touch screen has a button for it. */
function Caption({ text }: { text: string }) {
  const [before, after] = text.split(' (H)')
  return after === undefined ? text : <>{before}<span className="wp-key"> (H)</span>{after}</>
}

const markKm = (w: { mark: number }) => Math.floor((w.mark / TREK) * KM)

/** What will be remembered so far. */
function Met({ game }: { game: Game }) {
  const met = alongWay(game.world.track.souls, game.world.routes)
  const many = (state: SoulState) => met.filter((s) => s.state === state).length
  const parts = [[many('helped'), 'helped'], [many('passed'), 'walked past'], [many('robbed'), 'took from']].filter(([n]) => n)
  return parts.length ? <span className="mt-2 block">So far you {parts.map(([n, did]) => `${did} ${n}`).join(', ')}.</span> : null
}

function Meters({ game }: { game: Game }) {
  const w = game.world
  const left = Math.ceil(KM - kmWalked(w))
  // The sea gives more than the usual full strength.
  const strength = Math.ceil(w.strength)
  const most = Math.max(FULL, strength)
  return (
    <div className="wp-panel wp-meters mx-auto mt-2 w-full max-w-xs px-4 py-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-xl font-semibold">{left} km</span>
        <span className="text-sm text-[var(--wp-soft)]">to the mountains</span>
      </div>
      <div className="mt-2 flex items-center gap-3 text-sm">
        <span id="wp-strength">Strength</span>
        <meter aria-labelledby="wp-strength" min={0} max={most} value={strength} className="sr-only" />
        <div aria-hidden className="h-2.5 grow overflow-hidden rounded-full bg-[#35556f]">
          <div className="h-full rounded-full" style={{ width: `${(strength / most) * 100}%`, background: strength < 25 ? '#ff6b57' : 'var(--wp-orange)' }} />
        </div>
        <span aria-hidden className="min-w-7 text-right">{strength}</span>
      </div>
    </div>
  )
}

const WAYS: Record<Route, { name: string; text: string }> = {
  lake: { name: 'Over the lake', text: 'Flat, but the ice is cracked and thin. Something calls out there. Red flags.' },
  ridge: { name: 'Along the ridge', text: 'High above the lake. Narrow, windy, and a long view. Blue flags.' },
  slope: { name: 'Down the slope', text: 'Fast and open, and it creaks. Red flags.' },
  gorge: { name: 'Through the gorge', text: 'Out of the wind, between walls of loose ice. Yellow flags.' },
}

function Crossroads({ game }: { game: Game }) {
  const fork = forkAt(game.world)!
  const head = useRef<HTMLHeadingElement>(null)
  useEffect(() => head.current?.focus(), [])
  return (
    <section aria-label="The trail splits" className="pointer-events-auto mt-auto">
      <h2 ref={head} tabIndex={-1} className="wp-panel mx-auto mb-3 w-fit px-5 py-2 text-center text-xl font-semibold">
        The trail splits
      </h2>
      <div className="mx-auto grid w-full max-w-4xl grid-cols-2 gap-3 sm:gap-24">
        {(['left', 'right'] as const).map((side) => (
          <button key={side} type="button" className="wp-button wp-main flex flex-col px-4 py-3 text-center text-lg" onClick={() => game.choosePath(side)}>
            <span className="mx-auto">
              {side === 'left' && <span aria-hidden>{'←\u00a0'}</span>}
              {WAYS[fork[side]].name}
              {side === 'right' && <span aria-hidden>{'\u00a0→'}</span>}
            </span>
            <span className="mt-1 block text-sm font-normal text-balance">{WAYS[fork[side]].text}</span>
          </button>
        ))}
      </div>
    </section>
  )
}

function Meeting({ game }: { game: Game }) {
  const { near, stamps } = game.world
  const about = SOULS[near!.id]
  const ready = canAct(game.world)
  if (stamps > 0) {
    return (
      <section aria-label={about.name} className="wp-panel pointer-events-auto mx-auto mt-3 w-full max-w-md p-4 text-center">
        <p>Jump on it until it breaks.</p>
        <button type="button" className="wp-button wp-main mt-3" onClick={() => game.help()}>
          <span className="wp-key">E: </span>Stamp
        </button>
        <button type="button" className="wp-button mt-3 ml-2" onClick={() => game.stopStamping()}>
          <span className="wp-key">Q: </span>Leave it
        </button>
        <progress className="sr-only" aria-label="Broken" max={STAMPS} value={STAMPS - stamps} />
        <div aria-hidden className="mx-auto mt-3 flex max-w-48 gap-1.5">
          {Array.from({ length: STAMPS }, (_, i) => (
            <span key={i} className={`h-2 grow rounded-full ${i < STAMPS - stamps ? 'bg-[var(--wp-orange)]' : 'bg-[#35556f]'}`} />
          ))}
        </div>
      </section>
    )
  }
  return (
    <section aria-label={about.name} className="wp-panel pointer-events-auto mx-auto mt-3 w-full max-w-md p-4 text-center">
      <p aria-hidden>{about.plight}</p>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <button type="button" className="wp-button wp-main" disabled={!ready} onClick={() => game.help()}>
          {about.help}
          <span className="block text-sm font-normal"><span className="wp-key">E, </span>costs {price(game.world, near!)} strength</span>
        </button>
        {about.take && (
          <button type="button" className="wp-button" disabled={!ready} onClick={() => game.take()}>
            {about.take.label}
            <span className="block text-sm font-normal"><span className="wp-key">Q, </span>gives {gain(game.world, near!)} strength</span>
          </button>
        )}
      </div>
    </section>
  )
}

const KIND = ['The mountains.', 'You sit down to watch the sun come up.', 'Behind you, footsteps.', 'Everyone you stopped for has come.']
const COLD = ['The mountains.', 'The wind has already filled your footprints.', 'Bugle looks at you for a while. Then he turns back.', 'Nobody comes.']

/** Black bars and a few words; the picture does the rest. */
function LastScene({ game, kind }: { game: Game; kind: boolean }) {
  const line = (kind ? KIND : COLD)[Math.min(3, Math.floor(game.world.since / 4.6))]
  return (
    <>
      <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-[11%] bg-black" />
      <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-[16%] bg-black" />
      <div className="mt-auto flex h-[13vh] items-center justify-between gap-4">
        <p aria-live="polite" className="mx-auto text-center text-lg text-balance">
          {line}
        </p>
        <button type="button" className="wp-button pointer-events-auto text-sm" onClick={() => game.skip()}>
          Skip
        </button>
      </div>
    </>
  )
}

const DID = { helped: 'You stopped', passed: 'You walked past', waiting: 'You walked past', robbed: 'You took its fish' }

function Choice({ game }: { game: Game }) {
  const { found, bestKm } = game.journal
  const { walk } = game
  return (
    <>
      <div className="wp-panel mx-auto mt-4 max-w-lg px-6 py-4 text-center">
        <h1 className="text-3xl font-semibold text-balance">Wrong Way, Penguin</h1>
        <p className="wp-roomy mt-2 text-balance text-[var(--wp-soft)]">Halfway across the ice you stop. The others walk on. Where do you go?</p>
      </div>
      <div className={`mx-auto mt-auto grid w-full max-w-4xl grid-cols-2 items-end gap-3 ${walk ? 'sm:grid-cols-3 sm:gap-6' : 'sm:gap-40'}`}>
        <button type="button" className="wp-button wp-main pointer-events-auto py-4 text-lg" onClick={() => game.choose('sea')}>
          <span aria-hidden>{'←\u00a0'}</span>Go back fishing
          <span className="block text-sm font-normal">To the open water</span>
        </button>
        {walk && (
          <button type="button" className="wp-button pointer-events-auto order-first col-span-2 py-4 text-lg sm:order-none sm:col-span-1" onClick={() => game.resume()}>
            Go on with your walk
            <span className="block text-sm font-normal">From kilometre {markKm(walk)}. A new walk replaces it</span>
          </button>
        )}
        <button type="button" className="wp-button wp-main pointer-events-auto py-4 text-lg" onClick={() => game.choose('camp')}>
          Go to the camp<span aria-hidden>{'\u00a0→'}</span>
          <span className="block text-sm font-normal">Home to the colony</span>
        </button>
      </div>
      {(found.length > 0 || bestKm >= 1) && (
        <p className="wp-panel mx-auto mt-3 px-4 py-1.5 text-sm">
          Endings found: {found.length} of {ENDINGS.length}
          {found.length > 0 && ` (${found.map((e) => END[e].title).join(', ')})`}
          {bestKm >= 1 && `. Furthest walk: ${Math.floor(bestKm)} km`}
          <Forget game={game} />
        </p>
      )}
    </>
  )
}

/** Asks once, because it cannot be undone. */
function Forget({ game }: { game: Game }) {
  const [sure, setSure] = useState(false)
  const small = 'pointer-events-auto ml-2 cursor-pointer px-1 py-1 underline'
  if (!sure) return <button type="button" className={small} onClick={() => setSure(true)}>Forget them</button>
  return (
    <>
      <button type="button" className={small} onClick={() => game.forget()}>Yes, forget for good</button>
      <button type="button" className={small} onClick={() => setSure(false)}>Keep them</button>
    </>
  )
}

function Pads({ game, slide }: { game: Game; slide: boolean }) {
  const pad = (what: 'left' | 'right' | 'slide', label: string, sign: string) => (
    <button
      type="button"
      aria-label={label}
      className="wp-pad pointer-events-auto"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture?.(e.pointerId)
        game.hold(what, true)
      }}
      onPointerUp={() => game.hold(what, false)}
      onPointerCancel={() => game.hold(what, false)}
      onLostPointerCapture={() => game.hold(what, false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {sign}
    </button>
  )
  return (
    <div className="wp-touch mt-auto flex items-end justify-between">
      <div className="flex gap-3">
        {pad('left', 'Steer left', '←')}
        {pad('right', 'Steer right', '→')}
      </div>
      {slide && (
        <div className="flex gap-3">
          <button type="button" className="wp-pad pointer-events-auto" disabled={!game.canHonk} onClick={() => game.honk()}>
            Honk
          </button>
          {pad('slide', 'Hold to slide', 'Slide')}
        </div>
      )}
    </div>
  )
}

const END: Record<Ending, { title: string; text: string }> = {
  sea: { title: 'Back to the fish', text: 'You shook it off and followed the others into the water. The fish are good. The mountains are still there.' },
  camp: { title: 'Home at the camp', text: 'You shook it off and squeezed in among the others. It is loud and warm. The mountains are still there.' },
  kind: { title: 'Not alone', text: 'It went seventy kilometres the wrong way and stopped for those it met. It fell asleep in the sun, with company.' },
  cold: { title: 'Alone', text: 'It went seventy kilometres the wrong way and left the others where they were. By morning the snow had closed over it.' },
  snow: { title: 'You lie down in the snow', text: '' },
}

/** The card says what the walk was, not only which of the two endings it is. */
function endText(game: Game, ending: Ending) {
  const w = game.world
  const met = alongWay(w.track.souls, w.routes)
  const helped = met.filter((s) => s.state === 'helped').length
  if (ending === 'kind' && helped < met.length) return 'It went seventy kilometres the wrong way and stopped for more of them than it left behind. It fell asleep in the sun, with company.'
  if (ending === 'cold' && helped) return 'It went seventy kilometres the wrong way. It did stop now and then, but not often enough. By morning the snow had closed over it.'
  if (ending !== 'snow') return END[ending].text
  const km = Math.floor(kmWalked(w))
  const from = markKm(w)
  const anew = w.routes.some((_, i) => FORKS[i]!.n > w.mark)
  return `${km} km behind you, ${KM - km} to go. The mountains have not moved. Getting up takes you back to ${from ? `kilometre ${from}` : 'the start'}, with ${RESTED} strength${anew ? ' and another choice of ways' : ''}.`
}
const GIFT = { sea: 'With a full belly: 30 more strength', camp: 'Warmed up: the cold takes less' }

function End({ game, ending }: { game: Game; ending: Ending }) {
  const { title } = END[ending]
  return (
    <Card title={title} low aside={ending === 'kind' || ending === 'cold'}>
      <p className="mt-2 text-[var(--wp-soft)]">{endText(game, ending)}</p>
      {(ending === 'kind' || ending === 'cold') && (
        <dl className="mt-3 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
          {alongWay(game.world.track.souls, game.world.routes).map((s) => (
            <div key={s.id} className="contents">
              <dt>{SOULS[s.id].name}</dt>
              <dd className={s.state === 'helped' ? 'text-[var(--wp-orange)]' : 'text-[var(--wp-soft)]'}>{DID[s.state]}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="mt-3 text-sm">
        Endings found: {game.journal.found.length} of {ENDINGS.length}
        {!game.kept && '. This browser does not keep them, so they are gone when you close the page.'}
      </p>
      <div className="wp-foot mt-4 flex flex-wrap gap-2">
        {ending === 'snow' && (
          <button type="button" className="wp-button wp-main" onClick={() => game.getUp()}>
            Get up again
          </button>
        )}
        {(ending === 'sea' || ending === 'camp') && (
          <button type="button" className="wp-button wp-main" onClick={() => game.leave()}>
            Go to the mountains anyway
            <span className="block text-sm font-normal">{GIFT[ending]}</span>
          </button>
        )}
        <button type="button" className={ending === 'kind' || ending === 'cold' ? 'wp-button wp-main' : 'wp-button'} onClick={() => game.again()}>
          Back to the choice
        </button>
      </div>
    </Card>
  )
}

/** Takes the focus with its title, not with a button: whoever still holds Space must not press one. */
function Card({ title, low, aside, children }: { title: string; low?: boolean; aside?: boolean; children: ReactNode }) {
  const head = useRef<HTMLHeadingElement>(null)
  useEffect(() => head.current?.focus(), [])
  return (
    <section aria-label={title} className={`wp-panel pointer-events-auto min-h-0 w-full overflow-y-auto p-6 ${aside ? 'mx-auto max-w-md sm:mr-0 sm:max-w-xs' : 'mx-auto max-w-md'} ${low ? 'mt-auto' : 'my-auto'}`}>
      <h2 ref={head} tabIndex={-1} className="text-2xl font-semibold text-balance">
        {title}
      </h2>
      {children}
    </section>
  )
}
