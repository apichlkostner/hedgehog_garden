# Hedgehog Garden

A cozy browser game. By day the player builds a garden on a tile grid; by night hedgehogs are simulated. Written in TypeScript and built with Vite, with no runtime dependencies. All graphics are drawn in code on a canvas; there are no image assets. Gameplay and the file layout are in README.md.

## Commands

- `npm run dev`: dev server on http://localhost:5173
- `npm run typecheck`: `tsc --noEmit` (strict, with `noUnusedLocals` and `noUnusedParameters`)
- `npm run build`: type-check plus a production build to `dist/`
- GitHub Actions (`.github/workflows/ci.yml`) runs tests and build on every pull request, and publishes `main` at https://apichlkostner.github.io/hedgehog_garden/. The build uses relative paths (`--base=./`), because the page lives in a subfolder: never load a file by an absolute path.
- `npm test`: run the Vitest suite in `tests/` once (`npm run test:watch` re-runs on change)
- `npm run sim [-- seeds]`: balance report, a bare garden vs a well-stocked one (with and without its pond ramp), averaged over seeded seasons
- `npm run sim:csv [-- seeds]`: the same seasons as `nights.csv` and `hedgehogs.csv` in `sim-output/` (git-ignored), for plots; columns are in README.md

After a change, run `npm run typecheck` and `npm test`. For a change to the simulation or balance, also run `npm run sim`.

## Architecture rules

- **Records vs actors.** A `HedgehogRecord` (in `types.ts`, kept in `GameState`) is persistent and saved. An `Actor` (in `night.ts`) holds per-night state and wraps a record. Only `GameState` is serialized. Never put actors or insects into it: they hold circular references (`insect.claimed`).
- **The garden is frozen during the night.** `Night` caches food tiles, water spots, holes and habitat in its constructor. Placing and removing items is only allowed by day (`applyTool` returns early while a night is running).
- **Insect populations.** `Tile.insects` (habitat items only, not the lawn) is saved. `Night` works on its own copy and records what was eaten in `night.eaten`; only `endNight()` changes the saved value (eaten, then growth). Capacity is computed by `insectCapacity()`, never stored.
- **Pond ramps.** `Tile.ramp` (ponds only) is saved; whether a pond is safe is computed by `pondIsSafe()`, never stored. A ramp is not an `ItemType`: its price and rules are `RAMP` and `canPlaceRamp()` in `garden.ts`. At a pond the simulation knows no drone, only its flight time; `drawRescue()` in `render.ts` derives the drone's position from the actor's timer. The drone that searches the houses for a rescued mother's hoglets is simulated (`night.drones`). A hedgehog with `awayNights > 0` is at the rescue centre and must not take part in a night.
- **Weights and temperature.** `GameState.temperature` is the coming night's temperature, drawn in `endNight()`; `Night` doesn't use it. `bornThisYear` is saved and ends in spring, while `hoglet` ends when it leaves the nest. The weight needed for winter is computed by `hibernationWeight()`, never stored.
- **Render cache.** `Renderer` draws the garden once to an offscreen layer: lawn texture, ground, shadows, objects. After any change to the garden, set `renderer.dirty = true`. `Renderer.stamp()` keeps a picture per tile, repainted when its type or `seed` changes: a drawing that depends on anything else (neighbours, populations) must not go through it, and none may reach more than `TILE_MARGIN` beyond its tile. Food pellets are drawn every frame, because portions change during the night.
- **Sprites.** `hedgehog-art.ts` paints the hedgehog in code once per walking pose and caches it for the current screen scale; `drawHedgehog()` in `render.ts` only places it. Judge changes at game size (about 45 px), not in close-up: fine detail turns into noise. Items are calmer than the hedgehogs, so that these stand out.
- **Ambient life is decoration.** Fireflies and butterflies are known only to the drawing code: `render.ts` computes their positions as functions of time, anchored to habitat tiles (`insects-art.ts` only paints the butterfly). Never move them into the simulation or `GameState`; animals the hedgehogs interact with belong in `night.ts`.
- **Coordinates.** The simulation uses tile units as floats; a tile's centre is `x + 0.5`. Pixels (`TILE = 24`) appear only in `render.ts` and the art files (`items-art.ts`, `insects-art.ts`, `hedgehog-art.ts`, `drone-art.ts`; helpers in `draw.ts`).
- **Texts and languages.** All player-facing text lives in `src/lang/` (`en.ts` is the reference; every other language is typed as `Messages`, so a missing key is a type error). Only UI code (`main.ts`, `render.ts`, `gardens-window.ts`, `about-window.ts`) calls `tr()`. The simulation and game logic stay language-free: they return codes (`PlaceReason`) or messages built with `msg(key, params)` from `messages.ts`, with ids and numbers as params, never translated words. Hedgehog names come from the dictionary via `setNamePool()`. The language preference is stored under `hedgehog-garden-lang`, outside `GameState`.
- **Saved gardens.** Only `saves.ts` touches them in `localStorage`: the list under `hedgehog-garden-saves`, garden 1 under `hedgehog-garden-save-v1` (the only save before there were several), the others under that key plus `-<id>`. If you change the shape of `GameState`, `Tile` or `HedgehogRecord`, handle old saves in `parseGame()` in `game.ts` or bump the `version`, and update `isSound()` in `saves.ts`, which checks imported files.
- **The privacy text must stay true.** `about` in every file in `src/lang/` says which data is processed, and that the game sends nothing. Anything new that touches this (a network request, a storage key for another purpose, a file loaded from another server, another host) needs a change of that text in every language, with its date (`asOf`). Name and email are in `contact.ts`; `tests/about.test.ts` fails while the email is a placeholder.
- **Imported files are untrusted.** Names and log texts are put into `innerHTML`; `parseImport()` removes the HTML characters from every text of the game. A garden's name keeps them, so show it only through `textContent`. Numbers need limits too: a huge one can freeze the night or stop the drawing. Export the saved garden, never the live `game`: a running night changes it.

## Adding a garden item

1. Add it to the `ItemType` union in `types.ts`.
2. Add an entry to `ITEMS` in `garden.ts` (mechanics only), and its name and description to `tiles` in every file in `src/lang/` (in `de.ts` with its grammatical gender). Its properties (`insects`, `cover`, `nest`, `water`, `food`, `walkCost`, `walkable`, `onFence`) drive both the AI and the attractiveness score.
3. Draw it in `items-art.ts`: a `case` in `drawGround()` if it is flat (drawn under the shadows), or in `drawObject()` if it stands on the ground, plus its footprint and height in `SHADOWS` in `render.ts` (objects without an entry there are not drawn).
4. Place one in `stockGarden()` in `demo.ts`, so that `?demo` shows it (`tests/demo.test.ts` checks this). `npm run sim` uses the same garden, so its numbers shift.
5. If it produces prey, add its prey kinds to `PREY` in `night.ts`; a new kind also needs a drawing in `PREY_ART` in `insects-art.ts`.

## Adding a language

Create `src/lang/xx.ts` exporting a `Messages` object (copy `de.ts`, which shows how to handle grammar with functions), and add it to `DICTS` in `i18n.ts`. The switch in the header lists it automatically. For a new log message, add its params to `LogMessages` in `messages.ts` and a text function to every language.

## Balance

Simulation constants are at the top of `night.ts`. Weight gain per bug and per meal, the night temperatures, the chance of a litter per month (`LITTER_CHANCE`) and the winter loss are at the top of `game.ts`, coin rewards in `endNight()`. What a night costs (`nightlyLoss()`, from weight and temperature), the food outside the garden and the winter goals are in `hedgehog.ts`. In the stocked garden about 85 % of this year's young should reach 500 g, and hardly any 700 g; one season in `npm run sim` has only about 3 young, so use many seeds for this. The risk at a pond is `FALL_CHANCE` (`night.ts`), the price and length of a rescue `DRONE_COST` and `RESCUE_NIGHTS` (`game.ts`). The season calendar, the insect multiplier per month and the insects' growth (`INSECT_GROWTH`, `INSECT_SETTLING`) are at the top of `game.ts`; their capacity and starting fill (`INSECTS_PER_UNIT`, `NEW_HABITAT_FILL`) are in `garden.ts`. After a balance change, run `npm run sim` and compare the bare and the stocked garden: habitat should clearly matter, and the stocked garden's insects should settle at about 50–75 % from June on. The guard in `tests/season.test.ts` fails if it stops mattering; if a change is meant to shift the numbers, update the expected values noted there.

## Verifying

- **Tests.** Vitest, in `tests/` (type-checked with the rest via `tsconfig.json`). Unit tests cover `garden.ts`, `pathfinding.ts` and `endNight()` in `game.ts`; `tests/saves.test.ts` covers old saves, the list of gardens and imported files; `tests/season.test.ts` plays seeded seasons and guards that habitat matters and that insect populations settle; `tests/night.test.ts` covers surfacing and eating, `tests/tooltip.test.ts` the insect line.
  - `endNight()` reads only `night.actors` and `night.eaten`: test its rules with `fakeNight()` and `hog()` from `tests/helpers.ts` instead of running a night.
  - Randomness: the code calls `Math.random` directly. In tests, use `fixRandom(v)` or `seedRandom(seed)` from the helpers (restored by `vi.restoreAllMocks()` in `afterEach`). Don't thread an RNG through game code for tests.
  - `localStorage` does not exist in Node: stub it with `vi.stubGlobal` (see `tests/saves.test.ts`).
- **Season simulation (no browser).** `scripts/season.ts` has `runSeason(seed, setup, onNight)`, where the optional `onNight` gets a `NightLog` after each night; `withSeed()` and `stockGarden()` are in `src/demo.ts`, shared with the demo mode; `npm run sim` prints averages for a bare and a stocked garden, and the stocked one without its ramp. For one-off experiments, import these from a scratchpad script and run it with `npx tsx`. Log events and report lines are `Msg` objects; format them with `en.log[m.key](m.params)` if you want to read them. Without `setNamePool()` hedgehogs are named `🦔 1`, `🦔 2`, … .
- **Demo mode (dev server only).** `?demo` shows the stocked garden with every item by day, `?demo&night=0.4` the night played to 40 % and paused (0 to below 1); `&seed=7` gives another variation; `&steep` leaves out the pond's ramp (`?demo&steep&seed=6&night=0.39` shows a rescue; balance changes may shift it); `&family` stops where a mother has just fallen in, before the drone searches for her hoglets, and finds a fitting seed by itself. The picture is still and the same on every load, so before/after screenshots can be compared. The demo never reads or writes the saved gardens, and hides the *Gardens* button. `main.ts` guards it with `import.meta.env.DEV`; keep that out of `demo.ts`, which also runs in Node.
- **Screenshots.**
  - Chromium is a snap. It cannot write to `/tmp`, so save screenshots in a folder under `$HOME` and delete it afterwards.
  - Command: `chromium --headless --disable-gpu --window-size=1400,850 --virtual-time-budget=3000 --screenshot=... 'http://localhost:5173/?demo&night=0.4'`. Quote the URL, and use a dev server that is already running: Vite refuses to start a second one.
  - `requestAnimationFrame` does not advance in headless mode, so a running night cannot be captured: use `?demo&night=`.
  - To judge drawing details, add `--force-device-scale-factor=2` and crop with `magick in.png -crop WxH+X+Y +repage out.png`.

## Working with the user

- For a new feature, first agree on the design, the steps and where it fits in the architecture. Once the plan is approved, build all steps without checking in between; the user reviews the finished feature. Stop only for a decision that the plan leaves open, or if the user asks to see each step. At the end, explain what was built and how it fits together: the user wants to understand and shape the code.
- Keep [docs/roadmap.md](docs/roadmap.md) current: when a feature is agreed, put it under *Now* with its steps; when it is finished, move it to *Done* with the date, in the same commit as the work. Read it at the start of a session to see where things stand.
- Commit, push or open a pull request only when the user tells you to, each one separately: being asked to commit is not permission to push, and being asked to build a feature or create a branch is not permission to commit. When the user asks for commits on a feature branch, make one per step. Otherwise leave finished work uncommitted, say what changed and wait.
