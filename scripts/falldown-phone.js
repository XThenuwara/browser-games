// Falldown on a touch screen: a thumb stick, buttons for what otherwise has only a key, and hints that name those buttons.
// scripts/falldown.mjs copies this beside the game. It reaches the game through window.__fd.

/** What a hint says about a key, in the words of the buttons on the screen. `at` is what the button for E says now. */
export function forTouch(text, at = 'Pack', home = 'Go home') {
  return text
    .replace(/<\/?kbd>/g, '')
    .replace(/\b(press|hold) <b>([A-Z]|Shift|Space)<\/b>/gi, '$1 $2')
    .replace(/Press T while driving to switch without opening this page\.?/, 'While driving, tap the goal on the left to see what is near.')
    .replace(/Press T to track something else, or G to see every objective/, 'Tap the goal on the left to track something else')
    .replace(/Press J to jump( it)?/, 'Tap Jump')
    .replace(/\b([Pp])ress C to scan/g, '$1ress Scan')
    .replace(/\b([Pp])ress Z to rest/g, '$1ress Rest')
    .replace(/\b([Pp])ress E beside (them|it)( to talk)?/g, '$1ress Talk beside $2')
    .replace(/(person on the road and )press E/, '$1press Talk')
    .replace(/(camp and )press E/, '$1press Camp')
    .replace(/\b([Hh])old F to fire/g, '$1old Fire')
    .replace(/\b([Pp])ress F\b/g, '$1ress Reel in')
    .replace(/, X to change weapon/, ', Swap to change weapon')
    .replace(/\b([Pp])ress X(?= to change)/g, '$1ress Swap')
    .replace(/\b([Hh])old Shift to land/g, '$1old Down to land')
    .replace(/\b([Hh])old Shift to boost/g, '$1old Boost')
    .replace(/\b([Hh])old Shift\b/g, '$1old Boost')
    .replace(/\b([Hh])old Space\b/g, '$1old Up')
    .replace(/\b([Pp])ress ([EVZCQRJT])\b(?!')/g, (_, p, k) => `${p}ress ${{ E: at, V: 'Shock', Z: 'Rest', C: 'Scan', Q: 'Cruise', R: home, J: 'Jump', T: 'Goals' }[k]}`)
    .replace(/\b([Pp])ress (?=[A-Z])/g, (_, p) => (p === 'P' ? 'Tap ' : 'tap '))
}

/** Where the thumb is, as steering from -1 to 1 and as the keys for going and braking. The middle is quiet. */
export function stickAt(dx, dy, reach) {
  const far = Math.hypot(dx, dy)
  const k = far > reach ? reach / far : 1
  const x = (dx * k) / reach
  const y = (dy * k) / reach
  const quiet = (v, m) => (Math.abs(v) < m ? 0 : (v - Math.sign(v) * m) / (1 - m))
  const turn = quiet(x, 0.12)
  // Gentle near the middle, full at the edge.
  return { x: x * reach, y: y * reach, turn: Math.sign(turn) * Math.abs(turn) ** 1.4, go: y < -0.3, brake: y > 0.45 }
}

/** Resting is offered from here on. Before that it only takes up room. */
const REST_BELOW = 60

const KEYNAME = { C: 'Scan', F: 'Fire', V: 'Shock', 2: 'Drone', 3: 'Jet' }

export function start(fd, doc = document) {
  const $ = (id) => doc.getElementById(id)
  const box = doc.createElement('div')
  box.id = 'phone'
  box.innerHTML = `<div id="stick" role="group" aria-label="Steer. Up goes, down brakes"><i></i></div>
<div id="acts"><button data-tap="KeyE" data-act="talk"></button><button data-hold="KeyF" data-act="fire">Fire</button><button data-tap="KeyF" data-act="reel">Reel in</button><button data-tap="KeyV" data-act="shock">Shock</button><button data-tap="KeyX" data-act="swap">Swap</button><button data-tap="KeyJ" data-act="jump">Jump</button><button data-tap="KeyZ" data-act="rest"></button><button data-tap="KeyC" data-act="scan">Scan</button><button data-tap="KeyR" data-act="back"></button><button data-tap="KeyP" data-act="paint">Paint</button></div>
<button data-hold="KeyW" data-act="go">Go</button><button data-hold="KeyS" data-act="brake">Brake</button><button data-hold="Space" data-act="up" aria-label="Lift off or climb">Up</button><button data-hold="ShiftLeft" data-act="boost">Boost</button>`
  $('touch').after(box)
  doc.documentElement.classList.add('phone')

  // Two fingers can hold the same key, for example the stick and Go. It is let go with the last of them.
  const held = new Map()
  const hold = (who, codes) => {
    const was = held.get(who) ?? []
    if (codes.length) held.set(who, codes)
    else held.delete(who)
    const all = new Set([...held.values()].flat())
    for (const c of was) if (!all.has(c)) fd.keys.delete(c)
    for (const c of codes) {
      if (!was.includes(c)) fd.press(c)
      fd.keys.add(c)
    }
  }
  /** Keeps the finger's events coming when it slides off. Throws when the finger is already gone; the press counts anyway. */
  const follow = (el, id) => {
    try {
      el.setPointerCapture(id)
    } catch {
      // Then pointerup or pointercancel ends it.
    }
  }
  const buzz = (ms) => navigator.vibrate?.(ms)

  const stick = $('stick')
  const knob = stick.firstElementChild
  let finger = null
  const move = (e) => {
    const r = stick.getBoundingClientRect()
    const s = stickAt(e.clientX - r.x - r.width / 2, e.clientY - r.y - r.height / 2, r.width * 0.36)
    knob.style.transform = `translate(${s.x}px,${s.y}px)`
    fd.PADS.x = s.turn
    hold('stick', s.go ? ['KeyW'] : s.brake ? ['KeyS'] : [])
  }
  const rest = () => {
    finger = null
    knob.style.transform = ''
    fd.PADS.x = 0
    hold('stick', [])
  }
  stick.addEventListener('pointerdown', (e) => {
    if (finger !== null) return
    e.preventDefault()
    finger = e.pointerId
    follow(stick, finger)
    // Steering with the stick wakes the cart from a rest, as the keys do.
    if (fd.S.rest) fd.press('KeyA')
    move(e)
  })
  stick.addEventListener('pointermove', (e) => e.pointerId === finger && move(e))
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) stick.addEventListener(n, (e) => e.pointerId === finger && rest())

  for (const b of box.querySelectorAll('button')) {
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault()
      buzz(8)
      if (b.dataset.tap) return fd.press(b.dataset.tap)
      const k = b.dataset.hold
      // Boost needs Go as well, and one thumb cannot hold both.
      hold(b, k === 'ShiftLeft' && (fd.S.mode === 'ride' || fd.S.mode === 'boat') ? ['KeyW', k] : [k])
      follow(b, e.pointerId)
    })
    if (b.dataset.hold) for (const n of ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture']) b.addEventListener(n, () => hold(b, []))
    // For a screen reader or a keyboard, which send a click without a finger.
    b.addEventListener('click', (e) => e.detail === 0 && fd.press(b.dataset.tap ?? b.dataset.hold))
  }
  const letGo = () => {
    rest()
    for (const b of box.querySelectorAll('[data-hold]')) hold(b, [])
  }
  addEventListener('blur', letGo)
  doc.addEventListener('contextmenu', (e) => e.target.closest?.('#phone,#c') && e.preventDefault())
  // Opens the map, where the goals near the player can be picked.
  $('track').addEventListener('click', () => fd.press('KeyN'))

  // One button shows the vehicle in use and opens the others.
  const forms = $('forms')
  let shut = 0
  forms.addEventListener(
    'click',
    (e) => {
      const b = e.target.closest('button')
      if (!b || b.id === 'cruise') return
      const open = forms.classList.contains('open')
      clearTimeout(shut)
      forms.classList.toggle('open', !open)
      if (open) return
      shut = setTimeout(() => forms.classList.remove('open'), 5000)
      if (b.getAttribute('aria-pressed') === 'true') e.stopPropagation()
      else forms.classList.remove('open')
    },
    true,
  )

  const here = () => (fd.meet.near ? 'Talk' : fd.TV.near ? 'Trade' : fd.spot !== null ? 'Camp' : '')
  const act = Object.fromEntries([...box.querySelectorAll('[data-act]')].map((b) => [b.dataset.act, b]))
  let bite = false
  const show = () => {
    const { S, trail, fight, lk } = fd
    const ground = S.mode === 'ride' || S.mode === 'boat'
    const guns = Object.keys(trail.guns).length
    const on = {
      talk: !!here(),
      fire: !!trail.gun && !lk.st && fight.n > 0,
      reel: lk.st > 0,
      shock: !!trail.shock && fight.n > 0,
      swap: guns > 1 && fight.n > 0,
      jump: fd.inv('spring') && S.mode === 'ride' && !fight.n,
      // The game knows when these can be used and what they are called. Going home from the trail is in the menu.
      rest: !fight.n && !$('restb').hidden && (!!S.rest || !!S.stopR || trail.bat < REST_BELOW),
      scan: !fight.n && !$('scanb').hidden,
      back: !fight.n && !$('up').hidden && $('up').textContent !== 'Go home',
      paint: !$('paint').hidden,
      up: S.mode === 'fly' || S.mode === 'fall' || fd.has('drone'),
    }
    for (const k in on) {
      if (act[k].hidden !== on[k]) continue
      act[k].hidden = !on[k]
      if (!on[k] && act[k].dataset.hold) hold(act[k], [])
    }
    if (on.talk && act.talk.textContent !== here()) act.talk.textContent = here()
    const gun = on.fire ? fd.GUNS.find((q) => q[0] === trail.gun)?.[1].split(' ')[0] : ''
    if (gun && act.fire.lastElementChild?.textContent !== gun) act.fire.innerHTML = `Fire<small>${gun}</small>`
    const say = (b, t) => b.textContent !== t && (b.textContent = t)
    if (on.rest) say(act.rest, S.rest ? 'Go on' : S.stopR ? 'Stopping' : $('restb').textContent.startsWith('Rest in') ? $('restb').textContent : 'Rest')
    act.rest.classList.toggle('low', trail.bat < 25)
    if (on.back) say(act.back, $('up').textContent.replace(' the ', ' '))
    doc.documentElement.classList.toggle('air', !ground)
    doc.body.classList.toggle('named', +getComputedStyle($('card')).opacity > 0.05)
    const low = ground ? 'Boost' : 'Down'
    if (act.boost.textContent !== low) act.boost.textContent = low
    if (bite !== (lk.st === 2)) {
      bite = lk.st === 2
      act.reel.classList.toggle('now', bite)
      if (bite) buzz([40, 40, 40])
    }
    if (fd.paused && held.size) letGo()
  }
  setInterval(show, 100)
  show()

  // Runs before the next picture, so the key is never seen.
  const word = (t) => forTouch(t, here() || 'Pack', $('up').textContent || 'Go home')
  const reword = (el) => {
    if (el.id !== 'body') {
      const t = word(el.innerHTML)
      if (t !== el.innerHTML) el.innerHTML = t
      return
    }
    // A key can stand in a tag of its own there. What can be pressed is left alone.
    for (const p of el.querySelectorAll('p')) if (!p.querySelector('button,input') && word(p.innerHTML) !== p.innerHTML) p.innerHTML = word(p.innerHTML)
    const texts = doc.createTreeWalker(el, 4)
    while (texts.nextNode()) {
      const t = word(texts.currentNode.data)
      if (t !== texts.currentNode.data) texts.currentNode.data = t
    }
  }
  for (const id of ['hint', 'msg', 'side', 'body']) new MutationObserver(() => reword($(id))).observe($(id), { childList: true, characterData: true, subtree: true })
  new MutationObserver(() => {
    const k = $('news').querySelector('kbd')
    if (KEYNAME[k?.textContent]) k.textContent = KEYNAME[k.textContent]
    const s = $('news').querySelector('span')
    if (s && s.innerHTML !== word(s.innerHTML)) s.innerHTML = word(s.innerHTML)
  }).observe($('news'), { childList: true, subtree: true })

  // Cruising needs no finger, and the phone would go dark.
  let lock = null
  const awake = async () => {
    if (lock || doc.hidden || !doc.body.classList.contains('play')) return
    try {
      lock = await navigator.wakeLock?.request('screen')
      lock?.addEventListener('release', () => (lock = null))
    } catch {
      lock = null
    }
  }
  doc.addEventListener('pointerup', awake)
  doc.addEventListener('visibilitychange', awake)
}

// oxlint-disable-next-line no-underscore-dangle
const fd = globalThis.window?.__fd
if (fd && matchMedia('(pointer: coarse)').matches) start(fd)
