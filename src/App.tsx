import { Component, lazy, Suspense, useSyncExternalStore, type ReactNode } from 'react'
import { LEAVE } from './leave'

const Lanternhold = lazy(() => import('./games/lanternhold/ui/Lanternhold'))
const WrongWayPenguin = lazy(() => import('./games/wrong-way-penguin/ui/WrongWayPenguin'))

/** The address after # picks a game of this app, so any static host and any base path works. */
const GAMES = [
  {
    path: '#/lanternhold',
    name: 'Lanternhold',
    text: 'Fight through four wilds, bring the loot home, build a hold that survives the night, and raid the camps that covet it.',
    needs: 'Keyboard and mouse, or a touch screen',
  },
  {
    path: '#/wrong-way-penguin',
    name: 'Wrong Way, Penguin',
    text: 'Go back fishing or home to the camp? Halfway across the ice a penguin loses its way and sets off for the mountains, 70 km inland.',
    needs: 'Keyboard, or a touch screen',
  },
  {
    // A page of its own, not part of this app.
    path: `${import.meta.env.BASE_URL}falldown/index.html`,
    name: 'Falldown',
    text: 'Drive a robo cart that turns into a boat, a drone and a jet down a giant spiral trail in the sky. Help the people on the road or rob them: it decides how the journey ends.',
    needs: 'Keyboard and mouse, or a touch screen. Needs a connection to start',
  },
]

const watch = (fn: () => void) => {
  let shown = window.location.hash
  const change = () => {
    if (window.location.hash === shown) return
    // The Back button cannot be stopped, but a game in the middle of something can be put back on screen.
    if (window.dispatchEvent(new Event(LEAVE, { cancelable: true }))) {
      shown = window.location.hash
      fn()
    } else window.location.hash = shown
  }
  window.addEventListener('hashchange', change)
  return () => window.removeEventListener('hashchange', change)
}

/** A game that cannot be loaded, for example without a connection, must not leave the page blank. */
class Loaded extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  override render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" className="grid h-full place-content-center justify-items-center gap-4 bg-[#14111a] p-6 text-center text-[#f1e6cf]">
        <p>The game could not be loaded. Check your connection and try again.</p>
        <button type="button" className="cursor-pointer rounded-md bg-[#b5641f] px-4 py-2 font-semibold" onClick={() => window.location.reload()}>
          Load again
        </button>
        <a href="#/" className="underline">Back to all games</a>
      </div>
    )
  }
}

export function App() {
  const hash = useSyncExternalStore(watch, () => window.location.hash)
  if (hash === '#/lanternhold') {
    return (
      <Loaded>
        <Suspense fallback={<output className="grid h-full place-items-center bg-[#14111a] text-[#e8dcc4]">Lighting the lanterns...</output>}>
          <Lanternhold />
        </Suspense>
      </Loaded>
    )
  }
  if (hash === '#/wrong-way-penguin') {
    return (
      <Loaded>
        <Suspense fallback={<output className="grid h-full place-items-center bg-[#c9d5df] text-[#10263a]">Crossing the ice...</output>}>
          <WrongWayPenguin />
        </Suspense>
      </Loaded>
    )
  }
  return (
    <main className="min-h-full bg-stone-100 px-6 py-16 text-stone-900 dark:bg-stone-950 dark:text-stone-100">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-3xl font-semibold">Rainy Day Games</h1>
        <p className="mt-2 text-stone-600 dark:text-stone-400">Small games that run in your browser. No sign-up and nothing to install.</p>
        <ul className="mt-10 grid gap-4">
          {GAMES.map((g) => (
            <li key={g.path}>
              <a href={g.path} className="block rounded-md bg-[#1d1825] p-6 text-[#f1e6cf] outline-offset-4 hover:bg-[#28212f]">
                <span className="block text-xl font-semibold text-[#ffc860]">{g.name}</span>
                <span className="mt-2 block text-[#cdbfa6]">{g.text}</span>
                <span className="mt-4 block text-sm text-[#cdbfa6]">{g.needs}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </main>
  )
}
