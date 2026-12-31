import falldown from './thumbs/falldown.webp'
import lanternhold from './thumbs/lanternhold.webp'
import penguin from './thumbs/wrong-way-penguin.webp'

type Entry = { path: string; name: string; picture: string; begun: () => boolean; text: string; needs: string }

/** Storage can be switched off in the browser. The list then simply knows nothing. */
const read = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const has = (key: string) => read(key) !== null

/** Falldown saves from the first moment. It offers to go on only once something was found, and so does the list. */
const journey = () => {
  try {
    const s = JSON.parse(read('falldown.v2') ?? 'null')
    return !!s && (s.ch > 0 || !!s.got?.some(Boolean) || s.trail?.found > 0)
  } catch {
    return false
  }
}

/** The address after # picks a game of this app, so any static host and any base path works. */
const GAMES: Entry[] = [
  {
    path: '#/lanternhold',
    name: 'Lanternhold',
    picture: lanternhold,
    begun: () => has('rainy-day:lanternhold:save'),
    text: 'Fight through four wilds, bring the loot home, build a hold that survives the night, and raid the camps that covet it.',
    needs: 'Keyboard and mouse, or a touch screen',
  },
  {
    path: '#/wrong-way-penguin',
    name: 'Wrong Way, Penguin',
    picture: penguin,
    begun: () => has('wrong-way-penguin.walk'),
    text: 'Go back fishing or home to the camp? Halfway across the ice a penguin loses its way and sets off for the mountains, 70 km inland.',
    needs: 'Keyboard, or a touch screen',
  },
  {
    // A page of its own, not part of this app.
    path: `${import.meta.env.BASE_URL}falldown/index.html`,
    name: 'Falldown',
    picture: falldown,
    begun: () => journey(),
    text: 'Drive a robo cart that turns into a boat, a drone and a jet down a giant spiral trail in the sky. Help the people on the road or rob them: it decides how the journey ends.',
    needs: 'Keyboard and mouse, or a touch screen. Needs a connection to start',
  },
]

const LAST = 'rainy-day:last'
const remember = (name: string) => {
  try {
    localStorage.setItem(LAST, name)
  } catch {
    // Without storage the order just stays as it is.
  }
}

/** The game played last comes first and large. */
export function GameList() {
  const last = read(LAST)
  const games = [...GAMES].sort((a, b) => Number(b.name === last) - Number(a.name === last))
  return (
    <main className="rain relative isolate min-h-full bg-[#e6ecef] px-4 py-8 text-[#1c2430] sm:px-8 sm:py-8 dark:bg-[#111820] dark:text-[#eef1f0]">
      <div className="mx-auto max-w-6xl">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Rainy Day Games</h1>
        <p className="mt-2 text-lg text-pretty text-[#465361] dark:text-[#a9b4c2]">Small games that run in your browser. No sign-up and nothing to install.</p>
        <ul className="mt-6 grid gap-5 lg:grid-cols-2">
          {games.map((g, i) => (
            <Card key={g.path} game={g} lead={i === 0} />
          ))}
        </ul>
      </div>
    </main>
  )
}

function Card({ game, lead }: { game: Entry; lead: boolean }) {
  const id = game.name.replace(/\W/g, '')
  const verb = game.begun() ? 'Continue' : 'Play'
  return (
    <li className={lead ? 'lg:col-span-2' : ''}>
      <a
        href={game.path}
        onClick={() => remember(game.name)}
        aria-label={`${verb} ${game.name}`}
        aria-describedby={`${id}-text ${id}-needs`}
        className="group flex h-full flex-col overflow-hidden rounded-2xl bg-white shadow-sm outline-offset-4 transition-shadow hover:shadow-xl focus-visible:outline-3 focus-visible:outline-[#c2571a] sm:flex-row dark:bg-[#1d2631] dark:focus-visible:outline-[#ffb27a]"
      >
        <span className={`relative block aspect-[16/10] shrink-0 overflow-hidden bg-[#a9b4c2] sm:aspect-auto dark:bg-[#2b3340] ${lead ? 'sm:min-h-72 sm:w-3/5' : 'sm:min-h-56 sm:w-2/5'}`}>
          <img src={game.picture} alt="" width={1280} height={800} className="absolute inset-0 size-full object-cover transition-transform duration-300 motion-safe:group-hover:scale-105" />
        </span>
        <span className={`flex flex-1 flex-col p-5 ${lead ? 'sm:p-8' : ''}`}>
          <span className={`font-bold ${lead ? 'text-2xl sm:text-4xl' : 'text-2xl'}`}>{game.name}</span>
          <span id={`${id}-text`} className={`mt-2 text-pretty text-[#465361] dark:text-[#a9b4c2] ${lead ? 'sm:mt-3 sm:text-lg' : ''}`}>{game.text}</span>
          <span id={`${id}-needs`} className="mt-3 text-sm text-pretty text-[#465361] dark:text-[#a9b4c2]">{game.needs}</span>
          <span className="mt-auto pt-5">
            <span className={`inline-block rounded-full bg-[#b04a12] font-semibold text-white group-hover:bg-[#943c0c] ${lead ? 'px-8 py-3 text-lg' : 'px-6 py-2.5'}`}>{verb}</span>
          </span>
        </span>
      </a>
    </li>
  )
}
