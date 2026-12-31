import { Component, lazy, Suspense, useSyncExternalStore, type ReactNode } from 'react'
import { GameList } from './GameList'
import { LEAVE } from './leave'

const Lanternhold = lazy(() => import('./games/lanternhold/ui/Lanternhold'))
const WrongWayPenguin = lazy(() => import('./games/wrong-way-penguin/ui/WrongWayPenguin'))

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
  return <GameList />
}
