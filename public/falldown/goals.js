// Falldown's goals by weight, the map of what is near, and when a new goal is offered.
// scripts/falldown.mjs copies this beside the game, which imports it. Nothing here touches the page.
// A goal is what objectives() in the game gives: [kind, title, more, [x, y, z] or null].

const MAIN = ['story', 'repair', 'errand', 'lights', 'hunt', 'chart']
const SIDE = ['pal', 'folk', 'mark', 'bcn', 'log', 'run']
/** What can be tracked down on Earth. The rest is up in the sky. */
export const ON_EARTH = ['mark', 'camp', 'errand']

export const TIERS = [['Main goals', 'Main goal'], ['Side goals', 'Side goal'], ['Along the way', 'Along the way']]
export const tierOf = (kind) => (MAIN.includes(kind) ? 0 : SIDE.includes(kind) ? 1 : 2)
export const byTier = (goals) => goals.map((g, i) => [g, i]).sort((a, b) => tierOf(a[0][0]) - tierOf(b[0][0]) || a[1] - b[1]).map((q) => q[0])

// ---- offering a new goal
const FIRST = 25
const GAP = 40
const STAY = 9
const REACH = 500

/** Offers each main goal once, and each side goal once when it comes near. One at a time, with quiet between. */
export function offers(landLength) {
  const known = new Set()
  let played = 0
  let quiet = FIRST
  let left = 0
  let now = null
  const name = (g) => `${g[0]}:${g[1]}${tierOf(g[0]) && g[3] ? `:${Math.floor(g[3][2] / landLength)}` : ''}`
  return {
    get now() {
      return now
    },
    /** `cur` is the kind tracked now, `free` is false while something else needs the player. */
    step(dt, goals, cur, me, free) {
      for (const g of goals) if (g[0] === cur) known.add(name(g))
      if (now) {
        const still = goals.some((g) => g[0] === now[0] && g[1] === now[1])
        // Cut short by a fight or a talk: it comes back later.
        if (!free) {
          known.delete(name(now))
          quiet = played + 5
        }
        if ((left -= dt) <= 0 || !still || !free || now[0] === cur) now = null
        return now
      }
      if (!free) return null
      played += dt
      if (played < quiet) return null
      const g = byTier(goals).find((o) => {
        const tier = tierOf(o[0])
        return tier < 2 && !known.has(name(o)) && (tier === 0 || (o[3] && Math.hypot(o[3][0] - me.x, o[3][2] - me.z) < REACH))
      })
      if (!g) return null
      known.add(name(g))
      now = g
      left = STAY
      quiet = played + GAP
      return now
    },
    take() {
      const g = now
      now = null
      return g?.[0] ?? null
    },
  }
}

// ---- the map of what is near
const W = 150
const H = 380
const AHEAD = 1500
const BEHIND = 260
const ICON = 30

/** Puts icons where they do not cover each other or the player, each as close to its real place as it can be. */
export function spread(points, me) {
  const put = []
  const fits = (x, y) => x >= 17 && x <= W - 17 && y >= 17 && y <= H - 17 && Math.hypot(x - me.x, y - me.y) >= 28 && put.every((p) => Math.hypot(x - p.x, y - p.y) >= ICON + 2)
  for (const p of points) {
    let at = null
    // Away from the player first, so that what is ahead stays ahead.
    const from = Math.atan2(p.y - me.y, p.x - me.x)
    for (let r = 0; r <= 240 && !at; r += 8) for (let k = 0; k < (r ? 12 : 1) && !at; k++) {
      const x = p.x + r * Math.cos(from + (((k + 1) >> 1) * (k % 2 ? 1 : -1) * Math.PI) / 6)
      const y = p.y + r * Math.sin(from + (((k + 1) >> 1) * (k % 2 ? 1 : -1) * Math.PI) / 6)
      if (fits(x, y)) at = { x, y }
    }
    put.push(at ?? { x: p.x, y: p.y })
  }
  return put
}

const icon = (k, size = 18) => `<svg viewBox="0 0 20 20" width="${size}" height="${size}" aria-hidden="true"><path d="${k[2]}" fill="${k[1]}" stroke="#0b1c2b" stroke-width="1.4"/></svg>`
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

/**
 * `goals` as the game gives them, `tracked` the kind chosen or 'auto', `cur` the kind shown now, `me` { x, z, head },
 * `looks` name, colour and shape for each kind, `dist` the words for how far a goal is, `lane` and `shore` give x for a z,
 * `earth` when there is no lane.
 */
export function nearHtml({ goals, tracked, cur, me, looks, dist, lane, shore, earth }) {
  const all = goals.filter((g) => looks[g[0]] && (!earth || ON_EARTH.includes(g[0])))
  const away = (g) => Math.hypot(g[3][0] - me.x, g[3][2] - me.z)
  const chosen = tracked === 'auto' ? cur : tracked
  const near = (g) => g[3] && (earth || (me.z - g[3][2] < AHEAD && g[3][2] - me.z < BEHIND))
  const mine = (g) => g[0] === chosen
  const rows = all.filter((g) => near(g) || mine(g) || (!g[3] && tierOf(g[0]) === 0)).sort((a, b) => mine(b) - mine(a) || (a[3] ? away(a) : -1) - (b[3] ? away(b) : -1))
  const more = all.length - rows.length

  // Up is ahead. Sideways is drawn wider than it is, so that what lies beside the lane can be told apart.
  const reach = Math.max(300, ...rows.filter((g) => g[3]).map(away))
  const X = earth ? (x) => W / 2 + ((x - me.x) / reach) * 55 : (x) => 86 + x * 0.42
  const Y = earth ? (z) => H / 2 + ((z - me.z) / reach) * 165 : (z) => H - ((me.z + BEHIND - z) / (AHEAD + BEHIND)) * H
  const line = (f) => Array.from({ length: 89 }, (_, i) => me.z + BEHIND - i * 20).map((z, i) => `${i ? 'L' : 'M'}${X(f(z)).toFixed(1)} ${Y(z).toFixed(1)}`).join('')
  const you = { x: clamp(X(me.x), 14, W - 14), y: Y(me.z) }
  const spots = rows.filter((g) => g[3])
  const real = spots.map((g) => ({ x: clamp(X(g[3][0]), 17, W - 17), y: clamp(Y(g[3][2]), near(g) ? 17 : 34, near(g) ? H - 17 : H - 34) }))
  const put = spread(real, you)
  const land = earth ? '' : `<path d="${line(shore)}L0 0 0 ${H}Z" fill="#a9c4bd" stroke="#4f7480"/><path d="${line(lane)}" fill="none" stroke="#a8763e" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`
  const lines = spots.map((g, i) => (Math.hypot(put[i].x - real[i].x, put[i].y - real[i].y) > 6 ? `<path d="M${real[i].x.toFixed(1)} ${real[i].y.toFixed(1)}L${put[i].x.toFixed(1)} ${put[i].y.toFixed(1)}" stroke="#1d2a33" stroke-width="1.2"/><circle cx="${real[i].x.toFixed(1)}" cy="${real[i].y.toFixed(1)}" r="2.6" fill="#1d2a33"/>` : '')).join('')
  const marks = spots.map((g, i) => `<button class="${mine(g) ? 'on' : ''}${near(g) ? '' : g[3][2] < me.z ? ' far' : ' past'}" data-goal="${g[0]}" tabindex="-1" title="${g[1]}, ${dist(g)}" style="left:${put[i].x.toFixed(1)}px;top:${put[i].y.toFixed(1)}px">${icon(looks[g[0]])}</button>`).join('')
  const row = (g) => {
    const state = mine(g) ? (tracked === 'auto' ? 'Shown now' : 'Tracking') : ''
    return `<button class="${mine(g) ? 'on' : ''}" data-goal="${g[0]}" aria-pressed="${tracked === g[0]}">${icon(looks[g[0]], 20)}<b>${g[1]}</b><small>${[state, dist(g), state ? '' : g[0] === 'story' ? 'Story' : ['Main goal', 'Side goal', ''][tierOf(g[0])]].filter(Boolean).join(', ')}</small></button>`
  }
  const free = tracked === 'auto' ? '' : '<button data-goal="auto"><b>Whatever is closest</b><small>Changes by itself as you travel</small></button>'
  return `<h3 class="nearh">Near you</h3><div class="near"><div class="nearmap" style="width:${W}px;height:${H}px"><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Map of the goals near you. Up is ${earth ? 'north' : 'the way ahead'}"><rect width="${W}" height="${H}" fill="#e6e0bd"/>${land}${lines}<g transform="translate(${you.x.toFixed(1)} ${you.y.toFixed(1)}) rotate(${Math.round((me.head * 180) / Math.PI)})"><path d="M0-12 8 9 0 4-8 9Z" fill="#e8483c" stroke="#fff" stroke-width="2"/></g></svg>${marks}</div><div class="nearlist"><p>Pick a goal to track it. The red arrow is you.</p>${rows.map(row).join('') || '<p>Nothing close by. Keep driving.</p>'}${free}${more ? `<button data-tab="goals"><b>All goals</b><small>${more} more, further away</small></button>` : ''}</div></div>`
}

// ---- signs in the world
const SEEN = 650
const LOST = 720

/** The game puts a goal without a place yet a little ahead on the lane, so that it leads on. There is nothing there. */
export const placed = (g) => ((g[0] === 'wild' && g[2].startsWith('None in sight')) || g[1] === 'Reach the ground' ? [g[0], g[1], g[2], null] : g)

/** The goals that get a sign, nearest first. `was` are the kinds with a sign now: they keep it a little longer, so none flickers. */
export function signs(goals, { cur, me, earth, was, most }) {
  return goals
    .map(placed)
    .filter((g) => g[3] && g[0] !== cur && g[0] !== 'lights' && (!earth || ON_EARTH.includes(g[0])))
    .map((g) => [g, Math.hypot(g[3][0] - me.x, g[3][2] - me.z)])
    .filter(([g, d]) => d < (was.has(g[0]) ? LOST : SEEN))
    .sort((a, b) => a[1] - b[1])
    .slice(0, most)
}

/** Moves signs up until none covers another. `taken` are boxes already in use. A box is [middle, top, width, height]. */
export function stack(boxes, taken) {
  const used = [...taken]
  return boxes.map(([x, y, w, h]) => {
    let top = y
    for (let i = 0; i < 6; i++) {
      const hit = used.find((u) => Math.abs(u[0] - x) < (u[2] + w) / 2 && top < u[1] + u[3] && top + h > u[1])
      if (!hit) {
        used.push([x, top, w, h])
        return top
      }
      top = hit[1] - h - 2
    }
    return null
  })
}

export const signHtml = (g, looks) => `${icon(looks[g[0]], 20)}<b>${g[1]}</b><span></span>`
