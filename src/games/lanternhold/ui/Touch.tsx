import { useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import type { Battle } from '../game'
import { PLAYER, RALLY_COOLDOWN, standing, type Tap } from '../rules/battle'
import type { Item } from '../rules/types'
import { useGame } from './context'
import { ItemIcon, SignIcon, type Sign } from './icons'

/** Keeps the finger with its button when it slides off. */
function capture(e: PointerEvent) {
  try {
    e.currentTarget.setPointerCapture(e.pointerId)
  } catch {
    // The finger is already gone again; the release has been or will be reported.
  }
}

/** Pixels from the middle of the stick to full speed. */
const THROW = 44

/** Walks the hero. The finger may leave the square and still steers. */
export function Stick() {
  const game = useGame()
  const base = useRef<HTMLButtonElement>(null)
  const [knob, setKnob] = useState({ x: 0, y: 0 })
  const finger = useRef<number | null>(null)
  const steer = (x: number, y: number) => {
    const long = Math.max(1, Math.hypot(x, y) / THROW)
    const at = { x: x / long, y: y / long }
    setKnob(at)
    game.input.steer(at.x / THROW, at.y / THROW)
  }
  const follow = (e: PointerEvent) => {
    if (finger.current !== e.pointerId) return
    const r = base.current!.getBoundingClientRect()
    steer(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2)
  }
  const drop = (e: PointerEvent) => {
    if (finger.current !== e.pointerId) return
    finger.current = null
    steer(0, 0)
  }
  return (
    <button
      ref={base}
      type="button"
      tabIndex={-1}
      aria-label="Stick to walk"
      className="lh-chip lh-pad lh-stick relative rounded-full"
      onPointerDown={(e) => {
        if (finger.current !== null) return
        finger.current = e.pointerId
        follow(e)
        capture(e)
      }}
      onPointerMove={follow}
      onPointerUp={drop}
      onPointerCancel={drop}
      onLostPointerCapture={drop}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span aria-hidden className="lh-button absolute! top-1/2 left-1/2 size-13 rounded-full! p-0!" data-main style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }} />
    </button>
  )
}

function Pad({ down, up, off, left = 0, total = 1, main, children }: { down: () => void; up?: () => void; /** Rested, but of no use right now. */ off?: boolean; left?: number; total?: number; main?: boolean; children: ReactNode }) {
  const release = () => up?.()
  return (
    <button
      type="button"
      data-main={main}
      className="lh-button lh-pad lh-key relative grid place-items-center p-0! text-sm"
      onPointerDown={(e) => {
        down()
        capture(e)
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className={`relative z-10 ${off ? 'lh-off' : ''}`}>{left > 1 ? `${Math.ceil(left)}s` : children}</span>
      {left > 0 && <span aria-hidden className="lh-cool absolute inset-0" style={{ '--left': Math.min(1, left / total) } as CSSProperties} />}
    </button>
  )
}

function Face({ sign, item, children }: { sign?: Sign; item?: Item; children: string }) {
  return (
    <span className="grid justify-items-center text-xs leading-tight">
      {sign && <SignIcon of={sign} className="size-7" />}
      {item && <ItemIcon base={item.base} tier={item.tier} className="size-7" />}
      {children}
    </span>
  )
}

/** Blade, bow and skills for the right thumb. Aiming is automatic. */
export function Pads({ battle }: { battle: Battle }) {
  const { input } = useGame()
  const { world } = battle
  const c = world.control!
  const blade = c.loadout.blade.item ?? undefined
  const bow = c.loadout.bow.item ?? undefined
  const hero = world.hero!
  const fallen = hero.hp <= 0
  const tap = (what: Tap) => () => input.tap(what)
  return (
    <div className="grid grid-cols-[repeat(3,auto)] gap-1.5 justify-self-end">
      <Pad off={fallen || hero.hp >= hero.maxHp} down={tap('potion')} left={c.potion} total={c.loadout.potionCooldown}><Face sign="potion">Potion</Face></Pad>
      <Pad off={fallen} down={tap('special')} left={c.special} total={c.loadout.special.cooldown}><Face sign={c.loadout.special.power === 'flare' ? 'flare' : 'relic'}>Special</Face></Pad>
      {battle.type === 'raid' || standing(world, PLAYER) > 0 ? <Pad off={fallen || standing(world, PLAYER) === 0} down={tap('rally')} left={c.rallyCooldown} total={RALLY_COOLDOWN}><Face sign="rally">Rally</Face></Pad> : <span />}
      <Pad off={fallen} down={tap('roll')} left={c.rollCooldown} total={c.loadout.rollCooldown}><Face sign="roll">Roll</Face></Pad>
      <Pad off={fallen || c.arrows === 0} down={() => input.pad('ranged', true)} up={() => input.pad('ranged', false)}><Face item={bow}>Bow</Face></Pad>
      <Pad main off={fallen} down={() => input.pad('melee', true)} up={() => input.pad('melee', false)}><Face item={blade}>Blade</Face></Pad>
    </div>
  )
}
