# Rainy Day Games

Small games that run in the browser. No backend; progress stays in `localStorage`.

## Commands

- `npm install`
- `npm run dev`: http://localhost:5280
- `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`
- `npm run preview`: serves the build on port 5281
- `BASE_PATH=/folder npm run build`: for hosting below a folder

## Layout

- `src/App.tsx`: entry page. The part of the address after `#` picks the game.
- `src/games/<game>/`: one folder per game, loaded only when opened.

## Lanternhold

Runs through four wilds and a base to build. Address: `#/lanternhold`.

- `rules/`: all game rules in plain TypeScript. No DOM, no Three.js, seeded random numbers.
  - `buildings.ts`, `units.ts`, `items.ts`: numbers to balance.
  - `economy.ts`: caps, builders, upgrades, passing time.
  - `items.ts` also picks the five blades and three bows that go into a fight (`carried`): the player's own choice (`along` on the item), then the best, and what is missing is lent.
  - `army.ts`: training, drills, Runeforge (random pieces, power).
  - `tiers.ts`: the five materials of gear (Bogiron, Kilnbronze, Rimesteel, Duskglass, Lanternsteel) and which level drops which ore.
  - `workbench.ts`: recipes, prices, raising a piece to the next material, melting ore down into the next one.
  - `battle.ts`: the one simulation behind the wilds, raids and defences. Also brews (`DRAUGHTS`), spells (`SPELLS`), the special ability (the worn relic, or a flare without one), target lock and auto attack. `HERO_TAKES` is the share of a blow that reaches the hero.
  - `puzzle.ts`: the lantern riddles that keep the way out of a maze shut (clues, chains, the hint for whoever is stuck, solver for the bots).
  - `dungeon.ts`, `raid.ts`: maps (two mazes in each of the wilds; the code still calls a run a dungeon), enemy bases, raiding parties.
  - `campaign.ts`: what a battle or an absence does to the save.
  - `save.ts`: versions, migration, damaged saves.
- `view/`: Three.js. Reads the rules, never changes them. Models, textures and sounds are generated in code: `voxels.ts` has the shapes, `pieces.ts` the parts that models share, `plants.ts` what grows, `figures.ts` everybody who walks (`GARB` is what foes wear in each of the wilds), `wilds.ts` what makes the forest, the canyon, the snowfields and the swamp different (their light and ground is in `scenery.ts`), `paint.ts` draws the icons from the same models. Equal buildings share one model; shadows are redrawn every second frame, and a fight that cannot keep up lowers its resolution.
- `ui/`: React HUD and menus.
- `game.ts`: joins them; owns the frame loop and the save.
- `input.ts`: keys, mouse, and the stick and buttons of a touch screen (`ui/Touch.tsx`), where aiming is automatic (`autoAim`), as it is for J and K on a keyboard. Keys: 1 to 5 blades, R and T bow, Z X C V B brews, E F G spells, Q special, H rally, Shift and 1 to 6 troops.
- `tests/`: `bots.ts` plays battles without a screen, `ui.test.tsx` clicks through the HUD and `play.test.tsx` plays the whole loop with keys and mouse, both without WebGL. `random.test.tsx` presses whatever can be pressed and checks the hold after every step; more of it: `VITE_SEEDS=1,2,3 VITE_STEPS=400 npx vitest run --silent=false random`.

The window opened last owns the save; others step back. `savedAt` is the moment up to which the hold has been moved forward, so only the clock may change it, never the act of saving.

During a fight the storage holds the hold as if the player had just fled (`toKeep` in `game.ts`), so a page the browser drops loses no loot. A defence is not decided this way: the raiders are still due. `cut` keeps the result until it has been shown.

The save lives in the browser. The pause menu writes it to a file and reads it back. A hold that gets replaced is kept under a second key, and the same menu brings it back. Sound and picture settings stay with the device.

### Changing the save

1. Raise `SAVE_VERSION` in `rules/state.ts`.
2. Add the step from the old version to `MIGRATIONS` in `rules/save.ts`.
3. Cover it in `tests/save.test.ts`.

A new field with a default inside `settings`, `stats` and the other nested records needs no new version.

## Wrong Way, Penguin

A penguin stops halfway across the ice: back to fishing, or home to the camp? Either way it gets lost and heads for the mountains, 70 km inland. Address: `#/wrong-way-penguin`.

- `rules/`: plain TypeScript, no DOM, seeded random numbers.
  - `world.ts`: phases (`choice`, `crossing`, `trek`, `end`), walking, sliding, strength, `help`, `take` and `honk`, the choice at a fork (`forkAt`, `choosePath`), and what is dangerous on each way.
  - `land.ts`: the forks (`FORKS`: lake or ridge, then gorge or slope), the middle of each way (`lane`) and the height of the ground. Slopes change the speed of walking and sliding, and the view draws the same land.
  - `track.ts`: zones, fish, ridges, cracks, the loose ice of the gorge, and the slope that breaks away (`BREAK`, `brokenTo`).
  - `plates.ts`: the thin ice. Every seed has one row of thick plates that leads across.
  - `souls.ts`: those who need help (six on every way, `via` marks who lives on only one), what it costs, and `honour`. Above 0 at the pass the ending is `kind`, otherwise `cold`.
  - `walk.ts`: the walk as it was at the start of the last stretch, in `localStorage`, for "Go on with your walk". What does not fit the rules is ignored. A changed `track.ts` gives a kept walk another land; raise `v` when that matters.
  - `journal.ts`: endings found, furthest walk and sound, in `localStorage`.
- `view/`: Three.js and sound, all generated in code. `sky.ts` has the light of the day by how far the walk has come, `mirror.ts` the reflecting lake and sea (one extra pass while they are in sight), `snowfield.ts` the land, `peaks.ts` the mountains beside the way, `floes.ts` the plates, `debris.ts` what flies when ice breaks. A computer that cannot keep up gets fewer pixels.
- `ui/`: React. `game.ts` joins them.
- `tests/bots.ts` walks 40 different trails along each of the four routes. After changing a number in the rules, `npx vitest run wrong-way` says whether helping everybody is still possible.

## Falldown

The robo cart game is a finished page of its own in `public/falldown/`, outside the React app: no types, lint or tests here. Address: `falldown/index.html`. Do not edit it there: `npm run falldown` takes `src/index.html` and `src/game.js` from the Falldown project beside this one, adds the "All games" link and the full screen button, and corrects a shader that hid some leaves and the layout on phones. `src/falldown.test.ts` checks both. `scripts/falldown-phone.js` and `.css` are the touch controls: a stick, buttons for what the keyboard has a key for, and `forTouch`, which rewrites every hint that names a key. A new key in Falldown needs a button and a rule there; the test finds hints without one. `scripts/falldown-goals.js` and `.css` hold which goals are main or side goals (a new kind of goal counts as small until it is added there), the "Near you" map on the Map page, the offer to track a new goal, and which goals get a sign in the world (`stepSigns` in `scripts/falldown.mjs` draws the badge and the beam). The part marked "Speed" there makes the game lighter: simpler grass, islets and far models, no reflection while the lake is hidden, and no reading of page sizes while drawing (reading `innerWidth` or `offsetHeight` in every picture took half of the game's own time). `scripts/falldown-cart.js` and `.css` hold the numbers behind the steering kit (`handling`: other upgrades add a little), the cart stats on the Upgrades page, the help for a low battery (half of the time a power cell on the road, otherwise a thunderstorm), lightning (one hit in ten fills the battery to 400%, `trail.over` in the save) and how many people to help before a companion comes (`HELP`). It loads Three.js and its fonts from the internet.
