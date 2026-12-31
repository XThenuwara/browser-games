// Takes the newest Falldown into this site:  npm run falldown [-- folder of the Falldown project]
// Added are the way back to the list of games and a full screen button. Put right are one graphics error and the layout on phones.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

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
/* On an upright phone speed and height lay under the buttons, and the hint on the task. */
@media(pointer:coarse) and (max-width:560px){.num{top:66px}#dl{white-space:nowrap;max-width:none}#bat{top:130px}#forms{top:166px!important}#track{top:218px}#hint{top:auto;bottom:206px}#feed{bottom:270px}#card{top:326px}}
/* On a phone on its side the hint lay on Cruise, and the battery on the height. */
@media(pointer:coarse) and (min-width:561px) and (max-height:500px){#dl{white-space:nowrap;max-width:none}#bat{top:78px}#forms{top:68px!important;left:auto;right:16px;transform:none}#track{top:115px}#card{top:212px}#hint{top:122px;left:calc(50% + 40px);max-width:calc(100vw - 390px)}}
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
page = add(page, '</style>', STYLE, true)
page = add(page, '<script type="module" src="game.js"></script>', SCRIPT, true)
let game = add(readFileSync(`${from}/game.js`, 'utf8'), '<button data-home="1">Tow home</button>', `<button data-fs="1">\${document.fullscreenElement ? 'Leave full screen' : 'Full screen'}</button>${GAMES}`)

// Leaf cards that stand alone have no instanceMatrix. Their shader failed, and they were never drawn.
// Once Falldown does this itself, nothing is found here and nothing happens.
game = game.replace(/(\\n)(transformed\.xz\+=vec2\(\.05,\.03\)[^']*instanceMatrix\[3\]\[0\]\);)(?=')/, '$1#ifdef USE_INSTANCING$1$2$1#endif')

mkdirSync(to, { recursive: true })
writeFileSync(new URL('index.html', to), page)
writeFileSync(new URL('game.js', to), game)
