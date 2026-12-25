import { useEffect, useRef, useState, type ChangeEvent, type CSSProperties, type ReactNode } from 'react'
import { trainingCost } from '../rules/army'
import { DRAUGHTS, SPELLS } from '../rules/battle'
import { keycap } from '../input'
import { hallLevel } from '../rules/economy'
import { isBetter, itemName, MAX_HERO_LEVEL, RARITIES } from '../rules/items'
import { NewerSave, parse } from '../rules/save'
import { TROOPS } from '../rules/units'
import type { SaveState, TroopKind } from '../rules/types'
import { gearTier, hasTier } from '../rules/tiers'
import { useGame } from './context'
import { oresIn } from './gear'
import { ItemIcon } from './icons'
import { Button, clock, Dialog, Foot, Gem, download, Note, num, paidAndLost, Price, Stars, Twice } from './kit'

const BREWS = `Fury: hits 40% harder. Ward: half the damage. Haste: a third faster. Gleam: light comes back sooner. Each lasts ${DRAUGHTS.fury.time} seconds`
const MAGIC = `Lance bursts (${SPELLS.lance.light} light), Rime freezes (${SPELLS.rime.light}), Storm hits up to five (${SPELLS.storm.light})`
const KEYS: [string, string][] = [
  ['W A S D or arrows', 'Walk; move the view in the hold'],
  ['Left mouse', 'Blade, hold to keep swinging'],
  ['R or right mouse', 'Bow, hold to keep shooting'],
  ['J and K', 'Blade and bow at the nearest foe, no mouse needed'],
  ['Space', 'Roll. Nothing can hurt you during it'],
  ['1 to 5', 'Take one of your five blades in hand'],
  ['T', 'Change the bow. Three come along'],
  ['Q', 'Special: the power of your relic, or a flare of your lantern that pushes foes away'],
  ['Z', 'Potion, heals you'],
  ['X, C, V, B', BREWS],
  ['E, F, G', MAGIC],
  ['L or middle mouse', 'Lock on a foe, again to let go'],
  ['Y', 'Auto attack on and off'],
  ['H', 'Rally everybody at the pointer'],
  ['Shift + 1 to 6', 'Pick a troop in a raid. Enter sends it in from where you stand'],
  ['1 to 7', 'Open Build, Army and so on in the hold'],
  ['C', 'Collect in the hold'],
  ['Wheel, or + and -', 'Zoom'],
  ['Tab, then Enter', 'Reach a building and open it'],
  ['M', 'Sound off and on'],
  ['Esc', 'Pause or close'],
]

const TOUCH: [string, string][] = [
  ['Stick on the left', 'Walk'],
  ['Blade', 'Hold to keep swinging. Aiming is automatic'],
  ['Bow', 'Hold to keep shooting'],
  ['Roll', 'Nothing can hurt you during it'],
  ['Potion', 'Heals you'],
  ['Special', 'The power of your relic, or a flare of your lantern that pushes foes away'],
  ['Small blade and bow', 'Change the weapon. Five blades and three bows come along'],
  ['Fury, Ward, Haste, Gleam', BREWS],
  ['Lance, Rime, Storm', MAGIC],
  ['Lock', 'Keeps the aim on one foe; tap again for the next'],
  ['Auto', 'Strikes and shoots alone'],
  ['Rally', 'Sends your troops at the nearest foe'],
  ['A troop, then the ground', 'Sends it into a raid'],
  ['Drag', 'Move the view in the hold'],
  ['Two fingers', 'Zoom'],
]

/** In halves side by side where there is room: in one column the list is taller than a small laptop. */
function Controls() {
  const { touch } = useGame()
  const list = touch ? TOUCH : KEYS
  // The long lines about brews stand on the left, so that half gets one less.
  const middle = Math.floor(list.length / 2)
  return (
    <div className="grid content-start gap-x-8 gap-y-1.5 md:grid-cols-2">
      <Keys list={list.slice(0, middle)} />
      <Keys list={list.slice(middle)} />
    </div>
  )
}

function Keys({ list }: { list: [string, string][] }) {
  return (
    <dl className="grid grid-cols-[minmax(0,auto)_1fr] content-start gap-x-5 gap-y-1.5 text-sm">
      {list.map(([key, what]) => (
        <div key={key} className="contents">
          <dt className="max-sm:max-w-28"><kbd className="lh-cap text-xs! max-sm:whitespace-normal!">{key.replace(/\b[A-Z]\b/g, keycap)}</kbd></dt>
          <dd className="text-[var(--lh-soft)]">{what}</dd>
        </div>
      ))}
    </dl>
  )
}

const STEPS: { title: string; body: ReactNode; wide?: boolean }[] = [
  {
    title: 'Welcome to Lanternhold',
    body: (
      <>
        <p>You are the Warden of a small hold on a dark border. Its lantern keeps the night away, and raiders want what lies in your vaults.</p>
        <p>Out in the wilds are stone, ember, gear and sigils. In the hold they become towers, troops and better weapons. With those you go further, and raid the camps that raid you.</p>
      </>
    ),
  },
  { title: 'Your hands', body: <Controls />, wide: true },
  {
    title: 'In the wilds',
    body: (
      <>
        <p>Five blades and three bows come along. Change them as you fight: a pick breaks buildings, a flail dazes, a wand finds its own way to the foe.</p>
        <p>Brews are free and only need time between two. Spells cost light, which comes back slowly, and faster with every blow of your blade.</p>
        <p>Two mazes bar the way to the boss. Clear the foes, find the coloured lanterns and strike them with your blade as the clues on the card say. Who is stuck gets a hint.</p>
        <p>Too much at once? Turn on auto attack, and you only have to walk, roll and drink.</p>
      </>
    ),
  },
  {
    title: 'Your hold',
    body: (
      <>
        <p>Quarry and Emberwell keep working while the game is closed, and so do your builders and your barracks. Collect often: full buildings stop.</p>
        <p>Ore from the wilds goes to the Workbench. There you make the weapon or armour you want, and raise it from Bogiron up to Lanternsteel.</p>
        <p>The Lantern Hall limits every other building. Raising it takes sigils, and those come from bosses and raids.</p>
        <p>Raiders appear once you have cleared one of the wilds. Put vaults and hall in the middle, towers close to them and walls around.</p>
        <p>The goal card on the left leads you through the first evening.</p>
      </>
    ),
  },
]

export function Intro() {
  const game = useGame()
  const [step, setStep] = useState(0)
  const s = STEPS[step]!
  const last = step === STEPS.length - 1
  return (
    <Dialog key={step} title={s.title} wide={s.wide}>
      <div className="mt-3 grid gap-3">{s.body}</div>
      <Foot className="items-center justify-between gap-3">
        <span className="text-sm text-[var(--lh-soft)]">
          {step + 1} of {STEPS.length}
        </span>
        <div className="flex gap-2">
          {game.save.introSeen && !last && <Button onClick={() => game.closeIntro()}>Close</Button>}
          {step > 0 && <Button onClick={() => setStep(step - 1)}>Back</Button>}
          <Button main onClick={() => (last ? game.closeIntro() : setStep(step + 1))}>
            {!last ? 'Next' : game.save.introSeen ? 'Done' : 'Begin'}
          </Button>
        </div>
      </Foot>
    </Dialog>
  )
}

const NO_COPY = 'This browser cannot keep a copy of yours, so it would be gone for good. Save it to a file first.'

/** The last question before a hold is replaced. Where no copy can be kept, a file has to be saved first. */
function Replace({ label, keep, onConfirm, onCancel }: { label: string; keep: string; onConfirm: () => void; onCancel: () => void }) {
  const game = useGame()
  const [filed, setFiled] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  // The menu is often longer than the screen, and the question stands at its end.
  useEffect(() => {
    // In braces: some browsers give back a promise here, and React would take it for a clean-up.
    ref.current?.scrollIntoView?.({ block: 'center' })
  }, [])
  return (
    <div ref={ref} className="mt-3 flex flex-wrap gap-2">
      {game.storageBroken && (
        <Button
          onClick={() => {
            download(game.exportSave())
            setFiled(true)
          }}
        >
          Save mine to a file
        </Button>
      )}
      <Button danger disabled={game.storageBroken && !filed} onClick={onConfirm}>
        {label}
      </Button>
      <Button onClick={onCancel}>{keep}</Button>
    </div>
  )
}

/** The menu is often longer than the screen, and this stands at its end, behind the buttons that stay in sight. */
function Problem({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    ref.current?.scrollIntoView?.({ block: 'center' })
  }, [])
  return <p ref={ref} role="alert" className="mt-2 text-sm text-[#ffb09a]">{text}</p>
}

function SaveFile() {
  const game = useGame()
  const [found, setFound] = useState<{ text: string; hall: number; hero: number } | null>(null)
  const [problem, setProblem] = useState('')
  const [previous] = useState(() => game.previousHold())
  const offer = (text: string, save: SaveState) => setFound({ text, hall: hallLevel(save), hero: save.hero.level })
  const read = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target
    const file = input.files?.[0]
    if (!file) return
    setProblem('')
    try {
      const text = await file.text()
      offer(text, parse(text))
    } catch (error) {
      setFound(null)
      setProblem(`${error instanceof NewerSave ? 'This file comes from a newer version of the game. Load this page again and try once more.' : 'This file is not a Lanternhold save, or it is damaged.'} Your hold was not changed.`)
    }
    // The same file can be picked again.
    input.value = ''
  }
  return (
    <div className="mt-6 border-t border-[var(--lh-line)] pt-4">
      <p className="font-semibold">Backup</p>
      <p className="text-sm text-[var(--lh-soft)]">Your hold lives in this browser only, and some browsers clear it when you stay away for weeks. A file keeps it safe and moves it to another device.</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button onClick={() => download(game.exportSave())}>Save to a file</Button>
        <label className="lh-button">
          Load from a file
          <input type="file" accept=".json,application/json" className="sr-only" onChange={(e) => void read(e)} />
        </label>
        {previous &&
          (previous.save ? (
            <Button onClick={() => offer(previous.text, previous.save!)}>Bring back my previous hold</Button>
          ) : (
            <Button onClick={() => download(previous.text)}>Save the unreadable copy to a file</Button>
          ))}
      </div>
      {problem && <Problem key={problem} text={problem} />}
      {found && (
        <div className="mt-3 rounded-xl border border-[#d0645c] p-4" role="alert">
          <p>
            Replace your hold (hall level {hallLevel(game.save)}, hero level {game.save.hero.level}) with this one (hall level {found.hall}, hero level {found.hero})? {game.storageBroken ? NO_COPY : 'Yours is put aside and can be brought back here.'}
          </p>
          <Replace label="Replace it" keep="Keep mine" onConfirm={() => game.importSave(found.text)} onCancel={() => setFound(null)} />
        </div>
      )}
    </div>
  )
}

/** Gives a phone the room its browser bars take. Some browsers, like that of the iPhone, do not offer it. */
function FullScreen() {
  const [on, setOn] = useState(() => !!document.fullscreenElement)
  useEffect(() => {
    const change = () => setOn(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', change)
    return () => document.removeEventListener('fullscreenchange', change)
  }, [])
  if (!document.fullscreenEnabled) return null
  // A browser may still refuse; then everything stays as it is.
  return <Button onClick={() => void (on ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})}>{on ? 'Leave full screen' : 'Full screen'}</Button>
}

export function PauseMenu() {
  const game = useGame()
  const [sure, setSure] = useState(false)
  const s = game.save.settings
  const b = game.battle
  const slider = (label: string, key: 'master' | 'music') => (
    <label className="grid grid-cols-[5rem_minmax(0,1fr)_2.5rem] items-center gap-3">
      {label}
      <input type="range" min={0} max={100} value={Math.round(s[key] * 100)} onChange={(e) => game.setSettings({ [key]: Number(e.target.value) / 100 })} className="w-full" style={{ '--share': `${s[key] * 100}%` } as CSSProperties} />
      <span className="text-right text-sm">{Math.round(s[key] * 100)}%</span>
    </label>
  )
  const check = (label: string, key: 'shake' | 'shadows' | 'glow' | 'mist' | 'auto') => (
    <label className="flex items-center gap-3">
      <input type="checkbox" checked={s[key]} onChange={(e) => game.setSettings({ [key]: e.target.checked })} />
      {label}
    </label>
  )
  return (
    <Dialog title="Paused" wide>
      {game.storageBroken && <div className="mt-4"><Note bad>This browser does not let the game save, so progress is lost when you close the page.{!b && ' Save to a file below to keep it.'}</Note></div>}
      <div className="mt-4 grid gap-5">
        <div className="grid grid-cols-1 items-center gap-x-8 gap-y-3 md:grid-cols-2">
          {game.muted && <Button onClick={() => game.toggleMute()}>The sound is off. Turn it on</Button>}
          {slider('Volume', 'master')}
          {slider('Music', 'music')}
          {check('Auto attack: strike and shoot what is in reach', 'auto')}
          {check('Shake the screen on heavy hits', 'shake')}
          {check('Shadows (turn off if it runs slowly)', 'shadows')}
          {check('Glow around lights (turn off if it runs slowly)', 'glow')}
          {check('Mist and drifting specks', 'mist')}
          <FullScreen />
          <p className="text-sm text-[var(--lh-soft)] md:col-span-2">Builders, training and collectors go on during a pause. Raiders wait.</p>
        </div>
        <Controls />
      </div>
      {!b && !sure && <SaveFile />}
      {sure ? (
        <div className="mt-6 rounded-xl border border-[#d0645c] p-4" role="alert">
          <p>Start again from nothing? {game.storageBroken ? NO_COPY : 'Your hold is put aside, and this menu can bring it back until you replace another one.'}</p>
          <Replace label="Start from nothing" keep="Keep my hold" onConfirm={() => game.reset()} onCancel={() => setSure(false)} />
        </div>
      ) : (
        // Stays in sight where the menu is longer than the screen: a phone pauses often.
        <Foot className="flex-wrap gap-2">
          <Button main onClick={() => game.setPaused(false)}>
            Continue
          </Button>
          {/* It stands right beside Continue, so it asks once more when loot is at stake. */}
          {b?.type === 'dungeon' && !b.world.dungeon?.portal && b.world.loot.stone + b.world.loot.ember > 0 ? (
            <Twice ask="Really lose half?" onConfirm={() => game.leaveBattle()}>Flee (keep half of the resources)</Twice>
          ) : b?.type === 'raid' && b.world.started ? (
            <Twice ask="Really end it?" onConfirm={() => game.leaveBattle()}>End the raid</Twice>
          ) : (
            b && <Button onClick={() => game.leaveBattle()}>{b.type === 'dungeon' ? (b.world.dungeon?.portal ? 'Go home with everything' : 'Flee') : b.type === 'raid' ? 'Go home' : 'Leave it to the towers'}</Button>
          )}
          {!b && (
            <Button
              onClick={() => {
                game.setPaused(false)
                game.openIntro()
              }}
            >
              Show the introduction
            </Button>
          )}
          <a href="#/" className="lh-button" onClick={() => game.letGo()}>
            Leave the game{b && (b.type === 'defence' ? ' (the raiders still come)' : ' (this ends the fight)')}
          </a>
          {!b && (
            <Button danger className="ml-auto" onClick={() => setSure(true)}>
              Reset save
            </Button>
          )}
        </Foot>
      )}
    </Dialog>
  )
}

const signed = (n: number) => `${n > 0 ? '+' : ''}${num(n)}`

export function OutcomeDialog() {
  const game = useGame()
  const o = game.outcome!
  const fallen = Object.entries(o.fallen) as [TroopKind, number][]
  const recovers = o.report?.type === 'defence'
  // A won run may have opened the next one, and a scouted hold cannot be raided twice.
  const next = o.report?.type === 'raid' ? 'raids' : o.won && game.again?.type === 'dungeon' ? 'dungeons' : null
  const [replaced, setReplaced] = useState<number | null>(null)
  const paid = paidAndLost(o)
  const lost = fallen.reduce((n, [, count]) => n + count, 0)
  const price = fallen.reduce((n, [k, count]) => n + (trainingCost(game.save, k).ember ?? 0) * count, 0)
  return (
    <Dialog title={o.title}>
      {game.cut && <p className="mt-3 text-[var(--lh-soft)]">The page was closed during this fight, so it ended there. This is what came home.</p>}
      {game.tip && !game.cut && <p className="mt-3 text-[var(--lh-soft)]">{game.tip}</p>}
      {o.stars !== null && (
        <p className="mt-3 flex items-center gap-3">
          {recovers ? null : <Stars n={o.stars} />}
          {Math.round((o.destruction ?? 0) * 100)}% {recovers ? 'of the hold was destroyed. Everything is repaired.' : 'destroyed'}
        </p>
      )}
      {paid && <p className="mt-3 text-[var(--lh-soft)]">{paid}</p>}
      <ul className="mt-4 grid gap-1.5">
        <li className="flex items-center gap-2">
          <Gem kind="stone" /> {signed(o.stone)} stone
        </li>
        <li className="flex items-center gap-2">
          <Gem kind="ember" /> {signed(o.ember)} ember
        </li>
        {o.sigils > 0 && (
          <li className="flex items-center gap-2">
            <Gem kind="sigils" /> +{o.sigils} {o.sigils === 1 ? 'sigil' : 'sigils'}
          </li>
        )}
        {oresIn(o.ores).map((t) => (
          <li key={t.ore} className="flex items-center gap-2">
            <Gem kind={t.ore} /> +{o.ores[t.ore]} {t.name}
          </li>
        ))}
        {o.xp > 0 && (o.levels > 0 || game.save.hero.level < MAX_HERO_LEVEL) && (
          <li>
            +{num(o.xp)} experience{o.levels > 0 && <span className="text-[#8ae09a]">, hero is now level {game.save.hero.level}</span>}
          </li>
        )}
      </ul>
      {o.overflow > 0 && <p className="mt-2 text-sm text-[#ffb09a]">{num(o.overflow)} did not fit in your vaults and was lost. Bigger vaults hold more.</p>}
      {o.items.length > 0 && (
        <>
          <h3 className="mt-4 font-semibold">Gear</h3>
          <ul className="mt-1 max-h-40 overflow-y-auto text-sm">
            {o.items.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 py-0.5">
                <span className="flex items-center gap-2" style={{ color: RARITIES[i.rarity].color }}>
                  <ItemIcon base={i.base} tier={i.tier} className="size-8" />
                  <span>
                    {itemName(i)}, {hasTier(i.slot) && `${gearTier(i.tier).name}, `}<span className="whitespace-nowrap">power {i.power}</span>
                    {!game.save.hero.bag.some((kept) => kept.id === i.id) && ', salvaged'}
                  </span>
                </span>
                {game.save.hero.bag.some((kept) => kept.id === i.id) && isBetter(game.save, i) && (
                  <Button className="shrink-0 whitespace-nowrap" onClick={() => game.equip(i.id)} aria-label={`Equip ${itemName(i)}, better than yours`}>
                    Better, equip
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {o.salvaged > 0 && <p className="text-sm text-[var(--lh-soft)]">Your bag was full, so the {o.salvaged === 1 ? 'weakest piece was' : `${o.salvaged} weakest pieces were`} salvaged.</p>}
        </>
      )}
      {fallen.length > 0 && !recovers && <p className="mt-4 text-sm text-[var(--lh-soft)]">Fallen: {fallen.map(([k, n]) => `${TROOPS[k].name} ${n}`).join(', ')}</p>}
      {fallen.length > 0 && !recovers && (
        <Button
          className="mt-2"
          disabled={replaced !== null}
          onClick={() => setReplaced(game.trainAll(o.fallen))}
        >
          {replaced !== null ? (replaced ? `${replaced} of ${lost} in training` : 'No room or not enough ember') : <>Train them again <Price cost={{ ember: price }} save={game.save} /></>}
        </Button>
      )}
      <Foot className="flex-wrap justify-end gap-2">
        {next && (
          <Button
            onClick={() => {
              game.closeOutcome()
              game.openPanel(next)
            }}
          >
            {next === 'raids' ? 'Other raids' : 'Other wilds'}
          </Button>
        )}
        {game.again && <Button onClick={() => game.fightAgain()}>{o.won ? 'Go again' : 'Try again'}</Button>}
        {o.items.length > 0 && (
          <Button
            onClick={() => {
              game.closeOutcome()
              game.openPanel('hero')
            }}
          >
            Look at the gear
          </Button>
        )}
        <Button main onClick={() => game.closeOutcome()}>
          Back to the hold
        </Button>
      </Foot>
    </Dialog>
  )
}

export function WelcomeDialog() {
  const game = useGame()
  const w = game.welcome!
  const waiting = game.save.buildings.some((b) => b.stored >= 1)
  return (
    <Dialog title="Welcome back">
      <ul className="mt-3 grid gap-2">
        <li>You were away for {clock(w.seconds)}.</li>
        {w.built > 0 && (
          <li>
            Builders finished {w.built} {w.built === 1 ? 'job' : 'jobs'}.
          </li>
        )}
        {w.trained > 0 && (
          <li>
            {w.trained} {w.trained === 1 ? 'troop' : 'troops'} finished training.
          </li>
        )}
        <li>Your collectors have been working.</li>
      </ul>
      {w.attack && (
        <div className="mt-4 rounded-xl border border-[#ff9a7a] bg-[var(--lh-raise)] p-3">
          <p className="font-semibold">{w.attack.won ? 'Raiders came and were beaten back.' : 'Raiders broke into the hold.'}</p>
          <p className="text-sm text-[var(--lh-soft)]">
            {Math.round((w.attack.destruction ?? 0) * 100)}% destroyed, {signed(w.attack.stone)} stone, {signed(w.attack.ember)} ember. {paidAndLost(w.attack)}
            {w.attack.overflow > 0 && ` ${num(w.attack.overflow)} did not fit in your vaults and was lost.`}
            {!w.attack.won && ' Towers near the vaults and a closed wall help.'}
          </p>
        </div>
      )}
      <Foot className="flex-wrap justify-end gap-2">
        <Button main={!waiting} onClick={() => game.closeWelcome()}>
          To the hold
        </Button>
        {waiting && (
          <Button
            main
            onClick={() => {
              game.closeWelcome()
              game.collectAll()
            }}
          >
            Collect everything
          </Button>
        )}
      </Foot>
    </Dialog>
  )
}

export function ConflictDialog() {
  return (
    <Dialog title="Open in another tab">
      <p className="mt-3">Lanternhold is running in another tab or window. This one has stopped saving so that nothing gets overwritten.</p>
      <div className="mt-6 flex justify-end">
        <Button main onClick={() => window.location.reload()}>
          Play here instead
        </Button>
      </div>
    </Dialog>
  )
}

export function NewerDialog() {
  return (
    <Dialog title="This page is out of date">
      <p className="mt-3">Your hold was saved by a newer version of Lanternhold. It is safe, and this page leaves it alone. Load the page again to go on.</p>
      <div className="mt-6 flex justify-end">
        <Button main onClick={() => window.location.reload()}>
          Load again
        </Button>
      </div>
    </Dialog>
  )
}
