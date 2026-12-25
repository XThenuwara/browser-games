import { useMemo, useState } from 'react'
import { canCancelTraining, canDrill, canTrain, drillCost, trainingCost, trainingRefund } from '../rules/army'
import { BUILDINGS, buildingCost, buildingTime, GRID } from '../rules/buildings'
import { defenceReward } from '../rules/campaign'
import { availableParty, bossSigils, canEnter, companionHousing, COMPANION_HOUSING, DUNGEON_REVIVES, fillParty, type Companions, type Run } from '../rules/dungeon'
import { attacksEnabled, canBuild, canUpgrade, capacity, countOf, hallLevel, housingMax, housingUsed, levelOf, missing } from '../rules/economy'
import { BAG_LIMIT, betterInBag, gearLevel } from '../rules/items'
import { GEAR_TIERS, gearTier, tierAtLevel } from '../rules/tiers'
import { campaignBase, campaignOpen, guardLevel, scoutBase, scoutCost, type EnemyBase } from '../rules/raid'
import type { Building, BuildingKind, Result, SaveState, TroopKind } from '../rules/types'
import { BOSSES, dungeonLevel, DUNGEONS, TIERS, TROOP_KINDS, TROOPS, troopScale } from '../rules/units'
import { useGame } from './context'
import { Better, Missing, NextBuilder, oresIn } from './gear'
import { BuildingIcon, SignIcon, TroopIcon } from './icons'
import { Button, clock, FullVaults, Head, Note, num, paidAndLost, Panel, Price, Row, Stars, Twice, useSettled, Why } from './kit'

type Close = { onClose: () => void }

const GROUPS: { title: string; kinds: BuildingKind[] }[] = [
  { title: 'Defence', kinds: ['arrow', 'cannon', 'bombard', 'frost', 'wall'] },
  { title: 'Resources', kinds: ['quarry', 'emberwell', 'stonevault', 'embervault', 'hut'] },
  { title: 'Army and gear', kinds: ['workbench', 'forge', 'camp', 'barracks'] },
]

export function BuildPanel({ onClose }: Close) {
  const game = useGame()
  const { save } = game
  const hall = hallLevel(save)
  return (
    <Panel sign="build" title="Build" intro="To upgrade or move a building, pick it in the hold or in the list at the end." onClose={onClose}>
      <p className="text-sm">
        Your vaults hold {num(save.resources.stone)} of {num(capacity(save, 'stone'))} stone and {num(save.resources.ember)} of {num(capacity(save, 'ember'))} ember.
      </p>
      <div className="mt-2 empty:hidden"><NextBuilder /></div>
      {GROUPS.map((g) => (
        <section key={g.title} className="mt-5">
          <Head>{g.title}</Head>
          <ul>
            {g.kinds.map((kind) => {
              const def = BUILDINGS[kind]
              const ok = canBuild(save, kind)
              return (
                <Row key={kind}>
                  {/* Beside picture and button a phone leaves room for one word a line, so the text goes below them. */}
                  <div className="grid grid-cols-[auto_1fr_auto] items-start gap-x-3 max-sm:gap-y-2">
                    <span className="lh-slot row-span-2 grid size-16 shrink-0 place-items-center max-sm:row-span-1">
                      <BuildingIcon kind={kind} />
                    </span>
                    <p className="font-semibold">
                      {def.name} <span className="text-sm font-normal whitespace-nowrap text-[var(--lh-soft)]">{countOf(save, kind)} of {def.limit[hall - 1]}</span>
                    </p>
                    <Button disabled={!ok.ok} onClick={() => game.startPlacing(kind)} aria-label={`Place ${def.name}`}>
                      Place
                    </Button>
                    <p className="col-span-2 col-start-2 text-sm text-[var(--lh-soft)] max-sm:col-span-3 max-sm:col-start-1">{def.blurb}</p>
                  </div>
                  <p className="flex items-center gap-4 text-sm">
                    <Price cost={buildingCost(kind, 1)} save={save} /> {buildingTime(kind, 1) > 0 ? clock(buildingTime(kind, 1)) : 'at once'}
                  </p>
                  <Why result={ok} />
                </Row>
              )
            })}
          </ul>
        </section>
      ))}
      <Standing />
    </Panel>
  )
}

/** What stands already, those that can be upgraded now first. Equal ones share a line. */
function Standing() {
  const game = useGame()
  const { save } = game
  const lines = new Map<string, { b: Building; n: number; can: Result }>()
  for (const b of save.buildings) {
    const key = b.work === null ? `${b.kind} ${b.level}` : String(b.id)
    const line = lines.get(key)
    if (line) line.n++
    else lines.set(key, { b, n: 1, can: canUpgrade(save, b) })
  }
  return (
    <section aria-label="Your buildings" className="mt-5">
      <Head>Your buildings</Head>
      <ul>
        {[...lines].sort(([, a], [, b]) => Number(b.can.ok) - Number(a.can.ok)).map(([key, { b, n, can }]) => {
          const name = BUILDINGS[b.kind].name
          const top = b.level >= BUILDINGS[b.kind].maxLevel
          return (
            <Row key={key}>
              <div className="flex items-center gap-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {name} <span className="ml-1 font-normal text-[var(--lh-soft)]">{b.level ? `level ${b.level}` : 'being built'}{n > 1 && `, ${n} of them`}</span>
                  </p>
                  {b.work !== null ? (
                    <p className="text-[var(--lh-soft)]">Ready in {clock(b.work)}</p>
                  ) : top ? (
                    <p className="text-[var(--lh-soft)]">Fully upgraded</p>
                  ) : can.ok ? (
                    <p className="flex flex-wrap items-center gap-2 text-[#8ae09a]">Can be upgraded <Price cost={buildingCost(b.kind, b.level + 1)} save={save} /></p>
                  ) : (
                    <Why result={can} />
                  )}
                </div>
                <Button onClick={() => game.show(b.id)} aria-label={`Show ${name}, ${b.level ? `level ${b.level}` : 'being built'}`}>
                  Show
                </Button>
              </div>
            </Row>
          )
        })}
      </ul>
    </section>
  )
}

/** The ore that lies where foes have this level. */
function OreAt({ level }: { level: number }) {
  const tier = tierAtLevel(level)
  return (
    <span className="inline-flex items-center gap-1" style={{ color: gearTier(tier).color }}>
      <SignIcon of={GEAR_TIERS[tier - 1]!.ore} className="size-4" /> {gearTier(tier).name}
    </span>
  )
}

const plural = (n: number, name: string) => `${n} ${name}${n === 1 ? '' : 's'}`
const TARGETS = { any: 'goes for the nearest building', defence: 'goes for defences first', wall: 'goes for walls first', resource: 'goes for vaults and collectors first' }

export function ArmyPanel({ onClose }: Close) {
  const game = useGame()
  const { save } = game
  const queue = save.training
  // The next drill, far dearer, stands in the same place at once.
  const settled = useSettled(Object.values(save.troopLevels).join())
  const wait = queue.reduce((n, j) => n + j.remaining, 0)
  const barracks = levelOf(save, 'barracks')
  return (
    <Panel sign="army" title="Army" intro={`Camps hold ${housingUsed(save)} of ${housingMax(save)}. Survivors of a raid come home; troops in camp help to defend.`} onClose={onClose}>
      <output className="lh-chip block px-3 py-2 text-sm">
        {queue.length ? `Training ${TROOPS[queue[0]!.kind].name}, ${queue.length} in the queue, all done in ${clock(wait)}.` : 'Nobody in training.'}
      </output>
      {barracks === 0 ? (
        <div className="mt-3"><Missing kind="barracks" text="Troops are trained in a Barracks." /></div>
      ) : housingMax(save) === 0 ? (
        <div className="mt-3"><Missing kind="camp" text="Troops need a Muster Camp to sleep in." /></div>
      ) : (
        TROOP_KINDS.some((k) => TROOPS[k].unlock > barracks) && <div className="mt-2"><Better kind="barracks" need={barracks + 1} /></div>
      )}
      <Lost />
      <ul className="mt-2">
        {TROOP_KINDS.map((kind) => {
          const t = TROOPS[kind]
          const level = save.troopLevels[kind]
          const ok = canTrain(save, kind)
          const drill = canDrill(save, kind)
          const queued = queue.filter((j) => j.kind === kind).length
          const locked = barracks < t.unlock
          const cancel = canCancelTraining(save, kind)
          return (
            <Row key={kind}>
              <div className="flex items-center gap-3">
                <span className="lh-slot grid size-12 shrink-0 place-items-center">
                  <TroopIcon kind={kind} />
                </span>
                <p className="flex-1 font-semibold">
                  {t.name} <span className="ml-1 text-sm font-normal whitespace-nowrap text-[var(--lh-soft)]">level {level}</span>
                </p>
                <p className="text-sm">
                  {save.army[kind]} ready{queued > 0 && `, ${queued} training`}
                </p>
              </div>
              <p className="text-sm text-[var(--lh-soft)]">{t.blurb}</p>
              <p className="text-sm">
                {Math.round(t.hp * troopScale(level))} health, {Math.round(t.damage * troopScale(level))} damage, takes {t.housing} room, {TARGETS[t.prefers]}
              </p>
              {locked ? (
                <Why result={ok} />
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button main disabled={!ok.ok} onClick={() => game.train(kind)} aria-label={`Train ${t.name}`}>
                      Train <Price cost={trainingCost(save, kind)} save={save} />
                    </Button>
                    <Button disabled={!ok.ok} onClick={() => game.train(kind, 5)} aria-label={`Train 5 ${t.name}`}>
                      Train 5
                    </Button>
                    {queued > 0 && (
                      <Button disabled={!cancel.ok} onClick={() => game.cancelTraining(kind)} aria-label={`Cancel one ${t.name}`}>
                        Cancel one <Price gain cost={{ ember: trainingRefund(save, kind) }} />
                      </Button>
                    )}
                    {save.army[kind] > 0 && <Twice ask="No refund. Sure?" aria-label={`Dismiss one ${t.name}`} onConfirm={() => game.dismiss(kind)}>Dismiss one</Twice>}
                    {level < 5 && (
                      <Button disabled={!drill.ok} onClick={(e) => settled(e) && game.drill(kind)} aria-label={`Drill ${t.name} to level ${level + 1}`} title={drill.ok ? 'Makes every troop of this kind stronger' : drill.reason}>
                        Drill to {level + 1} <Price cost={drillCost(save, kind)} save={save} />
                      </Button>
                    )}
                  </div>
                  <Why result={ok} />
                  {queued > 0 && <Why result={cancel} />}
                  {level < 5 && !drill.ok && (ok.ok || drill.reason !== ok.reason) && <Why result={{ ok: false, reason: `To drill: ${drill.reason[0]!.toLowerCase()}${drill.reason.slice(1)}` }} />}
                </>
              )}
            </Row>
          )
        })}
      </ul>
    </Panel>
  )
}

/** Those who fell in the last fights, for whoever closed the result or could not pay then. */
function Lost() {
  const game = useGame()
  const { save } = game
  const lost = TROOP_KINDS.flatMap((kind) => (game.lost[kind] ? [{ kind, n: game.lost[kind] }] : []))
  if (!lost.length) return null
  const ember = lost.reduce((n, l) => n + (trainingCost(save, l.kind).ember ?? 0) * l.n, 0)
  const some = lost.some((l) => canTrain(save, l.kind).ok)
  return (
    <section aria-label="Fallen" className="lh-card mt-2 grid justify-items-start gap-2 p-3 text-sm">
      <p>Fallen and not replaced: {lost.map((l) => `${TROOPS[l.kind].name} ${l.n}`).join(', ')}.</p>
      <div className="flex flex-wrap gap-2">
        <Button disabled={!some} onClick={() => game.trainAll({ ...game.lost })}>
          Train them again <Price cost={{ ember }} save={save} />
        </Button>
        <Button onClick={() => game.forgetLost()}>No, thanks</Button>
      </div>
      {!some && <Why result={canTrain(save, lost[0]!.kind)} />}
    </section>
  )
}

/** The first open run that is not cleared yet, or else the hardest one. */
function nextDungeon(save: SaveState): Run {
  const open = TIERS.flatMap((_, i) => DUNGEONS.map((d) => ({ id: d.id, tier: i + 1 }))).filter((p) => canEnter(save, p.id, p.tier).ok)
  return open.find((p) => save.dungeons[p.id] < p.tier) ?? open.at(-1) ?? { id: 'mosscrypt', tier: 1 }
}

export function DungeonPanel({ onClose }: Close) {
  const game = useGame()
  const { save } = game
  const [pick, setPick] = useState(() => game.run ?? nextDungeon(save))
  const [friends, setFriends] = useState<Companions>(() => availableParty(save, game.party))
  const hall = hallLevel(save)
  const room = COMPANION_HOUSING(hall)
  const used = companionHousing(friends)
  const full = fillParty(save, friends)
  const ok = canEnter(save, pick.id, pick.tier)
  // Only the first closed one shows the way, or the same button would stand there three times.
  const shut = DUNGEONS.find((d) => !canEnter(save, d.id, 1).ok)
  const foes = dungeonLevel(DUNGEONS.findIndex((d) => d.id === pick.id), pick.tier)
  const gear = gearLevel(save)
  const change = (kind: TroopKind, by: number) => setFriends((f) => ({ ...f, [kind]: Math.max(0, (f[kind] ?? 0) + by) }))
  const owned = TROOP_KINDS.filter((k) => save.army[k] > 0)
  return (
    <Panel sign="dungeons" title="Wilds" intro={`You can stand up ${DUNGEON_REVIVES} times in a run. If you fall or flee you keep all gear and ore, and half of the stone and ember. On the way lie two mazes, barred until you solve the riddle of their lanterns.`} onClose={onClose}>
      <FullVaults save={save} />
      {save.hero.bag.length > BAG_LIMIT - 5 && (
        <Note bad>
          {save.hero.bag.length < BAG_LIMIT ? `Your bag holds ${save.hero.bag.length} of ${BAG_LIMIT} pieces. Once it is full, the` : 'Your bag is full. The'} weakest spare piece is salvaged for each new one.
        </Note>
      )}
      <ul>
        {DUNGEONS.map((d, index) => {
          const open = canEnter(save, d.id, 1)
          const next = save.dungeons[d.id]
          return (
            <Row key={d.id}>
              <p className="flex flex-wrap items-baseline gap-x-2"><span className="font-semibold">{d.name}</span> <span className="text-sm text-[var(--lh-gold)]">{d.biome}</span></p>
              <p className="text-sm text-[var(--lh-soft)]">
                {d.blurb} Boss: {BOSSES[d.boss].name}.
              </p>
              {open.ok ? (
                <div className="flex flex-wrap gap-2">
                  {TIERS.map((name, i) => {
                    const tier = i + 1
                    const can = canEnter(save, d.id, tier)
                    return (
                      <Button key={name} disabled={!can.ok} aria-pressed={pick.id === d.id && pick.tier === tier} onClick={() => setPick({ id: d.id, tier })} title={can.ok ? undefined : can.reason}>
                        {name}
                        <span className="ml-2 text-sm font-normal text-[var(--lh-soft)]">{save.dungeons[d.id] >= tier ? 'cleared' : `foes ${dungeonLevel(index, tier)}`}</span>
                      </Button>
                    )
                  })}
                </div>
              ) : (
                <div className="grid justify-items-start gap-2">
                  <Why result={open} />
                  {d === shut && <Better kind="hall" need={d.hall} />}
                </div>
              )}
              {open.ok && (
                <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-[var(--lh-soft)]">
                  Ore: <OreAt level={dungeonLevel(index, pick.id === d.id ? pick.tier : 1)} /> <span className="ml-3">Boss:</span> <Price gain cost={{ sigils: bossSigils(dungeonLevel(index, pick.id === d.id ? pick.tier : 1)) }} />
                </p>
              )}
              {open.ok && next + 1 < TIERS.length && (
                <p className="text-sm text-[var(--lh-soft)]">
                  Clear {TIERS[next]} to open {TIERS[next + 1]}.
                </p>
              )}
            </Row>
          )
        })}
      </ul>
      <Head>Companions</Head>
      <p className="text-sm text-[var(--lh-soft)]">
        {used} of {room} places taken. They follow you and only come back if they live.
      </p>
      {!owned.length && <p className="mt-1 text-sm">No troops in camp. You can go alone.</p>}
      {owned.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          <Button disabled={companionHousing(full) <= used} onClick={() => setFriends(full)}>
            Take as many as fit
          </Button>
          <Button disabled={!used} onClick={() => setFriends({})}>
            Take nobody
          </Button>
        </div>
      )}
      <ul className="mt-2 grid gap-2">
        {owned.map((kind) => {
          const n = friends[kind] ?? 0
          return (
            <li key={kind} className="flex items-center gap-2 text-sm">
              <TroopIcon kind={kind} className="size-8" />
              <span className="flex-1">
                {TROOPS[kind].name}, {n} of {save.army[kind]}
              </span>
              <Button disabled={n === 0} onClick={() => change(kind, -1)} aria-label={`Leave one ${TROOPS[kind].name} at home`}>
                -
              </Button>
              <Button disabled={n >= save.army[kind] || used + TROOPS[kind].housing > room} onClick={() => change(kind, 1)} aria-label={`Take one ${TROOPS[kind].name} along`}>
                +
              </Button>
            </li>
          )
        })}
      </ul>
      {/* Always in sight, however long the list above gets. */}
      <div className="lh-foot -mx-4 mt-3 px-4 py-3">
        {ok.ok && gear < foes && (
          <p className="mb-2 text-sm text-[#ffb09a]">
            Foes here are level {foes}, your gear suits level {gear}. {betterInBag(save) ? 'There is better in your bag: see Hero.' : `${levelOf(save, 'workbench') ? 'Craft' : 'Find'} something better first${used ? '' : ', or bring companions'}.`}
          </p>
        )}
        <Button main className="w-full" disabled={!ok.ok} onClick={() => game.startDungeon(pick.id, pick.tier, friends)}>
          Enter {DUNGEONS.find((d) => d.id === pick.id)!.name}, {TIERS[pick.tier - 1]}
        </Button>
        <Why result={ok} />
      </div>
    </Panel>
  )
}

const MAP_COLORS: Partial<Record<BuildingKind, string>> = {
  hall: '#ffc860', wall: '#857a6c', stonevault: '#d0c8bc', quarry: '#999084', embervault: '#ff8a36', emberwell: '#b8602a',
  arrow: '#ff5a4a', cannon: '#ff5a4a', bombard: '#d02a5a', frost: '#5ab8ff',
}
function BaseMap({ base }: { base: EnemyBase }) {
  return (
    <svg viewBox={`0 0 ${GRID} ${GRID}`} className="size-28 shrink-0 rounded-xl bg-[#2d3a2c]" role="img" aria-label={`Layout of ${base.name}`}>
      {base.buildings.map((b) => (
        <rect key={`${b.x},${b.y}`} x={b.x + 0.05} y={b.y + 0.05} width={BUILDINGS[b.kind].size - 0.1} height={BUILDINGS[b.kind].size - 0.1} fill={MAP_COLORS[b.kind] ?? '#5e5348'} />
      ))}
    </svg>
  )
}

export function RaidPanel({ onClose }: Close) {
  const game = useGame()
  const { save } = game
  const wins = save.campaign.join()
  const hall = hallLevel(save)
  // Only these three decide the maps, and the panel renders four times a second.
  // oxlint-disable-next-line react/exhaustive-deps, react/memo-dependencies
  const { camps, scouted } = useMemo(() => ({ camps: save.campaign.map((_, i) => campaignBase(save, i)), scouted: scoutBase(save) }), [wins, save.scoutSeed, hall])
  const gear = gearLevel(save)
  const ready = TROOP_KINDS.reduce((n, k) => n + save.army[k], 0)
  const again = missing(save, scoutCost(save))
  const card = (base: EnemyBase, stars: number | null, go: () => void) => (
    <div className="flex gap-3">
      <BaseMap base={base} />
      <div className="grid flex-1 content-start gap-1">
        <p className="font-semibold">{base.name}</p>
        <p className="text-sm text-[var(--lh-soft)]">
          Hall level {base.level}, {base.guards} guards
        </p>
        {gear < guardLevel(base) && <p className="text-sm text-[#ffb09a]">Guards are level {guardLevel(base)}, your gear suits level {gear}.</p>}
        <p className="flex flex-wrap gap-x-3 text-sm">
          <Price cost={{ stone: base.stone, ember: base.ember }} /> <OreAt level={guardLevel(base)} />
        </p>
        <div className="flex items-center justify-between gap-2">
          {stars !== null ? <Stars n={stars} size="text-xl" /> : <span />}
          <Button main onClick={go} aria-label={`Raid ${base.name}`}>
            Raid
          </Button>
        </div>
      </div>
    </div>
  )
  return (
    <Panel sign="raids" title="Raids" intro="One star for half the base, one for its hall, one for everything. You fight in person beside your troops." onClose={onClose}>
      <FullVaults save={save} />
      <p className="lh-chip px-3 py-2 text-sm">{ready ? `${plural(ready, 'troop')} ready to march.` : 'No troops ready. You can go alone, but towers hit hard. Train some under Army.'}</p>
      <p className="mt-2 text-sm text-[var(--lh-soft)]">On the maps: gold is the hall, red shoots, blue slows, grey and orange hold loot.</p>
      <Head>Scouted hold</Head>
      <p className="mb-2 text-sm text-[var(--lh-soft)]">You can raid it once, however it ends. Every star gives ore, all three a sigil.</p>
      {card(scouted, null, () => game.startScouted())}
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <Button disabled={!again.ok} onClick={() => game.rescout()}>
          Scout another <Price cost={scoutCost(save)} save={save} />
        </Button>
        <Why result={again} />
      </div>
      <Head>Raider camps</Head>
      <p className="text-sm text-[var(--lh-soft)]">Win one to open the next. The first win and the first three stars give a sigil each, and every new star gives ore. Beaten camps pay a fifth.</p>
      <ul>
        {camps.map((base, i) => (
          <Row key={base.name}>{campaignOpen(save, i) ? card(base, save.campaign[i]!, () => game.startCamp(i)) : <p className="text-sm text-[var(--lh-soft)]">{base.name}, hall level {base.level}. Win {camps[i - 1]!.name} first.</p>}</Row>
        ))}
      </ul>
    </Panel>
  )
}

export function DefencePanel({ onClose }: Close) {
  const game = useGame()
  const { save } = game
  const towers = (['arrow', 'cannon', 'bombard', 'frost'] as const).filter((k) => levelOf(save, k) > 0)
  const garrison = TROOP_KINDS.reduce((n, k) => n + (k === 'sapper' ? 0 : save.army[k]), 0)
  return (
    <Panel sign="defence" title="Defence" intro="Raiders come three waves deep and from any side. They only take a share of what is in the vaults they break." onClose={onClose}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-[var(--lh-soft)]">Next attack</dt>
        <dd>{attacksEnabled(save) ? `in ${clock(save.nextAttack)}` : 'after your first cleared run in the wilds'}</dd>
        <dt className="text-[var(--lh-soft)]">Raider threat</dt>
        <dd>{save.threat}, grows with every attack you beat and falls when the hold does</dd>
        <dt className="text-[var(--lh-soft)]">Towers</dt>
        <dd>{towers.length ? towers.map((k) => plural(save.buildings.filter((b) => b.kind === k && b.level > 0).length, BUILDINGS[k].name)).join(', ') : 'none yet'}</dd>
        <dt className="text-[var(--lh-soft)]">Walls</dt>
        <dd>{countOf(save, 'wall') || 'none yet'}</dd>
        <dt className="text-[var(--lh-soft)]">Garrison</dt>
        <dd>{garrison ? `${plural(garrison, 'troop')}, they recover after the fight` : 'none'}{save.army.sapper > 0 && `. Sappers stay out of it`}</dd>
      </dl>
      <Head>Light the beacon</Head>
      <p className="text-sm text-[var(--lh-soft)]">Calls the raiders now. What they carry off depends on the vaults they break, hall included: at most a fifth of your stone and ember. Buildings repair themselves.</p>
      <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm">
        If the hold stands you earn <Price gain cost={{ stone: defenceReward(save), ember: defenceReward(save) }} />
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button main onClick={() => game.startDefence()}>
          Call them and fight
        </Button>
        <Button onClick={() => game.standBack()}>Call them and leave it to the garrison</Button>
      </div>
      <Head>Battle log</Head>
      {!save.reports.length && <p className="text-sm text-[var(--lh-soft)]">No raids or attacks yet.</p>}
      <ul>
        {save.reports.map((r) => (
          <Row key={r.id}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-semibold">
                {r.type === 'raid' ? `Raid on ${r.title}` : r.stars === 0 ? 'Attack beaten back' : 'The hold was raided'}
              </span>
              <span className="text-[var(--lh-soft)]">{new Date(r.at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</span>
            </div>
            <p className="text-sm text-[var(--lh-soft)]">
              {Math.round(r.destruction * 100)}% destroyed{r.type === 'raid' && `, ${r.stars} ${r.stars === 1 ? 'star' : 'stars'}`}, stone {r.stone >= 0 ? '+' : ''}
              {num(r.stone)}, ember {r.ember >= 0 ? '+' : ''}
              {num(r.ember)}
              {!!r.sigils && `, sigils +${r.sigils}`}
              {oresIn(r.ores ?? {}).map((t) => `, ${t.name} +${r.ores![t.ore]}`).join('')}
              {r.type === 'defence' && !r.heroPresent && ', without you'}
              {paidAndLost(r) && `. ${paidAndLost(r)}`}
            </p>
          </Row>
        ))}
      </ul>
    </Panel>
  )
}
