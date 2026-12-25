import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import type { Battle } from '../game'
import { keycap } from '../input'
import { BLADE_TAPS, DRAUGHTS, destruction, draughtWait, FOE, LIGHT, PLAYER, QUIVER, SPELLS, RALLY_COOLDOWN, SOLID, standing, worldStars, STONE_REACH, type Draught, type Spell, type Tap, type World } from '../rules/battle'
import { armySpent } from '../rules/campaign'
import { BOSSES, isBoss, TROOP_KINDS, TROOPS } from '../rules/units'
import { useGame } from './context'
import { oresIn } from './gear'
import { ITEM_BASES } from '../rules/items'
import { helpWith, type Hue } from '../rules/puzzle'
import type { Item } from '../rules/types'
import { BossIcon, ItemIcon, SignIcon, TroopIcon, type Sign } from './icons'
import { Bar, Button, clock, Gem, num, Stars, Twice } from './kit'
import { Pads, Stick } from './Touch'

export function BattleHud({ battle }: { battle: Battle }) {
  const game = useGame()
  const { world } = battle
  const hero = world.hero
  const c = world.control
  const boss = world.units.find((u) => u.boss && !u.asleep && u.hp > 0)
  // The last fall takes the count below zero.
  const revives = Math.max(0, c?.lives ?? 0)
  const down = !!hero && hero.hp <= 0
  const low = !!hero && hero.hp < hero.maxHp * 0.3
  return (
    <>
      <div className="lh-vignette absolute inset-0 -z-10" data-low={low} />
      <div className="lh-over absolute top-(--lh-t) right-(--lh-r) left-(--lh-l) flex items-start justify-between gap-4 max-sm:flex-wrap max-sm:gap-2">
        <div className="lh-chip grid gap-1 px-3 py-2 max-sm:max-w-[42%]">
          <p className="lh-title">{battle.title}</p>
          <Status battle={battle} />
        </div>
        {/* An upright phone has no room beside the map, so the clues get a line of their own. */}
        <div className="lh-chip order-last w-full px-3 py-1.5 empty:hidden sm:hidden [@media(height<32rem)]:hidden"><Riddle world={world} /></div>
        {boss && isBoss(boss.kind) && (
          <div className="flex w-[min(34rem,48vw)] items-center max-sm:order-last max-sm:w-full">
            <span className="lh-medal relative z-10 -mr-5 size-18 max-lg:size-13">
              <BossIcon kind={boss.kind} className="size-14 max-lg:size-10" />
            </span>
            <div className="lh-chip min-w-0 flex-1 py-1.5 pr-3 pl-7">
              <p className="flex flex-wrap items-baseline gap-x-3">
                <span className="lh-title text-lg leading-tight">{BOSSES[boss.kind].name}</span>
                <span className="text-sm text-[var(--lh-soft)]">{BOSSES[boss.kind].title}</span>
              </p>
              <Bar className="lh-notched mt-1 h-4" share={boss.hp / boss.maxHp} color="#d8402e" label="Boss health" />
            </div>
          </div>
        )}
        <div className="flex flex-col items-end gap-3">
          <div className="lh-top pointer-events-auto flex gap-2 max-sm:gap-1 whitespace-nowrap">
            {/* A stray click in the heat of a raid must not end it. */}
            {battle.type === 'raid' && (world.started ? <Twice ask="Really end it?" onConfirm={() => game.leaveBattle()}>End raid</Twice> : <Button onClick={() => game.leaveBattle()}>Go home</Button>)}
            <Button onClick={() => game.setPaused(true)}>Pause</Button>
          </div>
          {world.dungeon && <MiniMap world={world} />}
        </div>
      </div>

      <Notice battle={battle} />

      {hero && c && (
        <div className={`lh-low absolute ${game.touch ? 'lh-thumbs' : 'flex flex-wrap items-end justify-center gap-3'}`}>
          {game.touch && <Stick />}
          <div className={game.touch ? 'lh-between flex flex-wrap items-end justify-center gap-2' : 'contents'}>
            <div className="lh-chip lh-health flex w-80 items-center gap-3 p-2.5 max-sm:w-64">
              <span className="lh-medal lh-face size-16" data-low={low}>
                <SignIcon of="hero" className="size-13" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="lh-blood relative h-6">
                  <Bar className="h-full!" share={hero.hp / hero.maxHp} color={low ? '#ff4a3a' : '#d8402e'} label="Health" />
                  <span className="lh-count inset-0 grid place-items-center text-sm!">
                    <span>{Math.max(0, Math.ceil(hero.hp))} of {hero.maxHp}{Number.isFinite(c.lives) && <span aria-hidden className="lh-brief">, {revives} {revives === 1 ? 'revive' : 'revives'}</span>}</span>
                  </span>
                </div>
                <div className="lh-meters mt-2 grid gap-x-4 gap-y-1.5">
                <div className="flex items-center gap-0.5">
                  <span className="mr-2 w-9 text-xs text-[var(--lh-soft)]">Arrows</span>
                  <span className="sr-only">{c.arrows}</span>
                  {Array.from({ length: QUIVER }, (_, i) => (
                    <span key={i} className="h-2 flex-1 rounded-full" style={{ background: i < c.arrows ? '#ffe2a8' : '#3c352d' }} />
                  ))}
                </div>
                <div className="flex items-center gap-0.5">
                  <span className="mr-2 w-9 text-xs text-[var(--lh-soft)]">Light</span>
                  <Bar className="h-2! flex-1" share={c.light / LIGHT} color="#ffe08a" label="Light for spells" />
                </div>
                </div>
                {Number.isFinite(c.lives) && (
                  <p className="lh-below mt-1 text-xs text-[var(--lh-soft)]">
                    {revives} {revives === 1 ? 'revive' : 'revives'} left
                  </p>
                )}
              </div>
            </div>
            {!game.touch && <div className="lh-chip flex items-center gap-3 px-3 py-2">
              <div className="flex gap-1">
              <Skill sign="roll" label="Roll" hint="Space" off={down} left={c.rollCooldown} total={c.loadout.rollCooldown} />
              <Skill sign="potion" label="Potion" hint="Z" off={down || hero.hp >= hero.maxHp} left={c.potion} total={c.loadout.potionCooldown} />
              <Skill sign={c.loadout.special.power === 'flare' ? 'flare' : 'relic'} label="Special" hint="Q" off={down} left={c.special} total={c.loadout.special.cooldown} />
              {(battle.type === 'raid' || standing(world, PLAYER) > 0) && <Skill sign="rally" label="Rally" hint="H" off={down || standing(world, PLAYER) === 0} left={c.rallyCooldown} total={RALLY_COOLDOWN} />}
              </div>
              <Belt battle={battle} />
            </div>}
            {game.touch && <Belt battle={battle} />}
            {battle.type === 'raid' && <Troops world={world} />}
          </div>
          {game.touch && <Pads battle={battle} />}
        </div>
      )}
    </>
  )
}

/** Each number stays with its picture when a narrow card wraps. */
function Purse({ world }: { world: World }) {
  return (['stone', 'ember'] as const).map((kind) => (
    <span key={kind} className="flex items-center gap-1">
      <Gem kind={kind} />
      {num(world.loot[kind])}
    </span>
  ))
}

function Status({ battle }: { battle: Battle }) {
  const { world } = battle
  if (battle.type === 'dungeon') {
    return (
      <>
      {/* On a low screen it wraps early: messages stand right beside this card. */}
      <p className="flex flex-wrap items-center gap-x-3 text-sm [@media(height<32rem)]:max-w-48">
        <Purse world={world} />
        <span className="whitespace-nowrap">
          {world.loot.items.length} {world.loot.items.length === 1 ? 'item' : 'items'}
        </span>
        {world.loot.sigils > 0 && (
          <span className="flex items-center gap-1" title={world.loot.sigils === 1 ? 'sigil' : 'sigils'}>
            <Gem kind="sigils" />
            <span className="sr-only">{world.loot.sigils === 1 ? 'sigil' : 'sigils'}</span>
            {world.loot.sigils}
          </span>
        )}
        {oresIn(world.loot.ores).map((t) => (
          <span key={t.ore} className="flex items-center gap-1" title={t.name}>
            <Gem kind={t.ore} />
            <span className="sr-only">{t.name}</span>
            {world.loot.ores[t.ore]}
          </span>
        ))}
      </p>
      <div className="lh-clues max-sm:hidden [@media(height<32rem)]:block"><Riddle world={world} /></div>
      </>
    )
  }
  const share = destruction(world)
  return (
    <div className="grid gap-1 text-sm">
      <p className="flex flex-wrap items-center gap-x-3">
        {/* Stars are a prize for the attacker, so a defence shows none, like its result. */}
        {battle.type === 'raid' && <Stars n={worldStars(world)} size="text-xl" />}
        <span>{Math.floor(share * 100)}% {battle.type === 'raid' ? 'destroyed' : 'lost'}</span>
      </p>
      <p>{world.started ? `${clock(world.timeLimit - world.time)} left` : 'Not started'}</p>
      {battle.type === 'raid' ? (
        <p className="flex flex-wrap items-center gap-x-3">
          <Purse world={world} />
        </p>
      ) : (
        <p>
          {standing(world, FOE)} {standing(world, FOE) === 1 ? 'raider' : 'raiders'}, {world.spawns.length} to come
        </p>
      )}
    </div>
  )
}

const HUE_CSS: Record<Hue, string> = { amber: '#ffa030', blue: '#4a9aff', green: '#5ae06a', rose: '#ff5aa8' }
/** The clues of the maze the hero stands in. Whoever is down reads the notice instead, which needs the room on a phone. */
function Riddle({ world }: { world: World }) {
  const d = world.dungeon
  const hero = world.hero
  if (!d || !hero || hero.hp <= 0) return null
  const p = d.puzzles.find((o) => {
    const r = d.rooms[o.room]!
    return hero.x >= r.x && hero.y >= r.y && hero.x < r.x + r.w && hero.y < r.y + r.h
  })
  if (!p) return null
  if (p.solved) return <p className="text-sm text-[#7ae088]">The maze is solved. The bars are down.</p>
  const help = helpWith(p)
  const far = (s: { x: number; y: number }) => Math.hypot(s.x - hero.x, s.y - hero.y)
  const near = p.stones.reduce((a, b) => (far(b) < far(a) ? b : a))
  return (
    <section aria-label="Riddle of the maze" className="grid gap-1 text-sm sm:mt-1 sm:max-w-72 sm:border-t sm:border-[var(--lh-bronze)] sm:pt-1.5">
      {/* On a phone the hint takes the place of this line, or the card would cover the hero. */}
      <p className={help ? 'max-sm:hidden' : ''}>The way on is barred. Strike the {p.stones.length} lanterns with your blade{p.kind === 'order' ? ', in the right order' : ''}.</p>
      <ul className="text-[var(--lh-soft)]">{p.clues.map((c) => <li key={c}>{c}</li>)}</ul>
      <ul className="flex flex-wrap gap-x-3 gap-y-1">
        {p.stones.map((s) => (
          <li key={s.hue} className="flex items-center gap-1">
            <span aria-hidden className="size-3 rounded-full border-2" style={{ borderColor: HUE_CSS[s.hue], background: s.lit ? HUE_CSS[s.hue] : 'transparent' }} />
            <span className={s === near && far(s) < STONE_REACH ? 'text-[var(--lh-gold)] underline underline-offset-3' : ''}>{s.hue}</span>
            <span className="sr-only">{s.lit ? ', burning' : ', dark'}{s === near && far(s) < STONE_REACH ? ', beside you' : ''}</span>
          </li>
        ))}
      </ul>
      {help && <p className="text-[var(--lh-gold)]">Stuck? Next is {help.hue}, where sparks rise.</p>}
    </section>
  )
}

function Notice({ battle }: { battle: Battle }) {
  const { touch } = useGame()
  const { world } = battle
  const hero = world.hero
  const closed = world.dungeon?.chests.filter((chest) => !chest.open).length ?? 0
  let text = ''
  if (world.outcome) text = world.outcome === 'lost' ? 'You have fallen' : 'It is over'
  else if (hero && hero.hp <= 0) text = `You are down. Back in ${clock(world.control!.downTimer)}`
  else if (world.dungeon?.portal) text = `The way out is open. Collect the loot and step into the light.${closed ? ` ${closed === 1 ? 'One chest is' : `${closed} chests are`} still closed.` : ''}`
  else if (battle.type === 'raid' && !world.started && armySpent(world)) text = 'You came alone. The raid begins with the first blow.'
  else if (battle.type === 'raid' && !world.started) text = `Pick a troop and ${touch ? 'tap' : 'click'} the ground, or hold for more. Red ground is too close.`
  else if (battle.type === 'raid' && armySpent(world) && standing(world, PLAYER) === 0 && Object.keys(world.fallen).length) text = 'All troops are gone. Fight on or end the raid.'
  else if (battle.type === 'defence' && world.time < 3) text = 'Here they come. Keep them away from the hall.'
  if (!text) return null
  const boss = world.units.some((u) => u.boss && !u.asleep && u.hp > 0)
  return (
    <output className={`lh-chip lh-notice absolute inset-x-4 top-[22%] mx-auto w-fit max-w-3xl px-5 py-2.5 text-center font-semibold text-balance max-lg:top-36 ${boss ? 'max-sm:top-[calc(var(--lh-t)+17rem)]' : 'max-sm:top-[calc(var(--lh-t)+11rem)] [@media(height<32rem)]:inset-x-[calc(max(var(--lh-l),var(--lh-r))+14.5rem)] [@media(height<32rem)]:top-(--lh-t) xl:top-(--lh-t)'}`}>
      {text}
    </output>
  )
}

/** Weapons to change between, brews, spells, the lock and the auto attack. */
function Belt({ battle }: { battle: Battle }) {
  const game = useGame()
  const c = battle.world.control!
  const { loadout: L } = c
  const down = battle.world.hero!.hp <= 0
  const tap = (what: Tap) => () => game.input.tap(what)
  const next = <T,>(list: T[], now: T) => list[(list.indexOf(now) + 1) % list.length]!
  const weapon = (label: string, hint: string, slot: 'blade' | 'bow', now: Item | null, then: Item | null) =>
    now && then && now !== then && (
      <Tool label={label} name={`Change ${slot}: ${ITEM_BASES[now.base]!.name} in hand, ${ITEM_BASES[then.base]!.name} next`} hint={hint} off={down} onPress={tap(slot)}>
        <ItemIcon base={now.base} tier={now.tier} className="size-9" />
      </Tool>
    )
  return (
    <div className={`lh-belt pointer-events-auto flex flex-wrap gap-x-1.5 gap-y-2 ${game.touch ? 'justify-center' : 'max-w-[25.5rem]'}`}>
      {game.touch ? weapon('Blade', '', 'blade', L.blade.item, next(L.blades, L.blade).item) : L.blades.map((kit, i) => (
        <Tool key={i} label={kit.item?.base ?? 'fists'} name={`${kit.item ? ITEM_BASES[kit.item.base]!.name : 'Bare hands'}${kit === L.blade ? ', in hand' : ''}`} hint={`${i + 1}`} off={down} on={kit === L.blade} toggle onPress={tap(BLADE_TAPS[i]!)}>
          {kit.item ? <ItemIcon base={kit.item.base} tier={kit.item.tier} className="size-9" /> : <SignIcon of="hero" className="size-9" />}
        </Tool>
      ))}
      {weapon('Bow', 'T', 'bow', L.bow.item, next(L.bows, L.bow).item)}
      <Tool label="lock" name="Target lock" hint="L" off={down} on={!!c.lock} toggle onPress={tap('lock')}>
        <SignIcon of="aim" className="size-8" />
      </Tool>
      <Tool label="auto" name="Auto attack" hint="Y" on={game.save.settings.auto} toggle onPress={() => game.toggleAuto()}>
        <SignIcon of="auto" className="size-8" />
      </Tool>
      {(Object.keys(DRAUGHTS) as Draught[]).map((kind, i) => (
        <Tool key={kind} label={kind} name={`${DRAUGHTS[kind].name}. ${DRAUGHTS[kind].text}`} hint={'XCVB'[i]!} off={down} on={c.draughts[kind].left > 0} work={c.draughts[kind].left} left={c.draughts[kind].wait} total={draughtWait(L, kind)} onPress={tap(kind)}>
          <SignIcon of={kind} className="size-8" />
        </Tool>
      ))}
      {(Object.keys(SPELLS) as Spell[]).map((spell, i) => (
        <Tool key={spell} label={game.touch ? spell : `${spell} ${SPELLS[spell].light}`} cost={SPELLS[spell].light} name={`${SPELLS[spell].name}, ${SPELLS[spell].light} light. ${SPELLS[spell].text}`} hint={'EFG'[i]!} off={down || c.light < SPELLS[spell].light} onPress={tap(spell)}>
          <SignIcon of={spell} className="size-8" />
        </Tool>
      ))}
    </div>
  )
}

/** A small round button. It never takes the focus, so the keys go on driving the hero. */
function Tool({ label, name, hint, off = false, on = false, toggle = false, work = 0, left = 0, total = 1, cost, onPress, children }: { /** Seconds it still works; counted down before the wait. */ work?: number; /** Light, shown where no key is. */ cost?: number; label: string; name: string; hint: string; off?: boolean; on?: boolean; toggle?: boolean; left?: number; total?: number; onPress: () => void; children: ReactNode }) {
  const { touch } = useGame()
  return (
    <button type="button" tabIndex={-1} aria-label={name} title={name} aria-pressed={toggle ? on : undefined} data-on={on} className="lh-tool grid cursor-pointer justify-items-center" onMouseDown={(e) => e.preventDefault()} onPointerDown={(e) => { if (e.button === 0) onPress() }} onContextMenu={(e) => e.preventDefault()}>
      <span className="lh-medal relative size-11" data-ready={left <= 0 && !off}>
        <span className={off ? 'lh-off' : ''}>{children}</span>
        {left > 0 && <span aria-hidden className="lh-cool absolute inset-0" style={{ '--left': Math.min(1, left / total) } as CSSProperties} />}
        {(work > 0 || left > 1) && <span className={`lh-count inset-0 grid place-items-center text-sm! ${work > 0 ? 'text-[var(--lh-gold)]!' : ''}`}>{Math.ceil(work > 0 ? work : left)}</span>}
        {touch && cost && <span aria-hidden className="lh-count right-0 bottom-0 text-xs!">{cost}</span>}
        {!touch && <kbd className="lh-cap lh-corner absolute z-10">{hint.length === 1 ? keycap(hint) : hint}</kbd>}
      </span>
      <span aria-hidden className="mt-1.5 text-xs leading-none text-[var(--lh-soft)] capitalize">{label}</span>
    </button>
  )
}

/** `off`: rested, but of no use right now, like a potion in full health. */
function Skill({ sign, label, hint, off, left, total }: { sign: Sign; label: string; hint: string; off: boolean; left: number; total: number }) {
  const waiting = left > 0
  return (
    <div className="grid w-17 justify-items-center text-center">
      <span className="lh-medal relative size-16" data-ready={!waiting && !off}>
        <SignIcon of={sign} className={`size-11 ${off ? 'lh-off' : ''}`} />
        {waiting && <span aria-hidden className="lh-cool absolute inset-0" style={{ '--left': Math.min(1, left / total) } as CSSProperties} />}
        {waiting && left > 1 && <span className="lh-count inset-0 grid place-items-center text-xl!">{Math.ceil(left)}s</span>}
        <kbd className="lh-cap absolute -bottom-2 z-10">{hint.length === 1 ? keycap(hint) : hint}</kbd>
      </span>
      <p className={`lh-title mt-2.5 text-sm leading-tight ${waiting || off ? 'text-[var(--lh-soft)]!' : 'text-[var(--lh-ink)]!'}`}>{label}</p>
    </div>
  )
}

function Troops({ world }: { world: World }) {
  const game = useGame()
  const kinds = TROOP_KINDS.filter((k) => world.reserve[k] !== undefined && (world.reserve[k]! > 0 || world.units.some((u) => u.kind === k && u.side === PLAYER)))
  if (!kinds.length) return null
  return (
    <div className="lh-troops pointer-events-auto flex flex-wrap justify-center gap-2">
      {kinds.map((kind) => (
        <Button key={kind} disabled={!world.reserve[kind]} aria-pressed={game.troop === kind} onClick={() => game.pickTroop(kind)}>
          <TroopIcon kind={kind} className="lh-face size-11" />
          <span className="lh-wordy block">{TROOPS[kind].name}</span>
          <span className="block text-sm font-normal text-[var(--lh-soft)]">
            {world.reserve[kind]}<span className="lh-wordy"> left</span>{!game.touch && `, Shift ${TROOP_KINDS.indexOf(kind) + 1}`}
          </span>
        </Button>
      ))}
    </div>
  )
}

/** Rooms seen so far, turned like the camera so that up is up. */
function MiniMap({ world }: { world: World }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    const d = world.dungeon
    if (!ctx || !d || !world.hero) return
    const size = 168
    const k = (size / (world.w + world.h)) * 1.38
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, size, size)
    const c = Math.SQRT1_2 * k
    ctx.setTransform(c, c, -c, c, size / 2 - c * (world.w / 2) + c * (world.h / 2), size / 2 - c * (world.w / 2) - c * (world.h / 2))
    // Rooms nobody has entered yet are only outlined, so it is clear where to go next.
    ctx.lineWidth = 0.8
    for (const r of d.rooms) {
      if (r.seen) continue
      ctx.strokeStyle = r.kind === 'boss' ? '#c0503e' : '#564d45'
      ctx.strokeRect(r.x, r.y, r.w, r.h)
    }
    const near = d.rooms.filter((r) => r.seen)
    ctx.fillStyle = '#6a6158'
    const mazes = d.rooms.filter((r) => r.kind === 'maze')
    // A maze shows only what the hero has looked into.
    const hidden = (x: number, y: number) => !d.known[y * world.w + x] && mazes.some((r) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h)
    for (const r of near) {
      // Three tiles more than the room, so the corridors out of it show.
      for (let y = Math.max(0, r.y - 4); y < Math.min(world.h, r.y + r.h + 4); y++) for (let x = Math.max(0, r.x - 4); x < Math.min(world.w, r.x + r.w + 4); x++) {
        if (world.solid[y * world.w + x] !== SOLID && !hidden(x, y)) ctx.fillRect(x, y, 1.05, 1.05)
      }
    }
    const dot = (x: number, y: number, r: number, color: string) => {
      ctx.fillStyle = color
      ctx.fillRect(x - r, y - r, r * 2, r * 2)
    }
    for (const u of world.units) if (u.side === FOE && !u.asleep && u.hp > 0) dot(u.x, u.y, u.boss ? 1.6 : 0.8, '#ff5a4a')
    for (const chest of d.chests) if (!chest.open && near.some((r) => chest.x > r.x && chest.y > r.y && chest.x < r.x + r.w && chest.y < r.y + r.h) && !hidden(Math.floor(chest.x), Math.floor(chest.y))) dot(chest.x, chest.y, 1.2, '#ffc860')
    for (const p of d.puzzles) for (const s of p.stones) if (!p.solved && d.known[Math.floor(s.y) * world.w + Math.floor(s.x)]) dot(s.x, s.y, 1, HUE_CSS[s.hue])
    if (d.portal) dot(d.portal.x, d.portal.y, 1.6, '#ffe2a8')
    dot(world.hero.x, world.hero.y, 1.3, '#ffffff')
  })
  return <canvas ref={ref} width={168} height={168} className="lh-map lh-chip max-sm:size-28 [@media(height<32rem)]:size-28" aria-label="Map. Outlined rooms are unexplored, the red one holds the boss" />
}
