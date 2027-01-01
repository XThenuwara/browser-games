// Takes the newest Falldown into this site:  npm run falldown [-- folder of the Falldown project]
// Added are the way back to the list of games and a full screen button. One graphics error is put right, and falldown-phone.js and .css make it playable by touch.
// falldown-goals.js and .css add the map of goals near the player, goals by weight, and the offer to track a new one.
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const from = `${process.argv[2] ?? '../falldown'}/src`
const to = new URL('../public/falldown/', import.meta.url)

/** Stops when Falldown has changed so much that an addition no longer finds its place. */
function add(text, place, more, before = false) {
  if (text.split(place).length !== 2) throw new Error(`Not found exactly once in Falldown: ${place}`)
  return text.replace(place, () => (before ? more + place : place + more))
}

/** Puts something in the place of what stands there once. */
function swap(text, place, other) {
  return add(text, place, other).replace(place + other, () => other)
}

const GAMES = '<a class="games" href="../">All games</a>'
const STYLE = `.games{pointer-events:auto;display:inline-flex;align-items:center;min-height:48px;padding:0 20px;border-radius:4px;background:#0b1c2bb0;color:#fff;font:600 20px/1 "Barlow Condensed",sans-serif;text-decoration:none}.games:hover{background:#0b1c2b}.games:focus-visible{outline:3px solid #ffb066;outline-offset:3px}
#title [data-fs]{background:#0b1c2bb0;color:#fff}
/* The title only fades, so what is on it would still catch taps meant for the steering. */
body.play #title .games,body.play #title [data-fs]{display:none}
#body .games{min-height:44px;font-size:20px;background:#1d2a33}
html:not(.fs) [data-fs]{display:none}
`
// An iPhone cannot fill the screen, so the button stays away there.
const SCRIPT = `<script>
if (document.fullscreenEnabled) {
  document.documentElement.classList.add('fs');
  document.addEventListener('click', e => { if (e.target.closest('[data-fs]')) (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}); }, true);
  document.addEventListener('fullscreenchange', () => { for (const b of document.querySelectorAll('[data-fs]')) b.textContent = document.fullscreenElement ? 'Leave full screen' : 'Full screen'; });
}
</script>
`

let page = readFileSync(`${from}/index.html`, 'utf8')
page = add(page, '<button id="again" hidden>Start over</button>', `<button data-fs="1">Full screen</button>${GAMES}`)
page = add(page, '</style>', STYLE + ['phone', 'goals', 'cart'].map((n) => readFileSync(new URL(`falldown-${n}.css`, import.meta.url), 'utf8')).join(''), true)
page = add(page, '<div id="goal" hidden></div>', '<button id="offer" hidden></button>', true)
// All parts are asked for at once, not one after the other.
{
  const three = page.match(/"three":"([^"]+)"/)[1]
  const tail = /<script type="importmap">[^\n]*?<\/script>/.exec(page)[0]
  page = add(page, tail, `\n<link rel="modulepreload" href="${three}"><link rel="modulepreload" href="game.js"><link rel="modulepreload" href="goals.js"><link rel="modulepreload" href="cart.js">`)
}
page = add(page, '<div id="mark2">', '<div id="signs" aria-hidden="true"></div>', true)
page = add(page, '<script type="module" src="game.js"></script>', SCRIPT, true)
page = add(page, '<script type="module" src="game.js"></script>', '\n<script type="module" src="phone.js"></script>')
let game = add(readFileSync(`${from}/game.js`, 'utf8'), '<button data-home="1">Tow home</button>', `<button data-fs="1">\${document.fullscreenElement ? 'Leave full screen' : 'Full screen'}</button>${GAMES}`)

// What the buttons on a phone need.
game = add(game, 'window.__fd = {', ' press, lk, inv, has, get signs() { return signO; }, get lakeQ() { return lakeQ; },')

// Goals: the map of what is near, the list by weight, and the offer.
game = `import { byTier, nearHtml, offers as goalOffers, placed, signHtml, signs, stack, tierOf, TIERS } from './goals.js';\n${game}`
game = add(game, 'function nextGoal() {', `const offer = goalOffers(BL); let offered = null;
function stepOffer(dt) {
  const o = offer.step(dt, track.list, track.cur, S, S.mode !== 'title' && !S.cut && !(S.end > 0) && !S.rest && !fight.n && !meet.near && !meet.job && track.until <= uT.value); if (o === offered) return; offered = o; const e = $('offer'); e.hidden = !o; if (!o) return;
  e.style.setProperty('--k', TK[o[0]][1]); e.style.top = $('track').getBoundingClientRect().bottom + 8 + 'px'; e.innerHTML = \`<small>New \${TIERS[tierOf(o[0])][1].toLowerCase()}\${o[0] === 'story' ? ': story' : ''}</small><b>\${o[1]}</b><span><kbd>T</kbd>Track</span>\`; tone(620, 0, .14, .05, 'triangle', 830);
}
$('offer').addEventListener('click', () => { if (offer.now) nextGoal(); canvas.focus({ preventScroll: true }); });
// Lights and errands have no fixed place. The marker on the screen knows where they are.
function nearNow() {
  const e = cam.matrixWorld.elements, spot = m => m.T && uT.value - m.T[3] < .5 ? [m.T[0], m.T[4], m.T[1]] : null, l = objectives().map(placed).map(o => o[3] ? o : [o[0], o[1], o[2], (o[0] === track.cur ? spot($('mark2')) : null) || (o[0] === 'lights' ? spot($('mark')) : null)]);
  return nearHtml({ goals: l, tracked: trail.goal, cur: track.cur, me: { x: S.x, z: S.z, head: Math.atan2(-e[8], e[10]) }, looks: TK, dist: goalDist, lane: cx, shore: shoreU, earth: !!S.world });
}
// Signs in the world: a beam in the colour of the goal, and over it a badge that can be tapped. The tracked goal has a marker already and gets a taller beam.
const newsAt = { t: -1, r: null }, signO = new Map(), goalBeamG = new THREE.CylinderGeometry(.6, .45, 70, 16, 1, true).translate(0, 35, 0);
function signFor(id) {
  let m = signO.get(id); if (m) return m; const mat = beamM.clone(); mat.uniforms.uT = uT; mat.uniforms.uC = { value: new THREE.Color(TK[id][1]).offsetHSL(0, .3, -.14) }; mat.fragmentShader = 'varying vec2 vU;varying float vD;uniform vec3 uC;uniform float uA;void main(){gl_FragColor=vec4(uC,uA*(1.-vU.y)*sin(vU.x*3.1416)*smoothstep(8.,70.,vD));}'; mat.uniforms.uA = { value: 0 }; mat.blending = THREE.NormalBlending;
  m = { beam: new THREE.Mesh(goalBeamG, mat), el: document.createElement('button'), a: 0, name: '', far: '' }; m.beam.renderOrder = 7; m.beam.frustumCulled = false; scene.add(m.beam); m.el.tabIndex = -1; m.el.style.setProperty('--k', TK[id][1]);
  m.el.addEventListener('click', () => { trail.goal = id; S.goalT = 0; S.goalMiss = 0; track.t = 0; track.until = 0; route.until = uT.value + 8; toast(\`Tracking <b>\${m.name}</b>\`); tone(700, 0, .12, .07, 'triangle', 1000); save(); canvas.focus({ preventScroll: true }); }); $('signs').append(m.el); signO.set(id, m); return m;
}
function stepSigns(dt, T, kind, on) {
  const small = VW < 700, was = new Set([...signO].filter(q => q[1].on).map(q => q[0])), l = on && !fight.n && !RUN.on && !meet.job ? signs(track.list, { cur: kind, me: S, earth: !!S.world, was, most: small ? 3 : 4 }) : [], shown = new Map(l.map(q => [q[0][0], q])), see = p => { ringP(p).applyMatrix4(cam.matrixWorldInverse); const z = p.z; p.applyMatrix4(cam.projectionMatrix); return z < 0 && Math.abs(p.x) < .96 ? [(p.x * .5 + .5) * VW, (-p.y * .5 + .5) * VH] : null; };
  const own = on && T && kind !== 'lights' && kind !== 'fight' && TK[kind] && T[4] > -1e5; if (own) signFor(kind);
  const at = [], taken = []; if (T) { const q = see(_pb.set(T[0], T[4], T[1])); if (q) taken.push([q[0], q[1] - 80, 84, 84]); } if (S.newsT > 0) { if (!(newsAt.t > uT.value - .5)) { newsAt.r = $('news').getBoundingClientRect(); newsAt.t = uT.value; } const r = newsAt.r; taken.push([r.x + r.width / 2, r.y, r.width, r.height]); }
  for (const [o, d] of l) { const m = signFor(o[0]), [x, y, z] = o[3]; if (!m.on) m.p = [x, y, z]; else for (let i = 0; i < 3; i++) m.p[i] = damp(m.p[i], o[3][i], 6, dt); if (m.name !== o[1]) { m.name = o[1]; m.el.innerHTML = signHtml(o, TK); } const far = d > 999 ? (d / 1000).toFixed(1) + ' km' : Math.round(d / 5) * 5 + ' m'; if (far !== m.far) { m.far = far; m.el.lastElementChild.textContent = far; }
    const q = see(_pb.set(m.p[0], m.p[1] + 1 + d * .025, m.p[2])), named = d < 260; if (q && d > 12) at.push([m, [q[0], q[1] - 50 - (named ? 18 : 0), named ? Math.max(40, m.name.length * 7.4) : 40, named ? 70 : 52], named]); }
  const top = stack(at.map(q => q[1]), taken), low = VH * .17, vis = new Set(); at.forEach(([m, b, named], i) => { if (top[i] === null || top[i] < low || top[i] > VH * .74) return; vis.add(m); m.el.classList.toggle('named', named); m.el.style.transform = \`translate(\${b[0].toFixed(1)}px,\${(top[i] + (named ? 18 : 0)).toFixed(1)}px)\`; });
  for (const [id, m] of signO) { const s = shown.has(id), t = own && id === kind; m.on = s; m.el.classList.toggle('on', vis.has(m)); m.a = damp(m.a, t ? .95 : s ? .75 : 0, 4, dt); m.beam.visible = m.a > .02; if (t) m.beam.position.set(T[0], T[4] - 3, T[1]); else if (s) m.beam.position.set(m.p[0], m.p[1] - 3, m.p[2]); const w = 1 + Math.hypot(m.beam.position.x - S.x, m.beam.position.z - S.z) / 90; m.beam.scale.set(w, t ? 2 : 1, w); m.beam.material.uniforms.uA.value = m.a; }
}
`, true)
game = add(game, "stepRoute(dt, T, kind);", ' stepSigns(dt, T, kind, true);')
game = add(game, 'function nextGoal() { route.until = uT.value + 8; const l = [\'auto\', ...', 'byTier(')
game = swap(game, "byTier(objectives().map(o => o[0])], k = l[", "byTier(objectives()).map(o => o[0])], k = offer.take() || l[")
game = swap(game, "routeI.visible = routeR.visible = false; return; }\n  const side =", "routeI.visible = routeR.visible = false; stepOffer(dt); stepSigns(dt, null, '', false); return; }\n  const side =")
game = add(game, 'track.cur = kind;', ' stepOffer(dt);')
game = swap(game, "</div>${objectives().map(o => `<div class=\"line\"><div><em", "</div>${byTier(objectives()).map((o, i, l) => `${i && tierOf(l[i - 1][0]) === tierOf(o[0]) ? '' : `<h3>${TIERS[tierOf(o[0])][0]}</h3>`}<div class=\"line\"><div><em")
game = swap(game, "h = (chartIn() !== null ? chartHtml() : '') + mapHtml();", "h = nearNow() + (chartIn() !== null ? chartHtml() : '') + mapHtml();")
// The page opens at its top now, where the near map is, and not at the land the player is in.
game = swap(game, "if (fresh) $('body').querySelector('.here')?.scrollIntoView({ block: 'nearest' });", "if (fresh) $('body').scrollTop = 0;")

// Speed. Reading the size of the window or of a message made the browser lay out the whole page again for every picture.
// Both are kept instead, and read again only when they change.
{
  const start = game.indexOf('function pin(mk, p, bd)')
  const stop = game.indexOf('\n}\n', start)
  const pin = game.slice(start, stop)
  if (start < 0 || !pin.includes('innerWidth')) throw new Error('pin has changed in Falldown')
  const kept = swap(pin, "$('msg').offsetHeight", 'msgH()').replaceAll('innerWidth', 'VW').replaceAll('innerHeight', 'VH')
  game = game.slice(0, start) + `let VW = innerWidth || 1, VH = innerHeight || 1, msgT0 = '', msgH0 = 0; addEventListener('resize', () => { VW = innerWidth || 1; VH = innerHeight || 1; msgT0 = ''; });
const msgH = () => { const e = $('msg'), t = e.textContent; if (t !== msgT0) { msgT0 = t; msgH0 = e.offsetHeight; } return msgH0; };
` + kept + game.slice(stop)
}

// Grass that is not right beside the cart: each blade is one triangle instead of three, a little wider to cover as much.
// The shader shrinks grass to nothing at 62 m, so what lies beyond is not sent at all.
game = add(game, 'const tuft = grassGeo();', `
const tuftFar = (() => { const P = tuft.attributes.position, p = [], h = []; for (let b = 0; b < 6; b++) { const i = b * 5, mx = (P.getX(i) + P.getX(i + 1)) / 2, mz = (P.getZ(i) + P.getZ(i + 1)) / 2; for (const j of [i, i + 1]) { p.push(mx + (P.getX(j) - mx) * 1.6, 0, mz + (P.getZ(j) - mz) * 1.6); h.push(0); } p.push(P.getX(i + 4), P.getY(i + 4), P.getZ(i + 4)); h.push(1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aH', new THREE.Float32BufferAttribute(h, 1)); g.setIndex([...Array(18).keys()]); return g; })();
const smallScreen = Math.min(screen.width, screen.height) < 600;   // a phone: the bend of a blade is less than a pixel
function grassLod(m, d) { const g = m.geometry, f = smallScreen || d > 14 ? tuftFar : tuft; if (g.index !== f.index && (g.index === tuft.index || g.index === tuftFar.index)) { g.index = f.index; g.attributes.position = f.attributes.position; g.attributes.aH = f.attributes.aH; } if (d > 70) g.instanceCount = 0; }`)
game = swap(game, "for (const m of c.grass) m.geometry.instanceCount = Math.ceil(m.userData.full * lerp(1, .35, sst(8, 46, Math.abs(m.userData.z - z) - m.userData.w)));", "for (const m of c.grass) { const e = Math.abs(m.userData.z - z) - m.userData.w; m.geometry.instanceCount = Math.ceil(m.userData.full * lerp(1, .35, sst(8, 46, e))); grassLod(m, e); }")

// The islets hang beside and below the trail. From the trail itself their simple shapes are enough; off the edge they are whole again.
game = swap(game, 'const isletGeo = (() => { const g = new THREE.SphereGeometry(1, 40, 30)', 'const isletOf = (W, H) => { const g = new THREE.SphereGeometry(1, W, H)')
{
  const at = game.indexOf('const isletOf =')
  const end = game.indexOf('g.computeVertexNormals(); return g; })();', at)
  if (end < 0 || end - at > 900) throw new Error('isletGeo has changed in Falldown')
  game = game.slice(0, end) + 'g.computeVertexNormals(); return g; }, isletGeo = isletOf(40, 30), isletFar = isletOf(18, 13);' + game.slice(end + 'g.computeVertexNormals(); return g; })();'.length)
}
game = add(game, 'function world(dt) {', `let islSimple = false; function islLod() {
  const simple = S.y > -25 && (S.mode === 'ride' || S.mode === 'boat' || S.mode === 'title'); if (simple === islSimple) return; islSimple = simple; isl.geometry = simple ? isletFar : isletGeo; islTrunks.geometry = simple ? lodOf(trunkGeo, 14) : trunkGeo; islTrees.geometry = simple ? lodOf(clumpGeo, 14) : clumpGeo;
}
`, true)
game = add(game, 'falls.visible = up;', ' islLod();')

// Woods on the mountains: a tree a kilometre away is a few pixels, and a third of its cards fill it.
game = swap(game, 'if (m.geometry === clumpGeo) {', 'if (m.geometry === clumpGeo || m.geometry === clumpGeo.far) { m.geometry = far < 1 ? clumpGeo : clumpGeo.far ??= fewer(clumpGeo, 3);')
// Simple models from 60 m on, not from 120 m.
game = swap(game, 'const L = !gfx.lod || d < 3 ? 0', 'const L = !gfx.lod || d < 2 ? 0')

// The graphics chip tells whether any of the lake was seen. When hills hide it, the reflection is not drawn.
game = add(game, 'let mirrorTick = 0;', ` const lakeQ = { gl: renderer.getContext(), q: null, busy: false, asked: false, seen: true };
water.onBeforeRender = () => { if (lakeQ.busy || !lakeQ.gl.createQuery) return; lakeQ.q ??= lakeQ.gl.createQuery(); lakeQ.gl.beginQuery(lakeQ.gl.ANY_SAMPLES_PASSED_CONSERVATIVE, lakeQ.q); lakeQ.asked = true; };
water.onAfterRender = () => { if (!lakeQ.asked) return; lakeQ.gl.endQuery(lakeQ.gl.ANY_SAMPLES_PASSED_CONSERVATIVE); lakeQ.asked = false; lakeQ.busy = true; };
function lakeSeen() { if (lakeQ.busy && lakeQ.gl.getQueryParameter(lakeQ.q, lakeQ.gl.QUERY_RESULT_AVAILABLE)) { lakeQ.seen = !!lakeQ.gl.getQueryParameter(lakeQ.q, lakeQ.gl.QUERY_RESULT); lakeQ.busy = false; } return lakeQ.seen; }
`)
game = swap(game, 'if (water.visible && (mirrorTick++', 'if (water.visible && lakeSeen() && (mirrorTick++')

// Leaf cards that stand alone have no instanceMatrix. Their shader failed, and they were never drawn.
// Once Falldown does this itself, nothing is found here and nothing happens.
game = game.replace(/(\\n)(transformed\.xz\+=vec2\(\.05,\.03\)[^']*instanceMatrix\[3\]\[0\]\);)(?=')/, '$1#ifdef USE_INSTANCING$1$2$1#endif')

// The cart: handling as an upgrade, stats, help when the battery is low, lightning, and companions for those who help. The numbers are in falldown-cart.js.
game = `import { AGAIN, aim, feel, FULL, handling, HELP, LOW, lucky, range, rescue, specHtml, STRIKE, stopWay, topSpeed, turnRadius, WARN } from './cart.js';\n${game}`
/** Changes every place inside one function, or line, that starts with `head`. */
function inside(head, end, change) {
  const at = game.indexOf(head)
  const stop = game.indexOf(end, at)
  if (at < 0 || stop < 0 || game.indexOf(head, at + 1) > 0) throw new Error(`Not found exactly once in Falldown: ${head}`)
  const part = game.slice(at, stop)
  const now = change(part)
  if (now === part) throw new Error(`Nothing changed in ${head}`)
  game = game.slice(0, at) + now + game.slice(stop)
}

// Handling.
game = swap(game, 'solar: 0, cool: 0, jet: 0 }', 'solar: 0, cool: 0, jet: 0, steer: 0 }')
game = add(game, "const UPS = [", "['steer', 'Steering kit', 'Turns tighter, slides less and brakes sooner. Every other upgrade adds a little to it', [{ wood: 4, copper: 3 }, { stone: 5, petal: 4 }, { amber: 5, gear: 4 }, { star: 2, frost: 6 }]], ")
game = add(game, 'const UPFX = {', ' steer: () => `handling ${hand().toFixed(1)}, turns in ${turnRadius(hand()).toFixed(1)} m`,')
game = swap(game, 'motor: () => `${Math.round(18 * (1 + trail.up.motor * .12) * 3.6)} km/h`', 'motor: () => `${Math.round(topV() * 3.6)} km/h`')
game = add(game, 'const UMAX = {', ' steer: 6,')
game = add(game, "UMAT = {", " steer: 'gear',")
game = add(game, 'function ride(dt) {', `const hand = () => handling(trail.up);
const baseV = () => 18 * (1 + tyreBonus().v) * (1 + .03 * fitLv('vane')) * (1 + trail.up.motor * .12) * (1 + .12 * perk(5)) * (fed('feast') ? 1.12 : 1), topV = () => topSpeed(baseV(), 7), boostV = () => topSpeed(baseV() * 1.55, 12);
function specs() {
  const h = hand(), v = topV(), b = boostV(), c = capOf(), up = trail.up, l = [['Top speed', Math.round(v * 3.6), 'km/h', v / 27, 'Motor and tyres'], ['With boost', Math.round(b * 3.6), 'km/h', b / 42, 'Motor and tyres'], ['Handling', h.toFixed(1), 'of 10', h / 10, 'Steering kit, and a little from every upgrade'], ['Turns in', turnRadius(h).toFixed(1), 'm at 50 km/h', 6.6 / turnRadius(h), 'Handling'], ['Stops in', stopWay(h).toFixed(1), 'm from 50 km/h', 5 / stopWay(h), 'Handling'], ['Battery', Math.round(c), 'charge', c / 630, 'Battery and its health'], ['Range', (range(c, v, tyreBonus().u) / 1000).toFixed(1), 'km without sun', range(c, v) / 27000, 'Battery'], ['Sunlight', (1 + up.solar * .9).toFixed(1), 'times', (1 + up.solar * .9) / 6.4, 'Solar panel'], ['Rest', restPct(), '% each', restPct() / 100, 'Rest kit'], ['Reach', (2.5 + up.magnet * 1.6).toFixed(1), 'm', (2.5 + up.magnet * 1.6) / 12.1, 'Magnet'], ['Pack', packMax(), 'of each', packMax() / 76, 'Backpack']];
  if (has('cool')) l.push(['Heat', Math.round(cool() * 100), '%, less is better', 1.05 - cool(), 'Cooling fins']); if (has('drone')) l.push(['Flight', flySecs(flyTime()), 's', flyTime() / 120, 'Rotors and battery']); if (has('jet')) l.push(['Jet', Math.round(jetTop() * 3.6), 'km/h', jetTop() / 228, 'Jet engine']); return specHtml(l);
}
`, true)
game = swap(game, "if (tab === 'up') h = (mayUpgrade()", "if (tab === 'up') h = specs() + (mayUpgrade()")
game = swap(game, 'toast(`<b>${u[1]}</b> level ${trail.up[u[0]]}`);', 'toast(`<b>${u[1]}</b> level ${trail.up[u[0]]}<small> Handling ${hand().toFixed(1)}</small>`);')
inside('function ride(dt) {', '\n}\n', (t) => {
  t = swap(t, 'if (DODGE.r > 0) st = 0; S.steer = damp(S.steer, st, 7, dt);', 'const HN = feel(title ? 1 : hand()); if (DODGE.r > 0) st = 0; S.steer = damp(S.steer, st, HN.quick, dt);')
  t = swap(t, '(S.air ? .5 : boatM ? 1 : 1.7 / (1 + S.v * .035))', '(S.air ? .5 : boatM ? HN.turn : 1.7 * HN.turn / (1 + S.v * .035 * HN.fade))')
  t = swap(t, ': fast ? 3.6 : 7) * (.3 + .7 * SUS.grip);', ': fast ? 3.6 : 7) * HN.grab * (.3 + .7 * SUS.grip);')
  t = swap(t, 'if (brake) a -= 12;', 'if (brake) a -= 12 * HN.stop;')
  return swap(t, 'rough * (S.roll ? .025 : .04) * S.v', 'rough * HN.rough * (S.roll ? .025 : .04) * S.v')
})
game = swap(game, 'S.yaw += S.steer * .95 * Math.max(1, S.v / 64)', 'S.yaw += S.steer * .95 * feel(hand()).air * Math.max(1, S.v / 64)')
game = swap(game, 'S.yaw += S.steer * 1.7 * dt;', 'S.yaw += S.steer * 1.7 * feel(hand()).air * dt;')

// The battery can hold four times its charge after a lucky strike. It is used up like any other charge, and nothing tops it up before that.
if (game.split('trail.bat = Math.min(capOf(), trail.bat + ').length !== 6) throw new Error('Charging has changed in Falldown')
game = game.replaceAll('trail.bat = Math.min(capOf(), trail.bat + ', 'trail.bat = upTo(')
game = add(game, 'function stepBattery(dt) {', `function upTo(n) { return Math.max(trail.bat, Math.min(capOf(), trail.bat + n)); }
// A storm that comes to help neither drains the battery nor hides the sun from it.
const wildS = () => S.rainy ? 0 : S.storm || 0;
`, true)
game = swap(game, 'bat: 100, health: 100,', 'bat: 100, over: 0, health: 100,')
game = swap(game, 'n.bat = num(d.bat, 0, 400, 100);', 'n.bat = num(d.bat, 0, 9999, 100); n.over = d.over ? 1 : 0;')
inside('function stepBattery(dt) {', '\n}\n', (t) => swap(t, 'trail.bat = clamp(trail.bat - use * dt, 0, capOf());', 'trail.bat = clamp(trail.bat - (trail.over ? Math.max(0, use) : use) * dt, 0, capOf() * (trail.over ? FULL : 1)); if (trail.over && trail.bat <= capOf()) trail.over = 0; stepRescue(dt);').replaceAll('(S.storm || 0)', 'wildS()'))
game = swap(game, "$('fill').style.width = trail.bat / fullCap() * 100 + '%';", "$('fill').style.width = Math.min(100, trail.bat / fullCap() * 100) + '%';")
game = swap(game, "$('fill').style.background = S.charging ?", "$('fill').style.background = trail.over ? '#b99bff' : S.charging ?")
game = swap(game, "$('wear').textContent = S.charging ?", "$('wear').textContent = trail.over ? 'Overcharged' : S.charging ?")

// Low battery: a power cell on the road ahead, or a thunderstorm.
game = add(game, 'function wanted(add) {', "\n  if (RESC.at && !!S.world === RESC.at[3]) add('b' + RESC.n, 'cell', RESC.at[0], RESC.at[1], RESC.at[2]);")
// The ring stays the first child: the game shows that one only from close by.
game = swap(game, 'r.renderOrder = 4; m.add(r); findG.add(m);', "r.renderOrder = 4; m.add(r); if (id[0] === 'b') { const b = new THREE.Mesh(rescG, RESC.m); b.renderOrder = 7; m.add(b); } findG.add(m);")
if (game.split("id[0] === 'h' ? 4 : 1").length !== 3) throw new Error('Finds have changed in Falldown')
game = game.replaceAll("id[0] === 'h' ? 4 : 1", "id[0] === 'h' ? 4 : id[0] === 'b' ? 2 : 1")
game = swap(game, "if (k === 'cell') { charge(15);", "if (k === 'cell' && n > 1) { RESC.at = null; charge(capOf() * .3); toast('<b>+30%</b> Power cell'); return; }\n  if (k === 'cell') { charge(15);")
game = add(game, 'function stepFinds(dt) {', `const RESC = { n: 0, at: null, done: false, m: starBeamM.clone() }; RESC.m.uniforms.uT = uT; RESC.m.blending = THREE.NormalBlending; RESC.m.fragmentShader = 'varying vec2 vU;varying float vD;void main(){gl_FragColor=vec4(.05,.85,.4,.85*(1.-vU.y)*sin(vU.x*3.1416)*smoothstep(4.,30.,vD));}'; const rescG = new THREE.CylinderGeometry(1, .7, 60, 16, 1, true).translate(0, 30, 0);
function rescueSpot() {                     // on the road, the way the cart is going, clear of road blocks
  const to = Math.cos(S.yaw) < 0 ? 1 : -1; for (let d = 70; d < 260; d += 15) { const z = S.z + to * d; if (S.world) return [road(z), earth.position.y + earthH(road(z), z) + .12, z, true];
    const x = cx(z), y = skyH(x, z), b = Math.floor((BZ - z) / BL); if (y > -1e6 && nearBase(x, z) > 20 && ![0, 1].some(i => { const o = b >= 0 && blkPut(b, i); return o && Math.abs(o.z - z) < 14; })) return [x, y + .12, z, false]; } return null;
}
function stepRescue(dt) {
  if (S.called > 0) S.called -= dt; const q = trail.bat / capOf(); if (q > AGAIN) RESC.done = false; if (RESC.at && (!!S.world !== RESC.at[3] || Math.hypot(RESC.at[0] - S.x, RESC.at[2] - S.z) > 400)) RESC.at = null;
  if (q >= LOW || RESC.done || S.mode !== 'ride' || S.air || S.br || S.cut || S.rest || S.end > 0 || fight.n || nearBase(S.x, S.z) < 20 && !S.world) return; RESC.done = true;
  if (rescue(Math.random()) === 'cell') { const p = rescueSpot(); if (!p) return; RESC.at = p; RESC.n++; findT = 0; note('A power cell lies on the road ahead. Drive over it', 4); tone(660, 0, .2, .08, 'triangle', 990); }
  else if (!S.world && !(S.storm > .3)) { S.called = 75; S.rainy = 1; }
}
`, true)

// The marker for a low battery leads to that cell, and to a camp otherwise.
game = swap(game, "const c = S.world ? [outpost.position.x,", "const c = RESC.at ? [RESC.at[0], RESC.at[1] + 2, RESC.at[2]] : S.world ? [outpost.position.x,")
game = swap(game, "$('side').textContent = 'Low battery. Stop at a camp to charge, or press Z to rest';", "$('side').textContent = RESC.at ? 'It lies on the road ahead. Drive over it' : 'Low battery. Stop at a camp to charge, or press Z to rest';")
game = swap(game, "low: 'Charge up',", "low: RESC.at ? 'Power cell' : 'Charge up',")

// Thunderstorms: lightning strikes near the cart. One hit in ten fills the battery four times over.
game = add(game, 'function stepStorm(dt, up) {', "const stormB = () => S.rainy ? 0 : S.bio || 0, stormName = () => S.rainy ? 'Thunderstorm' : STORMN[S.bio || 0];\n", true)
inside('function stepStorm(dt, up) {', '\n}\n', (t) => {
  t = swap(t, ': stormAt(S.z), st =', ': S.called > 0 ? 1 : S.rainy ? 0 : stormAt(S.z), st =')
  t = swap(t, 'S.toldS = 0; return;', 'S.toldS = 0; if (!(S.called > 0)) S.rainy = 0; return;')
  t = swap(t, '${STORMN[S.bio || 0]}. Star shards fall in storms, so look for the white glow', "${stormName()}. ${STORM[stormB()].l ? 'Lightning strikes where a ring lights up. A hit can fill the battery to 400%' : 'Star shards fall in storms, so look for the white glow'}")
  return t.replaceAll('S.bio || 0', 'stormB()')
})
game = swap(game, 'w = hi ? STORM[near]', 'w = hi ? S.rainy ? RAIN : STORM[near]')
game = swap(game, "S.storm > .5 ? STORMN[S.bio || 0]", 'S.storm > .5 ? stormName()')
game = swap(game, '(STORM[S.bio || 0].l ? .13 : 0)', '(STORM[stormB()].l ? .13 : 0)')
game = add(game, 'function stepTrail(dt) {', `const BOLT = { t: 5, w: 0, on: 0, x: 0, y: 0, z: 0, ring: new THREE.Mesh(ringFG, ringFM.clone()), l: [] };
{ const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3.4, 5), transparent: true, depthWrite: false }), rnd = rng(41); BOLT.ring.material.color.setRGB(1.2, 1.6, 3); BOLT.ring.renderOrder = 4; BOLT.ring.visible = false; scene.add(BOLT.ring);
  for (let n = 0; n < 3; n++) { const g = [], arm = (x, y, z, k, w) => { const ax = (rnd() - .5) * 6, az = (rnd() - .5) * 6; while (y > 0 && k--) { const Y = Math.max(0, y - 3 - rnd() * 4), main = w > .1, r = Math.min(4.5, Y * .28), X = main ? (rnd() - .5) * 2 * r : x + ax * (.5 + rnd()), Z = main ? (rnd() - .5) * 2 * r : z + az * (.5 + rnd()); g.push(limb([x, y, z], [X, Y, Z], w, w, '#ffffff')); if (main && Y > 15 && rnd() < .35) arm(X, Y, Z, 3, .05); x = X; y = Y; z = Z; } }; arm(0, 90, 0, 40, .12); const o = new THREE.Mesh(merge(g), m); o.visible = false; o.frustumCulled = false; o.renderOrder = 8; scene.add(o); BOLT.l.push(o); } }
function struck() {
  S.joy = 1; if (lucky(Math.random())) { trail.over = 1; trail.bat = capOf() * FULL; S.low = false; RESC.at = null; toast('<b>400%</b> Struck by lightning'); say('Struck by lightning. The battery holds 400%', 5); burst(S.x, S.y + 1.2, S.z, 140, 10, [1, .8, 2]); chime(6); save(); return; }
  S.shake = Math.max(S.shake, 1); S.v *= .7; burst(S.x, S.y + 1, S.z, 50, 6, [.8, 1, 2]); note('Struck by lightning. No extra charge this time', 2.5);
}
function stepBolts(dt) {
  const B = BOLT; if (B.on > 0) { B.on -= dt; for (const o of B.l) if (o.visible) o.visible = B.on > 0 && (CALM || B.on > .3 || B.on < .22); }
  const ok = S.storm > .6 && STORM[stormB()].l && !S.world && S.y > -60 && S.mode !== 'title' && S.mode !== 'fall' && !S.cut && !(S.end > 0);
  if (B.w > 0) { B.w -= dt; const u = clamp(B.w / WARN); B.ring.scale.setScalar(STRIKE / .62 * (1 + u * 1.2)); B.ring.material.opacity = .9 - .5 * u; if (B.w > 0) return; B.ring.visible = false; if (!ok) return;
    const o = B.l[Math.random() * 3 | 0], d = Math.hypot(S.x - B.x, S.z - B.z); o.position.set(B.x, B.y, B.z); o.rotation.y = Math.random() * TAU; for (const q of B.l) q.visible = q === o; B.on = .42; if (!CALM) S.flash = 1; burst(B.x, B.y + .3, B.z, 40, 7, [1, 1.2, 2.4]); const far = 1 / (1 + d / 12); tone(1400, 0, .12, .16 * far, 'sawtooth', 90); tone(70, .02, 1.8, .34 * far, 'triangle', 32); if (d < 30) S.shake = Math.max(S.shake, .5 * far); if (d < STRIKE && S.y - B.y < 70) struck(); return; }
  if (!ok || fight.n || meet.near || S.rest || uT.value - (S.inCave ?? -9) < 1.5) return; if ((B.t -= dt) > 0) return; B.t = 4.5 + Math.random() * 5;
  const k = S.mode === 'fly' ? [S.V.x, S.V.z] : [-Math.sin(S.yaw) * S.v, -Math.cos(S.yaw) * S.v], [x, z] = aim(S, { x: k[0], z: k[1] }, Math.random(), Math.random()), y = floorAt(x, z); if (y < -1e6 || nearBase(x, z) < 20) return; B.x = x; B.y = y; B.z = z; B.w = WARN; B.ring.position.set(x, y + .25, z); B.ring.visible = true; tone(1900, 0, .25, .03, 'sine', 2600);
}
`, true)
game = add(game, 'function stepTrail(dt) {', ' stepBolts(dt);')

// Companions come to those who help others, and not only from land 8, 14 and 20 on.
game = swap(game, "const n = g - PALAT[p[0]]; return n < 0 ||", "const n = g - PALAT[p[0]]; return n < 0 && !earned(p[0]) ||")
game = add(game, 'const PALAT = {', "const earned = k => trail.helped >= HELP[k] && (k !== 'volt' || trail.gun); ", true)
game = add(game, 'function helped() { trail.helped++;', " { const p = PALS.find(p => !trail.pal[p[0]]); if (p && trail.helped === HELP[p[0]] && earned(p[0])) tip(`You helped, and word gets round. ${{ pip: 'A small drone', scout: 'A trail dog', volt: 'A guard drone' }[p[0]]} is waiting for you further along the lane`, 5, null, 120); }")
game = swap(game, "t === 'pals' ? Object.keys(trail.pal).length > 0 :", "t === 'pals' ? trail.helped > 0 || Object.keys(trail.pal).length > 0 :")
inside('const palsHtml = () =>', '\nfunction palClick', (t) => {
  const i = t.indexOf(' + (n => n ? `<p>${n === 1')
  if (i < 0) throw new Error('The page of friends has changed in Falldown')
  return t.slice(0, i) + " + PALS.filter(p => !trail.pal[p[0]]).map(([k, n, d], i) => { const m = HELP[k] - trail.helped; return `<div class=\"line\"><div><b>${n}</b><small>${d}</small><small class=\"fx\">${i ? 'Comes after the friend above' : m > 0 ? `Help ${m === 1 ? 'one more person' : m + ' more people'} and ${n} comes to find you` : earned(k) ? `${n} is waiting further along the lane` : 'Comes once you carry a weapon'}</small></div><div class=\"cost\"></div><span></span></div>`; }).join('');"
})
game = add(game, 'window.__fd = {', ' BOLT, RESC, hand, topV, boostV, specs, struck, helped,')

mkdirSync(to, { recursive: true })
writeFileSync(new URL('index.html', to), page)
writeFileSync(new URL('game.js', to), game)
for (const n of ['phone', 'goals', 'cart']) copyFileSync(new URL(`falldown-${n}.js`, import.meta.url), new URL(`${n}.js`, to))
// An added name may exist in the game already. Then nothing would start.
execFileSync(process.execPath, ['--check', fileURLToPath(new URL('game.js', to))], { stdio: 'inherit' })
