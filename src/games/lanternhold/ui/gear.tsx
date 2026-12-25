import { useRef, useState, type ReactNode } from 'react'
import type { CraftTab } from '../game'
import { bestCraft, canCraft, canTemper, craftCost, craftPower, temperCost } from '../rules/army'
import { busyBuilders, capacity, hallLevel, levelOf, missing, RESOURCES, totalBuilders } from '../rules/economy'
import { SPELLS, type Spell } from '../rules/battle'
import { runForOre } from '../rules/dungeon'
import { BAG_LIMIT, bestSpare, carried, comesAlong, equippedItem, forgePowerCap, heroLoadout, isBetter, isEquipped, ITEM_BASES, itemName, itemScore, MAX_HERO_LEVEL, MAX_POWER, PERKS, RARITIES, salvageOres, salvageValue, SLOT_NAMES, SLOTS, statList, xpForNext } from '../rules/items'
import { addOres, GEAR_TIERS, gearTier, hasTier, MAX_GEAR_TIER, ORES } from '../rules/tiers'
import { BUILDINGS, buildingCost, buildingTime, vaultOf } from '../rules/buildings'
import type { Building, BuildingKind, Cost, Item, SaveState, Slot } from '../rules/types'
import { DUNGEONS, TIERS } from '../rules/units'
import { benchLevel, canMake, canRaise, makeCost, makeRarity, raiseCost, raised, RECIPES, sample, SMELT, smeltFor, smeltMax } from '../rules/workbench'
import { useGame } from './context'
import { ItemIcon, SignIcon } from './icons'
import { Button, clock, Head, Note, num, Panel, Price, Tabs, Twice, useSettled, useSure, Why } from './kit'

type Close = { onClose: () => void }

/** The numbers of a piece; with `than` those that differ show before and after. */
function Stats({ item, than }: { item: Item; than?: Item }) {
  const before = than ? statList(than) : []
  const now = statList(item)
  const gone = before.filter((b) => !now.some((s) => s.name === b.name))
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-sm">
      {now.map((s) => {
        const old = before.find((b) => b.name === s.name)
        const change = !than ? 0 : Math.sign(s.value - (old?.value ?? 0)) * (s.less ? -1 : 1)
        return (
          <div key={s.name} className="contents">
            <dt className="text-[var(--lh-soft)] first-letter:uppercase">{s.name}</dt>
            <dd className="text-right">
              {than && change !== 0 && <span className="text-[var(--lh-soft)]">{old?.text ?? 'none'} to </span>}
              <span className={change > 0 ? 'font-semibold text-[#8ae09a]' : change < 0 ? 'font-semibold text-[#ff9a8a]' : 'font-semibold'}>{s.text}</span>
            </dd>
          </div>
        )
      })}
      {gone.map((s) => (
        <div key={s.name} className="contents">
          <dt className="text-[var(--lh-soft)] first-letter:uppercase">{s.name}</dt>
          <dd className="text-right text-[var(--lh-soft)]">
            {s.text} to <span className="font-semibold text-[#ff9a8a]">none</span>
          </dd>
        </div>
      ))}
    </dl>
  )
}

function ItemCard({ item, than, note, title, children }: { item: Item; than?: Item; note?: ReactNode; title?: string; children?: ReactNode }) {
  const r = RARITIES[item.rarity]
  return (
    <div className="lh-card p-3" style={{ borderColor: r.color }}>
      <div className="flex gap-3">
        <span className="lh-slot grid size-16 shrink-0 place-items-center" style={{ borderColor: r.color }}>
          <ItemIcon base={item.base} tier={item.tier} className="size-13" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold" style={{ color: r.color }}>
            {title ?? itemName(item)}
          </p>
          <p className="text-sm">
            {hasTier(item.slot) && <span style={{ color: gearTier(item.tier).color }}>{gearTier(item.tier).name}, </span>}
            {r.name.toLowerCase()}, power {item.power}
          </p>
          <p className="text-sm text-[var(--lh-soft)]">{ITEM_BASES[item.base]!.blurb}</p>
        </div>
      </div>
      <div className="mt-2">
        <Stats item={item} than={than} />
      </div>
      {item.perks.map((p) => (
        <p key={p} className="mt-1 text-sm text-[#ffdf9a]">
          {PERKS[p].text}
        </p>
      ))}
      {children && <div className="mt-3 flex flex-wrap items-center gap-2">{children}</div>}
      {note && <div className="mt-2 text-sm text-[var(--lh-soft)]">{note}</div>}
    </div>
  )
}

function ItemTile({ item, save, picked, found, onPick }: { item: Item; save: SaveState; picked: boolean; found?: boolean; onPick: () => void }) {
  const worn = isEquipped(save, item)
  const better = !worn && isBetter(save, item)
  const along = comesAlong(save, item)
  return (
    <button
      type="button"
      aria-pressed={picked}
      aria-label={`${itemName(item)}${hasTier(item.slot) ? `, ${gearTier(item.tier).name}` : ''}, power ${item.power}${worn ? ', worn' : better ? ', better than yours' : ''}${along ? ', comes along' : ''}${found ? ', new' : ''}`}
      className="lh-slot relative grid aspect-square w-full cursor-pointer place-items-center"
      style={{ borderColor: RARITIES[item.rarity].color }}
      onClick={onPick}
    >
      <ItemIcon base={item.base} tier={item.tier} className="size-4/5" />
      <span aria-hidden className="lh-count right-0.5 bottom-0">{item.power}</span>
      {found && <span aria-hidden className="lh-count bottom-0 left-0.5 text-[var(--lh-gold)]!">New</span>}
      {better && <span aria-hidden className="absolute top-1 right-1 size-2.5 rounded-full bg-[#8ae09a]" />}
      {worn && <span aria-hidden className="absolute top-1 left-1 size-2.5 rounded-full bg-[var(--lh-gold)]" />}
      {along && <span aria-hidden className="absolute top-1 left-1 size-2.5 rounded-full border-2 border-[var(--lh-gold)]" />}
    </button>
  )
}
const Legend = () => <p className="mt-2 text-sm text-[var(--lh-soft)]">Gold corner: you wear it. Gold ring: it comes along. Green corner: better than what you wear.</p>
const Grid = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-[repeat(auto-fill,minmax(3.6rem,1fr))] gap-2">{children}</div>

/** A detail that comes into view when something is picked further down. */
function useReveal() {
  const ref = useRef<HTMLDivElement>(null)
  // After React has drawn the new detail.
  return { ref, reveal: () => window.setTimeout(() => ref.current?.scrollIntoView?.({ block: 'nearest' })) }
}

function SalvageButton({ item }: { item: Item }) {
  const game = useGame()
  const { save } = game
  // Rare pieces and the weapons for the next fight ask once more before they are gone for good.
  const rare = item.rarity === 'runed' || item.rarity === 'mythic' || comesAlong(save, item)
  const { sure, click } = useSure(() => game.salvage([item.id]))
  // The next piece moves up into the same place.
  const settled = useSettled(item.id)
  return (
    <Button danger={sure} onClick={(e) => (rare ? click(e) : settled(e) && game.salvage([item.id]))} aria-label={`${sure ? 'Really salvage' : 'Salvage'} ${itemName(item)}`}>
      {sure ? 'Really salvage?' : 'Salvage'} <Price gain cost={{ ember: salvageValue(item), ...salvageOres(save, item) }} />
    </Button>
  )
}

/** Sends a spare weapon into the next fights, or leaves it at home. */
function AlongButton({ item }: { item: Item }) {
  const game = useGame()
  if (item.slot !== 'blade' && item.slot !== 'bow') return null
  if (!item.along && equippedItem(game.save, item.slot)?.base === item.base) return <p className="w-full text-sm text-[var(--lh-soft)]">You wear one of this kind already, so it stays at home.</p>
  return (
    <Button aria-pressed={!!item.along} onClick={() => game.takeAlong(item.id, !item.along)} aria-label={`${item.along ? 'Leave at home' : 'Take along'}: ${itemName(item)}`}>
      {item.along ? 'Leave at home' : 'Take along'}
    </Button>
  )
}

/** Ore in store, shown wherever gear is made. */
function OreRow({ save }: { save: SaveState }) {
  return (
    <ul aria-label="Ore" className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {GEAR_TIERS.map((t) => (
        <li key={t.ore} className="flex items-center gap-1.5" title={`${t.name}: ${t.source}`}>
          <SignIcon of={t.ore} /> <span className="sr-only">{t.name}</span>
          <span className={save.ores[t.ore] ? 'font-semibold' : 'text-[var(--lh-soft)]'}>{num(save.ores[t.ore])}</span>
        </li>
      ))}
    </ul>
  )
}

export function HeroPanel({ onClose }: Close) {
  const game = useGame()
  const { save } = game
  const L = heroLoadout(save)
  const bag = save.hero.bag.filter((i) => !isEquipped(save, i)).sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot) || itemScore(b) - itemScore(a))
  const [picked, setPicked] = useState<string | null>(null)
  const { ref, reveal } = useReveal()
  const item = save.hero.bag.find((i) => i.id === picked) ?? bag.find((i) => isBetter(save, i)) ?? bag[0] ?? equippedItem(save, 'blade')
  const pick = (id: string) => {
    setPicked(id)
    reveal()
  }
  const room = Math.floor(Math.max(0, capacity(save, 'ember') - save.resources.ember))
  const taken = [...carried(save, 'blade').slice(1), ...carried(save, 'bow').slice(1)]
  const weak = bag.filter((i) => {
    const worn = equippedItem(save, i.slot)
    return !i.along && !comesAlong(save, i) && (i.rarity === 'plain' || i.rarity === 'fine') && worn && itemScore(worn) > itemScore(i)
  })
  const gains: Cost = { ember: weak.reduce((n, i) => n + salvageValue(i), 0) }
  for (const i of weak) addOres(gains, salvageOres(save, i))
  const worn = item && equippedItem(save, item.slot)
  const better = bestSpare(save).length
  return (
    <Panel sign="hero" title="Hero" intro={`Level ${save.hero.level}. ${L.maxHp} health, ${Math.round(L.guard * 100)}% protection.`} onClose={onClose}>
      <p className="text-sm text-[var(--lh-soft)]">
        {save.hero.level < MAX_HERO_LEVEL ? `Experience: ${num(save.hero.xp)} of ${num(xpForNext(save.hero.level))} for level ${save.hero.level + 1}.` : 'This is the highest level.'}
      </p>
      <Head>Equipped</Head>
      <div className="grid grid-cols-4 gap-2 text-center text-sm">
        {SLOTS.map((slot) => {
          const on = equippedItem(save, slot)
          return (
            <div key={slot}>
              {on ? <ItemTile item={on} save={save} picked={item?.id === on.id} onPick={() => pick(on.id)} /> : <span className="lh-slot grid aspect-square w-full place-items-center text-[var(--lh-soft)]">None</span>}
              <p className="mt-1 text-[var(--lh-soft)]">{SLOT_NAMES[slot]}</p>
            </div>
          )
        })}
      </div>
      <p className="mt-3 text-sm text-[var(--lh-soft)]">Into a fight you also take four more blades and two more bows: those you choose in the bag, then your best of other kinds. What is missing the hold lends you.</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {taken.map((i) => {
          const lent = i.id.startsWith('loan-')
          const inside = <><ItemIcon base={i.base} tier={i.tier} className="size-8" />{ITEM_BASES[i.base]!.name}{lent ? ' (lent)' : i.along ? ' (chosen)' : ''}</>
          const look = 'lh-slot flex items-center gap-1.5 py-1 pr-2.5 pl-1 text-xs'
          return lent ? <span key={i.id} className={look}>{inside}</span> : <button key={i.id} type="button" aria-pressed={item?.id === i.id} className={`${look} cursor-pointer`} onClick={() => pick(i.id)}>{inside}</button>
        })}
      </div>
      <p className="mt-3 text-sm">Spells: {(Object.keys(SPELLS) as Spell[]).map((s) => `${SPELLS[s].name} ${Math.round(SPELLS[s].damage * L.magic)}`).join(', ')} damage. <span className="text-[var(--lh-soft)]">They grow with your level and the better of the weapons you wear.</span></p>
      {better > 1 && (
        <Button className="mt-3" onClick={() => game.equipBest()}>
          Put on all {better} better pieces
        </Button>
      )}
      {item && (
        <div ref={ref} className="mt-3">
          <ItemCard item={item} than={worn && worn.id !== item.id ? worn : undefined} note={worn?.id === item.id ? 'You wear this.' : worn ? `Compared with your ${itemName(worn)}.` : undefined}>
            {worn?.id !== item.id && (
              <Button main={isBetter(save, item)} onClick={() => game.equip(item.id)} aria-label={`Equip ${itemName(item)}`}>
                Equip
              </Button>
            )}
            {worn?.id !== item.id && <AlongButton item={item} />}
            {benchLevel(save) > 0 && hasTier(item.slot) && item.tier < MAX_GEAR_TIER && (
              <Button onClick={() => game.openCraft('raise', item.id)} aria-label={`Raise ${itemName(item)} at the Workbench`}>
                Raise
              </Button>
            )}
            {levelOf(save, 'forge') > 0 && item.power < MAX_POWER && (
              <Button onClick={() => game.openCraft('forge', item.id)} aria-label={`Temper ${itemName(item)} at the Runeforge`}>
                Temper
              </Button>
            )}
            {worn?.id !== item.id && <SalvageButton key={item.id} item={item} />}
          </ItemCard>
        </div>
      )}
      <Head>
        Bag <span className="font-normal text-[var(--lh-soft)]">{save.hero.bag.length} of {BAG_LIMIT}</span>
      </Head>
      {(gains.ember! > room || bag.some((i) => salvageValue(i) > room)) && <Note bad>{room ? `Your ember storage has room for ${num(room)} more.` : 'Your ember storage is full.'} What salvage pays above that is lost.</Note>}
      {!bag.length && <p className="text-sm text-[var(--lh-soft)]">Nothing spare. Elites, chests and bosses drop gear.</p>}
      <Grid>
        {bag.map((i) => (
          <ItemTile key={i.id} item={i} save={save} picked={item?.id === i.id} found={game.finds.has(i.id)} onPick={() => pick(i.id)} />
        ))}
      </Grid>
      {bag.length > 0 && <Legend />}
      {weak.length > 1 && (
        <div className="mt-3">
          <Twice ask={`Really salvage all ${weak.length}?`} onConfirm={() => game.salvage(weak.map((i) => i.id))}>
            Salvage {weak.length} plain and fine items that are weaker than yours and stay at home <Price gain cost={gains} />
          </Twice>
        </div>
      )}
      <Head>Ore</Head>
      <OreRow save={save} />
      <p className="mt-1 text-sm text-[var(--lh-soft)]">{benchLevel(save) ? 'The Workbench makes gear from it.' : 'Build a Workbench to make gear from it.'}</p>
    </Panel>
  )
}

const INTROS: Record<CraftTab, string> = {
  make: 'Workbench: gear of your choice.',
  raise: 'Workbench: a better ore for a piece you own.',
  forge: 'Runeforge: more power, random pieces.',
}

export function CraftPanel({ onClose }: Close) {
  const game = useGame()
  const { save } = game
  const bench = benchLevel(save)
  const tab: CraftTab = game.craftTab ?? (levelOf(save, 'workbench') === 0 && levelOf(save, 'forge') > 0 ? 'forge' : 'make')
  return (
    <Panel sign="craft" title="Craft" intro={INTROS[tab]} onClose={onClose}>
      <Tabs label="Craft" value={tab} options={{ make: 'Make', raise: 'Raise', forge: 'Runeforge' }} onChange={(t) => game.openCraft(t)} />
      {tab === 'forge' ? <Forge /> : !bench ? <Missing kind="workbench" text="Build a Workbench to make weapons and armour of your choice from ore, and to raise what you own to a better one." /> : tab === 'make' ? <Recipes key={bench} bench={bench} /> : <Improve bench={bench} />}
      {tab !== 'forge' && bench > 1 && <Smelt bench={bench} />}
    </Panel>
  )
}

export function Missing({ kind, text }: { kind: BuildingKind; text: string }) {
  const game = useGame()
  const site = game.save.buildings.find((b) => b.kind === kind)
  return (
    <>
      <p>{site ? `It is still being built. Ready in ${clock(site.work ?? 0)}.` : text}</p>
      {!site && (
        <Button main className="mt-3" onClick={() => game.openPanel('build')}>
          Open Build
        </Button>
      )}
    </>
  )
}

/** Where the ore of a price comes from, for as long as there is not enough of it, and the way there. */
function OreHint({ save, cost }: { save: SaveState; cost: Cost }) {
  const short = GEAR_TIERS.filter((t) => (cost[t.ore] ?? 0) > save.ores[t.ore])
  const game = useGame()
  return short.map((t) => {
    const tier = GEAR_TIERS.indexOf(t) + 1
    const run = runForOre(save, tier)
    const melt = smeltFor(save, cost, tier)
    return (
      <div key={t.ore} className="grid w-full justify-items-start gap-2">
        <p className="text-sm text-[var(--lh-soft)]">
          {t.name} lies in {t.source}.{!run && ' None of these wilds is open to you yet.'}
        </p>
        {melt > 0 && <Button onClick={() => game.smelt(tier, melt)}>Melt {num(melt * SMELT)} {gearTier(tier - 1).name} into {melt} {t.name}</Button>}
        <Button onClick={() => game.openPanel('dungeons', run)}>{run ? `Go to ${DUNGEONS.find((d) => d.id === run.id)!.name}, ${TIERS[run.tier - 1]}` : 'See what opens them'}</Button>
      </div>
    )
  })
}

/** Turns ore nobody needs any more into the next better one. */
function Smelt({ bench }: { bench: number }) {
  const game = useGame()
  const { save } = game
  return (
    <section aria-label="Melt ore down" className="mt-5">
      <Head>Melt ore down</Head>
      <p className="text-sm text-[var(--lh-soft)]">{SMELT} pieces of an ore become one of the next. There is no way back.</p>
      <ul className="mt-2 grid gap-2">
        {GEAR_TIERS.slice(1, bench).map((t, i) => {
          const tier = i + 2
          const n = smeltMax(save, tier)
          const from = gearTier(tier - 1)
          return (
            <li key={t.ore} className="flex items-center gap-2 text-sm">
              <span className="min-w-0 flex-1">
                {from.name} to {t.name}
                {!n && <span className="block text-[var(--lh-soft)]">You have {num(save.ores[from.ore])} of {SMELT}.</span>}
              </span>
              <Button disabled={!n} onClick={() => game.smelt(tier, 1)} className="shrink-0" aria-label={`Make 1 ${t.name}`}>
                Make 1
              </Button>
              {n > 1 && <Twice ask={`Really use ${num(n * SMELT)}?`} aria-label={`Make ${n} ${t.name}`} onConfirm={() => game.smelt(tier, n)}>Make {num(n)}</Twice>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** The way out of a full bag. */
function BagButton() {
  const game = useGame()
  if (game.save.hero.bag.length < BAG_LIMIT) return null
  return <Button onClick={() => game.openPanel('hero')}>Open the bag</Button>
}

/** The way out of "Needs Workbench level 4": straight to the building. */
export function Better({ kind, need }: { kind: BuildingKind; need: number }) {
  const game = useGame()
  const b = game.save.buildings.find((o) => o.kind === kind)
  return !b || b.level >= need ? null : <GoUpgrade b={b} />
}
function GoUpgrade({ b }: { b: Building }) {
  const game = useGame()
  const { name } = BUILDINGS[b.kind]
  if (b.work !== null) return <p className="text-sm text-[var(--lh-soft)]">{name}: {b.level ? `level ${b.level + 1}` : 'the building'} is ready in {clock(b.work)}.</p>
  return <Button onClick={() => game.show(b.id)}>Upgrade the {name}</Button>
}

/** While every builder works: when the first one is done, and the way there, where sigils can finish the work. */
export function NextBuilder({ wide }: { wide?: boolean }) {
  const game = useGame()
  const { save } = game
  if (busyBuilders(save) < totalBuilders(save)) return null
  const first = save.buildings.filter((b) => b.work !== null).reduce((a, b) => (b.work! < a.work! ? b : a))
  return (
    <div className={`grid gap-2 ${wide ? '' : 'justify-items-start'}`}>
      <p className="text-sm text-[var(--lh-soft)]">The next builder is free in {clock(first.work!)}.</p>
      <Button onClick={() => game.show(first.id)}>Go to the {BUILDINGS[first.kind].name}</Button>
    </div>
  )
}

/** What to do first when a building cannot be upgraded: the hall, a vault, or wait for a builder. */
export function UpgradeHelp({ b }: { b: Building }) {
  const game = useGame()
  const { save } = game
  const hall = hallLevel(save)
  if (b.kind !== 'hall' && b.level >= hall) return <Better kind="hall" need={b.level + 1} />
  const cost = buildingCost(b.kind, b.level + 1)
  const large = RESOURCES.find((r) => (cost[r] ?? 0) > Math.max(capacity(save, r), save.resources[r]))
  if (large) {
    const vaults = save.buildings.filter((o) => vaultOf(o.kind) === large)
    const next = vaults.find((o) => o.work !== null) ?? vaults.find((o) => o.level < Math.min(hall, BUILDINGS[o.kind].maxLevel))
    return next ? <GoUpgrade b={next} /> : <Button onClick={() => game.openPanel('build')}>Open Build</Button>
  }
  return missing(save, cost).ok && buildingTime(b.kind, b.level + 1) > 0 ? <NextBuilder wide /> : null
}

const RECIPE_SLOTS: Slot[] = ['blade', 'bow', 'armour']
function Recipes({ bench }: { bench: number }) {
  const game = useGame()
  const { save } = game
  const [tier, setTier] = useState(() => GEAR_TIERS.findLastIndex((t, i) => i < bench && save.ores[t.ore] >= 8) + 1 || 1)
  const [base, setBase] = useState('sword')
  const [made, setMade] = useState<string | null>(null)
  const { ref, reveal } = useReveal()
  const fresh = save.hero.bag.find((i) => i.id === made && !isEquipped(save, i))
  const cost = makeCost(base, tier, bench)
  const ok = canMake(save, base, tier)
  const plan = sample(base, tier, bench)
  const worn = equippedItem(save, plan.slot)
  const pick = (next: string) => {
    setBase(next)
    setMade(null)
    reveal()
  }
  return (
    <>
      <Head>Material: <span style={{ color: gearTier(tier).color }}>{gearTier(tier).name}</span></Head>
      <div className="grid grid-cols-5 gap-2">
        {GEAR_TIERS.map((t, i) => (
          <button key={t.ore} type="button" aria-pressed={tier === i + 1} aria-label={`${t.name}${i >= bench ? `, needs Workbench level ${i + 1}` : ''}`} className="lh-slot grid cursor-pointer place-items-center gap-0.5 py-1.5" style={{ borderColor: t.color }} onClick={() => { setTier(i + 1); setMade(null) }}>
            <SignIcon of={i >= bench ? 'lock' : t.ore} className="size-8" />
            <span className="text-xs leading-tight tracking-tight whitespace-nowrap">{i >= bench ? `Level ${i + 1}` : num(save.ores[t.ore])}</span>
          </button>
        ))}
      </div>
      <div ref={ref} className="mt-3">
        {fresh ? (
          <ItemCard item={fresh} than={equippedItem(save, fresh.slot)} note="Fresh from the bench.">
            <Button main onClick={() => game.equip(fresh.id)} aria-label={`Equip ${itemName(fresh)}`}>
              Equip
            </Button>
            <AlongButton item={fresh} />
            <Button onClick={() => setMade(null)}>Make another</Button>
            <SalvageButton key={fresh.id} item={fresh} />
          </ItemCard>
        ) : (
          <ItemCard item={plan} title={ITEM_BASES[base]!.name} than={worn} note={<>{worn ? `Compared with your ${itemName(worn)}. ` : ''}Its runes show once it is made.</>}>
            <Button
              main
              disabled={!ok.ok}
              onClick={() => {
                const item = game.make(base, tier)
                if (item) setMade(item.id)
                reveal()
              }}
              aria-label={`Make ${ITEM_BASES[base]!.name}`}
            >
              Make <Price cost={cost} save={save} />
            </Button>
            <Why result={ok} />
            {tier <= bench && <OreHint save={save} cost={cost} />}
            <Better kind="workbench" need={Math.max(tier, RECIPES[base]!)} />
            <BagButton />
          </ItemCard>
        )}
      </div>
      {RECIPE_SLOTS.map((slot) => (
        <section key={slot} className="mt-5">
          <Head>{SLOT_NAMES[slot]}</Head>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(5rem,1fr))] gap-2">
            {Object.keys(RECIPES).filter((b) => ITEM_BASES[b]!.slot === slot).sort((a, b) => RECIPES[a]! - RECIPES[b]!).map((b) => {
              const locked = RECIPES[b]! > bench
              return (
                <button key={b} type="button" aria-pressed={base === b} aria-label={`${ITEM_BASES[b]!.name}${locked ? `, needs Workbench level ${RECIPES[b]}` : ''}`} className={`lh-slot relative grid cursor-pointer content-start justify-items-center gap-1 p-1.5 ${locked ? 'opacity-60' : ''}`} onClick={() => pick(b)}>
                  <ItemIcon base={b} tier={tier} className="size-12" />
                  <span className="text-xs leading-tight">{ITEM_BASES[b]!.name}</span>
                  {locked && <span className="text-xs text-[var(--lh-soft)]">Level {RECIPES[b]}</span>}
                </button>
              )
            })}
          </div>
        </section>
      ))}
      <p className="mt-4 text-sm text-[var(--lh-soft)]">
        {bench < 3 ? `This bench makes ${RARITIES[makeRarity(bench)].name.toLowerCase()} pieces with one rune, from level 3 on runed ones.` : 'This bench makes runed pieces.'} Both can grow later: the material under Raise, the power at the Runeforge.
      </p>
    </>
  )
}

function Improve({ bench }: { bench: number }) {
  const game = useGame()
  const { save } = game
  const items = save.hero.bag.filter((i) => hasTier(i.slot)).sort((a, b) => Number(isEquipped(save, b)) - Number(isEquipped(save, a)) || itemScore(b) - itemScore(a))
  const [picked, setPicked] = useState<string | null>(game.craftItem)
  const { ref, reveal } = useReveal()
  const item = items.find((i) => i.id === picked) ?? items.find((i) => i.tier < MAX_GEAR_TIER) ?? items[0]
  // Each raise puts the next, dearer one in the same place.
  const settled = useSettled(item && item.id + item.tier)
  if (!item) return <p className="mt-4 text-sm text-[var(--lh-soft)]">You own no weapon or armour yet.</p>
  const top = item.tier >= MAX_GEAR_TIER
  const can = canRaise(save, item)
  return (
    <>
      <div ref={ref}>
        <ItemCard item={top ? item : raised(item)} than={top ? undefined : item} note={top ? 'There is no better ore than this.' : `Now ${gearTier(item.tier).name}${isEquipped(save, item) ? ', and you wear it' : ''}. This is what it would become; runes and power stay.`}>
          {!top && (
            <Button main disabled={!can.ok} onClick={(e) => settled(e) && game.raise(item.id)} aria-label={`Raise ${itemName(item)} to ${gearTier(item.tier + 1).name}`}>
              Raise <Price cost={raiseCost(item)} save={save} />
            </Button>
          )}
          {!isEquipped(save, item) && <SalvageButton key={item.id} item={item} />}
          {!top && <Why result={can} />}
          {!top && item.tier < bench && <OreHint save={save} cost={raiseCost(item)} />}
          {!top && <Better kind="workbench" need={item.tier + 1} />}
        </ItemCard>
      </div>
      <Head>Your gear</Head>
      <Grid>
        {items.map((i) => (
          <ItemTile key={i.id} item={i} save={save} picked={i.id === item.id} onPick={() => { setPicked(i.id); reveal() }} />
        ))}
      </Grid>
      <Legend />
    </>
  )
}

function Forge() {
  const game = useGame()
  const { save } = game
  const [made, setMade] = useState<string | null>(null)
  const [picked, setPicked] = useState<string | null>(game.craftItem)
  const { ref, reveal } = useReveal()
  // Each temper puts the next, dearer one in the same place.
  const settled = useSettled(save.hero.bag.map((i) => i.power).join())
  const forge = levelOf(save, 'forge')
  if (!forge) return <Missing kind="forge" text="Build a Runeforge to raise the power of your gear and to make random runed pieces and relics." />
  const fresh = save.hero.bag.find((i) => i.id === made && !isEquipped(save, i))
  const ok = canCraft(save)
  const items = [...save.hero.bag].sort((a, b) => Number(isEquipped(save, b)) - Number(isEquipped(save, a)) || itemScore(b) - itemScore(a))
  const item = items.find((i) => i.id === picked) ?? items[0]
  const can = item && canTemper(save, item)
  return (
    <>
      <p className="text-sm text-[var(--lh-soft)]">
        Level {forge}. Makes power {craftPower(forge)} up to {RARITIES[bestCraft(forge)].name.toLowerCase()}, tempers up to power {forgePowerCap(forge)}.
      </p>
      <Head>Make a random piece</Head>
      <p className="flex items-center gap-3 text-sm">
        Each costs <Price cost={craftCost(forge)} save={save} />
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {SLOTS.map((slot) => (
          <Button key={slot} main disabled={!ok.ok} onClick={() => setMade(game.craft(slot)?.id ?? null)}>
            {SLOT_NAMES[slot]}
          </Button>
        ))}
      </div>
      <div className="mt-2 grid justify-items-start gap-2 empty:hidden">
        <Why result={ok} />
        <BagButton />
      </div>
      {fresh && (
        <div className="mt-3">
          <ItemCard item={fresh} than={equippedItem(save, fresh.slot)}>
            <Button main onClick={() => game.equip(fresh.id)} aria-label={`Equip ${itemName(fresh)}`}>
              Equip
            </Button>
            <AlongButton item={fresh} />
            <SalvageButton key={fresh.id} item={fresh} />
          </ItemCard>
        </div>
      )}
      <Head>Temper</Head>
      <p className="mb-2 text-sm text-[var(--lh-soft)]">Raises the power of a piece by one. Material and runes stay.</p>
      {item && can && (
        <div ref={ref}>
          <ItemCard item={can.ok ? { ...item, power: item.power + 1 } : item} than={can.ok ? item : undefined} note={isEquipped(save, item) ? 'You wear this.' : undefined}>
            <Button main disabled={!can.ok} onClick={(e) => settled(e) && game.temper(item.id)} aria-label={`Temper ${itemName(item)}`}>
              Temper <Price cost={temperCost(item)} save={save} />
            </Button>
            <Why result={can} />
            {item.power < MAX_POWER && item.power >= forgePowerCap(forge) && <Better kind="forge" need={forge + 1} />}
          </ItemCard>
        </div>
      )}
      <div className="mt-3">
        <Grid>
          {items.map((i) => (
            <ItemTile key={i.id} item={i} save={save} picked={i.id === item?.id} onPick={() => { setPicked(i.id); reveal() }} />
          ))}
        </Grid>
      </div>
    </>
  )
}

/** Ores the player owns, for the bar at the top. */
export function OreChip({ save }: { save: SaveState }) {
  const owned = GEAR_TIERS.filter((t) => save.ores[t.ore] > 0)
  if (!owned.length) return null
  return (
    <ul aria-label="Ore" className="lh-gauge lh-ores ml-0! gap-3 px-3! text-sm max-sm:order-1 max-sm:gap-2 max-sm:px-2!">
      {owned.map((t) => (
        <li key={t.ore} className="flex items-center gap-1" title={`${t.name}, for the Workbench`}>
          <SignIcon of={t.ore} className="size-6 max-sm:size-4" />
          <span className="sr-only">{t.name}</span>
          {num(save.ores[t.ore])}
        </li>
      ))}
    </ul>
  )
}
export const oresIn = (ores: Partial<Record<(typeof ORES)[number], number>>) => GEAR_TIERS.filter((t) => ores[t.ore])
