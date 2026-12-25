import { useEffect, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { raidersNear } from '../rules/campaign'
import { capacity, missing, RESOURCES } from '../rules/economy'
import { gearTier, isOre, ORES } from '../rules/tiers'
import type { Cost, Outcome, Result, SaveState } from '../rules/types'
import { useGame } from './context'
import { SignIcon, type Sign } from './icons'

export const num = (n: number) => Math.floor(n).toLocaleString('en')

/** The result of a defence is what is left over, which alone looks like a hold that was never paid. */
export function paidAndLost(o: Pick<Outcome, 'stone' | 'ember' | 'reward'>): string | null {
  if (!o.reward) return null
  const { stone, ember } = o.reward
  const lost = { stone: stone - o.stone, ember: ember - o.ember }
  if (lost.stone + lost.ember <= 0) return null
  // A full vault takes no pay, and raiders may only have reached one of the two.
  const list = (r: { stone: number; ember: number }) => (['stone', 'ember'] as const).filter((k) => r[k] > 0).map((k) => `${num(r[k])} ${k}`).join(' and ')
  const earned = list(o.reward)
  return `${earned && `You earned ${earned} for holding out. `}The raiders carried off ${list(lost)}.`
}

export function clock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds))
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60 ? `${s % 60}s` : ''}`.trim()
  if (s < 86400) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60) ? `${Math.floor((s % 3600) / 60)}m` : ''}`.trim()
  return `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600) ? `${Math.floor((s % 86400) / 3600)}h` : ''}`.trim()
}

export function Button({ main, danger, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { main?: boolean; danger?: boolean }) {
  return <button type="button" data-main={main} data-danger={danger} className={`lh-button ${className}`} {...rest} />
}

const KINDS = ['stone', 'ember', 'sigils', ...ORES] as const
type Kind = (typeof KINDS)[number]
const kindName = (k: Kind) => (isOre(k) ? gearTier(ORES.indexOf(k) + 1).name : k)
export const Gem = ({ kind }: { kind: Kind }) => <SignIcon of={kind} className="size-5" />

/** A price; parts the player cannot pay turn red. `gain` marks what comes in instead. */
export function Price({ cost, save, gain }: { cost: Cost; save?: SaveState; gain?: boolean }) {
  const parts = KINDS.filter((k) => cost[k])
  if (!parts.length) return <span>Free</span>
  return (
    <span className="lh-price inline-flex flex-wrap items-center gap-x-3 gap-y-1">
      {parts.map((k) => {
        const short = save && !missing(save, { [k]: cost[k] }).ok
        return (
          <span key={k} className={`inline-flex items-center gap-1 ${short ? 'text-[#ff9a8a]' : ''}`} title={kindName(k)}>
            <Gem kind={k} />
            {gain && '+'}
            {num(cost[k]!)}
            <span className="sr-only">{kindName(k)}</span>
          </span>
        )
      })}
    </span>
  )
}

export const Head = ({ children }: { children: ReactNode }) => <h3 className="lh-head mt-5 mb-2 font-semibold first:mt-0">{children}</h3>
/** A list entry that stands by itself. */
export const Row = ({ children }: { children: ReactNode }) => <li className="lh-card mb-2 grid gap-2 p-3">{children}</li>
export const Note = ({ children, bad }: { children: ReactNode; bad?: boolean }) => <p className={`lh-card mb-2 px-3 py-2 text-sm ${bad ? 'border-[#ff9a7a]!' : ''}`}>{children}</p>

export function Tabs<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Record<T, string>; onChange: (value: T) => void }) {
  return (
    <fieldset aria-label={label} className="lh-tabs mb-3">
      {(Object.entries(options) as [T, string][]).map(([id, text]) => (
        <Button key={id} aria-pressed={value === id} className="flex-1" onClick={() => value !== id && onChange(id)}>
          {text}
        </Button>
      ))}
    </fieldset>
  )
}

export function Bar({ share, color, label, className = '' }: { share: number; color: string; label: string; className?: string }) {
  const value = Math.round(Math.min(1, Math.max(0, share)) * 100)
  return <progress aria-label={label} value={value} max={100} className={`lh-bar h-3 ${className}`} style={{ '--fill': color } as CSSProperties} />
}

export const Why = ({ result }: { result: Result }) => (result.ok ? null : <p className="text-sm text-[#ffb09a]">{result.reason}</p>)

export function Stars({ n, size = 'text-2xl' }: { n: number; size?: string }) {
  return (
    <span className={`${size} leading-none`}>
      <span className="sr-only">{n} of 3 stars</span>
      {[1, 2, 3].map((i) => (
        <svg key={i} aria-hidden viewBox="0 0 24 24" className="inline-block size-[1.15em]" fill={i <= n ? '#ffc23e' : '#2f2720'} stroke={i <= n ? '#8a4e0c' : '#7e6f60'} strokeWidth="1.6" strokeLinejoin="round">
          <path d="m12 2 3 6.6 7.2.8-5.4 4.8 1.6 7.1L12 17.7l-6.4 3.6 1.6-7.1L1.8 9.4 9 8.6Z" />
          {i <= n && <path d="m12 4.4 2.3 5 5.2.6-7.5 1.6Z" fill="#fff0b8" stroke="none" />}
        </svg>
      ))}
    </span>
  )
}

/** Said before a trip that brings loot home. */
export function FullVaults({ save }: { save: SaveState }) {
  const full = RESOURCES.filter((r) => save.resources[r] >= capacity(save, r) * 0.9)
  if (!full.length) return null
  return <Note bad>Your {full.join(' and ')} storage is nearly full. Loot that does not fit is lost, so spend some first.</Note>
}

/**
 * For buttons that change their meaning under the finger. The second half of a double tap was meant
 * for what stood there before, so it does not count. Keys and screen readers are never held up.
 */
export function useSettled(meaning: unknown) {
  const shown = useRef({ meaning, at: 0 })
  useEffect(() => {
    shown.current = { meaning, at: performance.now() }
  }, [meaning])
  return (e: MouseEvent) => e.detail === 0 || performance.now() - shown.current.at >= 350
}

/** Asks once more where a click cannot be undone, and calms down after three seconds. */
export function useSure(onConfirm: () => void) {
  const [sure, setSure] = useState(false)
  const settled = useSettled(sure)
  useEffect(() => {
    if (!sure) return
    const timer = window.setTimeout(() => setSure(false), 3000)
    return () => window.clearTimeout(timer)
  }, [sure])
  const click = (e: MouseEvent) => {
    if (!settled(e)) return
    setSure(!sure)
    if (sure) onConfirm()
  }
  return { sure, click }
}

/** Keeps the wider of its two texts as its width, or the button beside it would slide under the pointer. */
export function Twice({ children, ask, onConfirm, ...rest }: { ask: string; onConfirm: () => void; children: ReactNode; 'aria-label'?: string }) {
  const { sure, click } = useSure(onConfirm)
  return (
    <Button {...rest} {...(sure && { 'aria-label': ask })} danger={sure} onClick={click}>
      <span className="grid place-items-center *:col-start-1 *:row-start-1">
        <span aria-hidden={sure} className={sure ? 'invisible' : ''}>{children}</span>
        <span aria-hidden={!sure} className={sure ? '' : 'invisible'}>{ask}</span>
      </span>
    </Button>
  )
}

/** A detail that comes into view when something is picked further down. */
export function useReveal(block: ScrollLogicalPosition = 'nearest') {
  const ref = useRef<HTMLDivElement>(null)
  // After React has drawn the new detail.
  return { ref, reveal: () => window.setTimeout(() => ref.current?.scrollIntoView?.({ block })) }
}

/** Hands a text to the browser as a file. */
export function download(text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `lanternhold-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** The warning inside an open window or card, where the one over the hold would be covered. */
export function Raiders({ className = '' }: { className?: string }) {
  const game = useGame()
  const { save } = game
  if (!raidersNear(save)) return null
  return (
    <div className={`flex items-center justify-between gap-3 bg-[#5a2a2a] px-4 py-2 text-sm 2xl:hidden ${className}`}>
      <p className="font-semibold text-[#ffc2a8]">Raiders reach the walls in {clock(save.nextAttack)}</p>
      <Button className="shrink-0" onClick={() => game.startDefence()}>Defend</Button>
    </div>
  )
}

/** Side panel of the hold. */
export function Panel({ title, sign, intro, onClose, children }: { title: string; sign: Sign; intro?: string; onClose: () => void; children: ReactNode }) {
  const game = useGame()
  const ref = useRef<HTMLElement>(null)
  // A pressed button may vanish, like Equip or a way to another panel. Whoever plays by keys goes on from here then.
  useEffect(() => {
    if (game.byKey && document.activeElement === document.body) ref.current?.focus({ preventScroll: true })
  })
  return (
    <section ref={ref} tabIndex={-1} aria-label={title} className="lh-panel lh-side pointer-events-auto absolute inset-y-0 right-0 flex w-108 max-w-full flex-col">
      <header className="lh-band flex items-center gap-3 p-3">
        <span className="lh-medal size-13">
          <SignIcon of={sign} className="size-10" />
        </span>
        <h2 className="lh-title flex-1 text-2xl">{title}</h2>
        <Button className="lh-close" onClick={onClose} aria-label={`Close ${title}`}>
          <svg aria-hidden viewBox="0 0 24 24" className="size-5" stroke="currentColor" strokeWidth="4" strokeLinecap="round">
            <path d="m5 5 14 14M19 5 5 19" />
          </svg>
        </Button>
      </header>
      <Raiders />
      {/* Relative, so that the hidden labels inside scroll along and do not stretch the panel. */}
      <div className="relative min-h-0 flex-1 overflow-y-auto p-4">
        {intro && <p className="mb-3 text-sm text-[var(--lh-soft)]">{intro}</p>}
        {children}
      </div>
    </section>
  )
}

/** The buttons that end a dialog, in sight without scrolling however long the text above them is. */
export function Foot({ className, children }: { className: string; children: ReactNode }) {
  return <div className={`lh-foot -mx-6 mt-3 -mb-6 flex rounded-b-[1.2rem] px-6 pt-3 pb-6 ${className}`}>{children}</div>
}

/** Blocking dialog. Keeps the focus inside and hands it back afterwards. */
export function Dialog({ title, children, wide }: { title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  // It may open under a finger that is still fighting, and that tap was not meant for its buttons.
  const settled = useSettled(title)
  useEffect(() => {
    const el = ref.current!
    const before = document.activeElement
    const trap = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return
      const all = el.querySelectorAll<HTMLElement>('button:not(:disabled), input, a[href]')
      const first = all[0]
      const last = all[all.length - 1]
      if (e.shiftKey && (document.activeElement === first || document.activeElement === el)) {
        e.preventDefault()
        last?.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first?.focus()
      }
    }
    el.addEventListener('keydown', trap)
    el.focus()
    return () => {
      el.removeEventListener('keydown', trap)
      if (before instanceof HTMLElement && before.isConnected) before.focus()
    }
  }, [])
  return (
    <div className="pointer-events-auto absolute inset-0 z-30 grid grid-cols-1 place-items-center overflow-y-auto lh-screen bg-[#0c0a07]/75" onClickCapture={(e) => {
      if (settled(e)) return
      e.preventDefault()
      e.stopPropagation()
    }}>
      <dialog ref={ref} open aria-modal="true" aria-label={title} tabIndex={-1} className={`lh-panel static m-0 w-full text-[var(--lh-ink)] ${wide ? 'max-w-4xl' : 'max-w-lg'} p-6 outline-none`}>
        <h2 className="lh-title border-b-2 border-[rgb(185_138_78/0.45)] pb-2 text-center text-3xl">{title}</h2>
        {children}
      </dialog>
    </div>
  )
}
