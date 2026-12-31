// Takes the newest Falldown into this site:  npm run falldown [-- folder of the Falldown project]
// Added are the way back to the list of games and a full screen button. One graphics error is put right, and falldown-phone.js and .css make it playable by touch.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const from = `${process.argv[2] ?? '../falldown'}/src`
const to = new URL('../public/falldown/', import.meta.url)

/** Stops when Falldown has changed so much that an addition no longer finds its place. */
function add(text, place, more, before = false) {
  if (text.split(place).length !== 2) throw new Error(`Not found exactly once in Falldown: ${place}`)
  return text.replace(place, () => (before ? more + place : place + more))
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
page = add(page, '</style>', STYLE + readFileSync(new URL('falldown-phone.css', import.meta.url), 'utf8'), true)
page = add(page, '<script type="module" src="game.js"></script>', SCRIPT, true)
page = add(page, '<script type="module" src="game.js"></script>', '\n<script type="module" src="phone.js"></script>')
let game = add(readFileSync(`${from}/game.js`, 'utf8'), '<button data-home="1">Tow home</button>', `<button data-fs="1">\${document.fullscreenElement ? 'Leave full screen' : 'Full screen'}</button>${GAMES}`)

// What the buttons on a phone need.
game = add(game, 'window.__fd = {', ' press, lk, inv, has,')

// Leaf cards that stand alone have no instanceMatrix. Their shader failed, and they were never drawn.
// Once Falldown does this itself, nothing is found here and nothing happens.
game = game.replace(/(\\n)(transformed\.xz\+=vec2\(\.05,\.03\)[^']*instanceMatrix\[3\]\[0\]\);)(?=')/, '$1#ifdef USE_INSTANCING$1$2$1#endif')

mkdirSync(to, { recursive: true })
writeFileSync(new URL('index.html', to), page)
writeFileSync(new URL('game.js', to), game)
copyFileSync(new URL('falldown-phone.js', import.meta.url), new URL('phone.js', to))
