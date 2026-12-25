import { useEffect, useRef, useState } from 'react'
import { PANELS } from '../game'
import { BUILDINGS, buildingCost, buildingHp, buildingTime, campHousing, collectorHold, collectorOf, collectorRate, hallCap, vaultCap, vaultOf, weaponDamage } from '../rules/buildings'
import { raidersNear } from '../rules/campaign'
import { bestCraft, craftPower } from '../rules/army'
import { COMPANION_HOUSING } from '../rules/dungeon'
import { busyBuilders, canCancelWork, canUpgrade, capacity, countOf, housingMax, housingUsed, hurryCost, missing, totalBuilders, wallPlan, wallRow } from '../rules/economy'
import { GOALS, type Goal } from '../rules/goals'
import { betterInBag, forgePowerCap, MAX_HERO_LEVEL, RARITIES, xpForNext } from '../rules/items'
import { gearTier, MAX_GEAR_TIER } from '../rules/tiers'
import type { Building } from '../rules/types'
import { DUNGEONS, MAX_TIER, TROOP_KINDS, TROOPS } from '../rules/units'
import { RECIPES } from '../rules/workbench'
import { useGame } from './context'
import { Bar, Button, clock, Gem, num, Price, Raiders, useReveal, useSettled, Why } from './kit'
import { CraftPanel, HeroPanel, OreChip, UpgradeHelp } from './gear'
import { BuildingIcon, SignIcon, type Sign } from './icons'
import { ArmyPanel, BuildPanel, DefencePanel, DungeonPanel, RaidPanel } from './panels'

const NAV = { build: 'Build', army: 'Army', hero: 'Hero', forge: 'Craft', dungeons: 'Wilds', raids: 'Raids', defence: 'Defence' }
const SIGNS = { build: 'build', army: 'army', hero: 'hero', forge: 'craft', dungeons: 'dungeons', raids: 'raids', defence: 'defence' } satisfies Record<keyof typeof NAV, Sign>
const BENCH_GOAL = GOALS.findIndex((g) => g.text === 'Build a Workbench')

const Medal = ({ of }: { of: Sign }) => (
  <span className="lh-medal">
    <SignIcon of={of} className="size-7" />
  </span>
)

export function HoldHud() {
  const game = useGame()
  const { save, panel, placing } = game
  const selected = save.buildings.find((b) => b.id === game.selected)
  const goal = GOALS[save.goal]
  const better = betterInBag(save)
  const warned = raidersNear(save)
  const close = () => game.openPanel(panel)
  return (
    <>
      <Markers />
      {/* One column: whatever wraps in a small window makes the middle smaller, and nothing overlaps. */}
      <div className="lh-screen absolute inset-0 flex flex-col gap-4">
        <div data-open={!!panel || !!selected} className="lh-top flex flex-wrap items-stretch gap-2 max-sm:gap-1.5 lg:gap-3">
          {(['stone', 'ember'] as const).map((r) => {
            const cap = capacity(save, r)
            return (
              <div key={r} className="lh-gauge min-w-20 lg:min-w-28 min-[88rem]:min-w-44" title={`Room for ${num(cap)} ${r}`}>
                <Bar share={save.resources[r] / cap} color={r === 'stone' ? '#7e7770' : '#d86a1c'} label={`${r} storage`} />
                <Medal of={r} />
                <span className="sr-only">{r}</span>
                <span>{num(save.resources[r])}</span>
                <span className="ml-auto hidden pl-3 min-[88rem]:inline"><small>of {num(cap)}</small></span>
              </div>
            )
          })}
          <div className="lh-gauge" title="Sigils come from bosses and raids. They raise the hall and hurry builders.">
            <Medal of="sigils" />
            <span>{num(save.sigils)}<small className="lh-long pl-1"> {save.sigils === 1 ? 'sigil' : 'sigils'}</small></span>
          </div>
          <OreChip save={save} />
          <div className="lh-gauge lh-spare max-sm:order-1" title="Builders free">
            <Medal of="builder" />
            <span><span className="lh-long">Builders free: </span>{totalBuilders(save) - busyBuilders(save)} of {totalBuilders(save)}</span>
          </div>
          <div className="lh-gauge lh-spare lh-level w-32 max-sm:order-1 lg:w-40">
            <Bar share={save.hero.level < MAX_HERO_LEVEL ? save.hero.xp / xpForNext(save.hero.level) : 1} color="#d8a03a" label={save.hero.level < MAX_HERO_LEVEL ? 'Experience' : 'Experience, highest level reached'} />
            <Medal of="hero" />
            <span>Hero <span className="lh-long">level </span>{save.hero.level}</span>
          </div>
          <Button className="lh-spare pointer-events-auto ml-auto self-start" onClick={() => game.setPaused(true)}>
            Pause
          </Button>
        </div>

        <div className="relative min-h-0 flex-1">
          <div className="flex flex-wrap items-start gap-4">
            {/* A small window has no room for both, and the raiders are more urgent. */}
            {!placing && (
              <div className={`grid gap-2 ${warned ? 'max-lg:hidden' : panel || selected ? 'max-sm:hidden' : ''}`}>
                {goal ? <GoalCard goal={goal} /> : <WhatIsLeft />}
                {save.goal > BENCH_GOAL && !countOf(save, 'workbench') && !panel && <NewBench />}
              </div>
            )}
            {warned && (placing ? <p className="lh-panel lh-pulse px-3 py-2 font-semibold text-[#ff9a7a]">Raiders reach the walls in {clock(save.nextAttack)}</p> : <AttackBanner beside={!!panel || !!selected} />)}
          </div>

          {placing && (
            <div className="lh-chip pointer-events-auto absolute inset-x-0 bottom-0 mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-x-4 gap-y-2 p-3">
              <p>
                {placing.moving === null ? 'Place' : 'Move'} the {placing.row ? `row of ${wallRow(save, placing.moving!).length} walls` : BUILDINGS[placing.kind].name}: {game.touch ? 'tap' : 'click'} a free spot{game.byKey && !game.touch && ', or move the view with the arrow keys and press Enter'}{game.byKey && !game.touch && placing.row && ', T turns the row'}.
                {placing.kind === 'wall' && placing.moving === null && ' Hold and drag for a row.'}
              </p>
              {game.touch && !(placing.kind === 'wall' && placing.moving === null) && <Button main onClick={() => game.confirmPlacing()}>{placing.moving === null ? 'Build here' : 'Move here'}</Button>}
              {placing.row && (
                <Button
                  onClick={(e) => {
                    // Enter places the row next and must not press this again.
                    e.currentTarget.blur()
                    game.turnRow()
                  }}
                >
                  Turn
                </Button>
              )}
              <Button onClick={() => game.cancelPlacing()}>{placing.kind === 'wall' && placing.moving === null ? 'Done' : 'Cancel'}</Button>
            </div>
          )}

          {selected && !placing && !panel && <SelectionCard key={selected.id} b={selected} />}
          {panel === 'build' && <BuildPanel onClose={close} />}
          {panel === 'army' && <ArmyPanel onClose={close} />}
          {panel === 'hero' && <HeroPanel onClose={close} />}
          {panel === 'forge' && <CraftPanel onClose={close} />}
          {panel === 'dungeons' && <DungeonPanel onClose={close} />}
          {panel === 'raids' && <RaidPanel onClose={close} />}
          {panel === 'defence' && <DefencePanel onClose={close} />}
        </div>

        <nav aria-label="Hold" className="lh-nav pointer-events-auto grid grid-cols-4 gap-1.5 sm:mx-auto sm:flex sm:w-fit sm:flex-wrap sm:items-end sm:justify-center">
          <Button onClick={() => game.collectAll()} title="Key C">
            <SignIcon of="collect" />
            <span>Collect</span>
          </Button>
          <span aria-hidden className="mx-1 hidden w-0.5 self-stretch rounded bg-[rgb(185_138_78/0.5)] lg:block" />
          {PANELS.map((id, i) => (
            <Button key={id} aria-pressed={panel === id} onClick={() => game.openPanel(id)} title={`${id === 'hero' && better ? 'Better gear is in your bag. ' : ''}Key ${i + 1}`}>
              <SignIcon of={SIGNS[id]} />
              <span>{NAV[id]}</span>
              {id === 'hero' && better && <span aria-hidden className="absolute top-1 right-1 size-2.5 rounded-full bg-[#8ae09a] [@media(height<32rem)]:-top-1 [@media(height<32rem)]:right-0" />}
              {id === 'army' && housingMax(save) > 0 && <span className="lh-count top-0.5 right-1 max-sm:hidden">{housingUsed(save)}/{housingMax(save)}</span>}
            </Button>
          ))}
        </nav>
      </div>
      <Reach />
    </>
  )
}

function GoalCard({ goal }: { goal: Goal }) {
  return (
    <div className="lh-chip w-72 p-3">
      <p className="lh-head text-sm font-semibold">Next goal</p>
      <p className="mt-1 font-semibold">{goal.text}</p>
      <p className="mt-1 text-sm text-[var(--lh-soft)]">{goal.hint}</p>
      <p className="mt-2 flex items-center gap-2 text-sm">
        Reward <Price cost={goal.reward} />
      </p>
    </div>
  )
}

/** For holds that were past this step before the Workbench existed. */
function NewBench() {
  const game = useGame()
  return (
    <section aria-label="New" className="lh-chip w-72 p-3">
      <p className="font-semibold">New: the Workbench</p>
      <p className="mt-1 text-sm text-[var(--lh-soft)] max-sm:hidden">Foes, chests and raids now give ore. The Workbench turns it into weapons and armour you choose.</p>
      <Button className="pointer-events-auto mt-2" onClick={() => game.openPanel('build')}>
        Build one
      </Button>
    </section>
  )
}

/** Takes the place of the goal card once the guided path is done. */
function WhatIsLeft() {
  const { save } = useGame()
  const runs = Object.values(save.dungeons).reduce((n, tier) => n + tier, 0)
  const allRuns = DUNGEONS.length * MAX_TIER
  const stars = save.campaign.reduce((n, s) => n + s, 0)
  const allStars = save.campaign.length * 3
  const perfect = runs >= allRuns && stars >= allStars
  return (
    <section aria-label="What is left" className="lh-chip w-72 p-3">
      <p className="font-semibold">{perfect ? 'The lantern burns for good' : 'The border is quiet'}</p>
      <p className="mt-1 text-sm text-[var(--lh-soft)]">
        {perfect ? 'All the wilds and every camp is beaten. Raiders still grow stronger with every attack you hold off.' : 'All goals are reached. This is what a perfect hold still needs:'}
      </p>
      <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
        <dt className="text-[var(--lh-soft)]">Runs in the wilds cleared</dt>
        <dd>{`${runs} of ${allRuns}`}</dd>
        <dt className="text-[var(--lh-soft)]">Stars from raider camps</dt>
        <dd>{`${stars} of ${allStars}`}</dd>
        <dt className="text-[var(--lh-soft)]">Attacks held off</dt>
        <dd>{num(save.stats.defencesHeld)}</dd>
      </dl>
    </section>
  )
}

/** `beside` an open window there is only room on a wide screen; elsewhere the window itself says it. */
function AttackBanner({ beside }: { beside: boolean }) {
  const game = useGame()
  const { save } = game
  return (
    <output className={`lh-panel lh-pulse pointer-events-auto flex flex-wrap items-center gap-4 p-3 ${beside ? 'max-2xl:hidden' : ''}`}>
      <div>
        <p className="font-semibold text-[#ff9a7a]">Raiders reach the walls in {clock(save.nextAttack)}</p>
        <p className="text-sm text-[var(--lh-soft)]">If you stay away, towers and garrison fight alone.</p>
      </div>
      <Button main onClick={() => game.startDefence()}>
        Defend in person
      </Button>
      <Button onClick={() => game.standBack()}>Let them hold it</Button>
    </output>
  )
}

/** Every building once more for the Tab key; seen only while focused. Of the walls one per level: all of them would make the way far too long. */
function Reach() {
  const game = useGame()
  const [focused, setFocused] = useState<number | null>(null)
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(
    () =>
      game.onFrame(() => {
        const p = focused === null ? null : game.anchor(focused)
        if (p && ref.current) ref.current.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`
      }),
    [game, focused],
  )
  if (game.placing) return null
  return game.save.buildings
    .filter((b, _, all) => b.kind !== 'wall' || all.find((o) => o.kind === 'wall' && o.level === b.level) === b)
    .map((b) => (
      <button
        key={b.id}
        ref={focused === b.id ? ref : null}
        type="button"
        className="lh-marker lh-chip px-2 py-1 text-sm font-semibold opacity-0 focus-visible:opacity-100"
        onFocus={() => {
          setFocused(b.id)
          if (game.byKey) game.lookAt(b.id)
        }}
        onBlur={() => setFocused(null)}
        onClick={() => game.select(b.id)}
      >
        {BUILDINGS[b.kind].name}, {b.level ? `level ${b.level}` : 'being built'}
      </button>
    ))
}

/** Collect buttons and work timers floating over the buildings. */
function Markers() {
  const game = useGame()
  const refs = useRef(new Map<number, HTMLElement>())
  useEffect(
    () =>
      game.onFrame(() => {
        for (const [id, el] of refs.current) {
          const p = game.anchor(id)
          if (p) el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`
        }
      }),
    [game],
  )
  const keep = (id: number) => (el: HTMLElement | null) => {
    if (el) refs.current.set(id, el)
    else refs.current.delete(id)
  }
  if (game.placing) return null
  return game.save.buildings.map((b) => {
    const resource = collectorOf(b.kind)
    if (b.work !== null) {
      const total = buildingTime(b.kind, b.level + 1)
      return (
        <div key={b.id} ref={keep(b.id)} className="lh-marker lh-chip pointer-events-none w-24 px-2 py-1 text-center text-sm">
          {clock(b.work)}
          <Bar className="h-2" share={1 - b.work / total} color="#ffc860" label="Building work" />
        </div>
      )
    }
    if (!resource || b.stored < collectorHold(b.level) * 0.08) return null
    const full = b.stored >= collectorHold(b.level)
    return (
      <button key={b.id} type="button" ref={keep(b.id)} onClick={() => game.collect(b.id)} aria-label={`Collect ${num(b.stored)} ${resource}`} className={`lh-marker lh-chip pointer-events-auto flex cursor-pointer items-center gap-1.5 px-2 py-1 text-sm font-semibold ${full ? 'lh-pulse' : ''}`}>
        <Gem kind={resource} />
        {full ? 'Full' : num(b.stored)}
      </button>
    )
  })
}

function facts(b: Building, level: number): [string, string][] {
  const def = BUILDINGS[b.kind]
  const out: [string, string][] = [['Health', num(buildingHp(b.kind, level))]]
  if (b.kind === 'hall') out.push(['Holds', `${num(hallCap(level))} of each`], ['Lifts others to', `level ${level}`], ['Wilds open', `${DUNGEONS.filter((d) => d.hall <= level).length} of ${DUNGEONS.length}`], ['Companions', `${COMPANION_HOUSING(level)} places`])
  if (vaultOf(b.kind)) out.push(['Holds', num(vaultCap(level))])
  if (collectorOf(b.kind)) out.push(['Makes', `${num(collectorRate(level))} an hour`], ['Holds', num(collectorHold(level))])
  if (b.kind === 'camp') out.push(['Room for', `${campHousing(level)} troops`])
  if (b.kind === 'barracks') out.push(['Trains', `${TROOP_KINDS.filter((k) => TROOPS[k].unlock <= level).length} kinds of troops`], ['Drills to', `level ${level}`])
  if (b.kind === 'forge') out.push(['New pieces', `power ${craftPower(level)}`], ['At best', RARITIES[bestCraft(level)].name.toLowerCase()], ['Tempers to', `power ${forgePowerCap(level)}`])
  if (b.kind === 'workbench') out.push(['Works', gearTier(Math.min(level, MAX_GEAR_TIER)).name], ['Recipes', String(Object.values(RECIPES).filter((n) => n <= level).length)])
  if (def.weapon) out.push(['Damage', `${Math.round(weaponDamage(b.kind, level))} every ${def.weapon.interval}s`], ['Range', String(def.weapon.range)])
  return out
}

function SelectionCard({ b }: { b: Building }) {
  const game = useGame()
  const { save } = game
  const def = BUILDINGS[b.kind]
  const level = Math.max(1, b.level)
  const max = b.level >= def.maxLevel
  const ok = canUpgrade(save, b)
  const next = facts(b, level + 1)
  const cost = buildingCost(b.kind, b.level + 1)
  const [stop, setStop] = useState(false)
  // In the middle: the buttons that stay at the lower edge would cover it.
  const question = useReveal('center')
  // Upgrade and Finish now take turns in one place, and a wall offers its next, dearer level at once.
  const settled = useSettled(`${b.level}${b.work === null}`)
  const hurry = missing(save, { sigils: b.work === null ? 0 : hurryCost(b.work) })
  const cancel = canCancelWork(save, b)
  const row = wallRow(save, b.id).length
  const walls = b.kind === 'wall' ? wallPlan(save, b.level) : null
  const ref = useRef<HTMLElement>(null)
  // Only how the card was opened counts: a key pressed later must not pull the focus back here.
  const [byKey] = useState(game.byKey)
  useEffect(() => {
    if (byKey) ref.current?.focus()
  }, [byKey])
  return (
    <section ref={ref} tabIndex={-1} aria-label={def.name} className="lh-panel pointer-events-auto absolute right-0 bottom-0 max-h-full w-80 max-w-full overflow-y-auto p-4">
      <Raiders className="-mx-4 -mt-4 mb-3" />
      <div className="flex items-center gap-3">
        <span className="lh-slot grid size-16 shrink-0 place-items-center [@media(height<32rem)]:size-11">
          <BuildingIcon kind={b.kind} level={level} className="size-14 [@media(height<32rem)]:size-9" />
        </span>
        <div>
          <h2 className="lh-title text-xl leading-tight">{def.name}</h2>
          <span className="text-sm text-[var(--lh-soft)]">{b.level ? `Level ${b.level}` : 'Being built'}</span>
        </div>
      </div>
      <p className="mt-1 text-sm text-[var(--lh-soft)] [@media(height<32rem)]:hidden">{def.blurb}</p>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        {facts(b, level).map(([name, value], i) => (
          <div key={name + value} className="contents">
            <dt className="text-[var(--lh-soft)]">{name}</dt>
            <dd>
              {value}
              {!max && b.level > 0 && next[i]![1] !== value && <span className="text-[#8ae09a]"> to {next[i]![1]}</span>}
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 grid gap-2">
        {b.work !== null ? (
          <>
            <p className="text-sm">Ready in {clock(b.work)}</p>
            <Button main disabled={!hurry.ok} onClick={(e) => settled(e) && game.hurry(b.id)}>
              Finish now for <Price cost={{ sigils: hurryCost(b.work) }} save={save} />
            </Button>
            <Why result={hurry} />
            {collectorOf(b.kind) && b.level > 0 && <p className="text-sm text-[var(--lh-soft)]">It makes nothing until the work is done.</p>}
            {stop ? (
              <div ref={question.ref} className="grid gap-2 rounded-xl border border-[#d0645c] p-3 text-sm" role="alert">
                <p>The price comes back in full, the time does not.</p>
                <Why result={cancel} />
                <div className="flex gap-2">
                  <Button
                    danger
                    disabled={!cancel.ok}
                    onClick={() => {
                      setStop(false)
                      game.cancelWork(b.id)
                    }}
                  >
                    Stop the work
                  </Button>
                  <Button onClick={() => setStop(false)}>Go on</Button>
                </div>
              </div>
            ) : (
              <Button onClick={() => { setStop(true); question.reveal() }}>{b.level ? 'Cancel the upgrade' : 'Cancel the building'}</Button>
            )}
          </>
        ) : max ? (
          <p className="text-sm">Fully upgraded.</p>
        ) : (
          <>
            <Button main disabled={!ok.ok} onClick={(e) => settled(e) && game.upgrade(b.id)}>
              <span className="flex flex-wrap items-center justify-center gap-x-3">
                Upgrade <Price cost={cost} save={save} />
                {buildingTime(b.kind, b.level + 1) > 0 && <span className="font-normal">{clock(buildingTime(b.kind, b.level + 1))}</span>}
              </span>
            </Button>
            <Why result={ok} />
            {!ok.ok && <UpgradeHelp b={b} />}
            {walls && walls.n > 1 && (
              <Button onClick={(e) => settled(e) && game.upgradeWalls(b.level)}>
                Upgrade {walls.n < walls.all ? `${walls.n} of ${walls.all}` : `all ${walls.n}`} walls of this level <Price cost={walls.cost} save={save} />
              </Button>
            )}
          </>
        )}
        {row > 1 && <Button onClick={() => game.startMoving(b.id, true)}>Move the row of {row} walls</Button>}
      </div>
      {/* Stays in sight when the card has to scroll. */}
      <div className="lh-tight lh-foot -mx-4 -mb-4 flex gap-2 px-4 pt-2 pb-4">
        <Button className="flex-1" onClick={() => game.startMoving(b.id)}>
          Move
        </Button>
        {collectorOf(b.kind) && b.level > 0 && (
          <Button className="flex-1" onClick={() => game.collect(b.id)}>
            Collect {num(b.stored)}
          </Button>
        )}
        {b.kind === 'barracks' && b.level > 0 && <Button className="flex-1" onClick={() => game.openPanel('army')}>Train</Button>}
        {b.kind === 'camp' && b.level > 0 && <Button className="flex-1" onClick={() => game.openPanel('army')}>Troops</Button>}
        {b.kind === 'forge' && b.level > 0 && <Button className="flex-1" onClick={() => game.openCraft('forge')}>Forge</Button>}
        {b.kind === 'workbench' && b.level > 0 && <Button className="flex-1" onClick={() => game.openCraft('make')}>Craft</Button>}
        <Button onClick={() => game.select(null)}>Close</Button>
      </div>
    </section>
  )
}
