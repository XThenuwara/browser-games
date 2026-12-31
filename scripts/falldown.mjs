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
page = add(page, '</style>', STYLE + ['phone', 'goals'].map((n) => readFileSync(new URL(`falldown-${n}.css`, import.meta.url), 'utf8')).join(''), true)
page = add(page, '<div id="goal" hidden></div>', '<button id="offer" hidden></button>', true)
// All parts are asked for at once, not one after the other.
{
  const three = page.match(/"three":"([^"]+)"/)[1]
  const tail = /<script type="importmap">[^\n]*?<\/script>/.exec(page)[0]
  page = add(page, tail, `\n<link rel="modulepreload" href="${three}"><link rel="modulepreload" href="game.js"><link rel="modulepreload" href="goals.js">`)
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

mkdirSync(to, { recursive: true })
writeFileSync(new URL('index.html', to), page)
writeFileSync(new URL('game.js', to), game)
for (const n of ['phone', 'goals']) copyFileSync(new URL(`falldown-${n}.js`, import.meta.url), new URL(`${n}.js`, to))
// An added name may exist in the game already. Then nothing would start.
execFileSync(process.execPath, ['--check', fileURLToPath(new URL('game.js', to))], { stdio: 'inherit' })
