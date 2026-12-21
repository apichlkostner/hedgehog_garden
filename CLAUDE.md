# Hedgehog Garden

A cozy browser game. By day the player builds a garden on a tile grid; by night hedgehogs are simulated. Written in TypeScript and built with Vite, with no runtime dependencies. All graphics are drawn in code on a canvas; there are no image assets. Gameplay and the file layout are in README.md.

## Commands

- `npm run dev`: dev server on http://localhost:5173
- `npm run typecheck`: `tsc --noEmit` (strict, with `noUnusedLocals` and `noUnusedParameters`)
- `npm run build`: type-check plus a production build to `dist/`

There is no test suite. After a change, run `npm run typecheck`. For a change to the simulation, also run the season simulation described under Verifying.

## Architecture rules

- **Records vs actors.** A `HedgehogRecord` (in `types.ts`, kept in `GameState`) is persistent and saved. An `Actor` (in `night.ts`) holds per-night state and wraps a record. Only `GameState` is serialized. Never put actors or insects into it: they hold circular references (`insect.claimed`).
- **The garden is frozen during the night.** `Night` caches food tiles, water spots, holes and habitat in its constructor. Placing and removing items is only allowed by day (`applyTool` returns early while a night is running).
- **Render cache.** `Renderer` draws the tiles once to an offscreen layer. After any change to the garden, set `renderer.dirty = true`. Food pellets are drawn every frame, because portions change during the night.
- **Coordinates.** The simulation uses tile units as floats; a tile's centre is `x + 0.5`. Pixels (`TILE = 24`) appear only in `render.ts`.
- **Texts and languages.** All player-facing text lives in `src/lang/` (`en.ts` is the reference; every other language is typed as `Messages`, so a missing key is a type error). Only UI code (`main.ts`, `render.ts`) calls `tr()`. The simulation and game logic stay language-free: they return codes (`PlaceReason`) or messages built with `msg(key, params)` from `messages.ts`, with ids and numbers as params, never translated words. Hedgehog names come from the dictionary via `setNamePool()`. The language preference is stored under `hedgehog-garden-lang`, outside `GameState`.
- **Save format.** It lives in `localStorage` under `hedgehog-garden-save-v1` with `version: 1`. If you change the shape of `GameState`, `Tile` or `HedgehogRecord`, handle old saves in `loadGame()` or bump the version.

## Adding a garden item

1. Add it to the `ItemType` union in `types.ts`.
2. Add an entry to `ITEMS` in `garden.ts` (mechanics only), and its name and description to `tiles` in every file in `src/lang/` (in `de.ts` with its grammatical gender). Its properties (`insects`, `cover`, `nest`, `water`, `food`, `walkCost`, `walkable`, `onFence`) drive both the AI and the attractiveness score.
3. Add a `case` to `drawTile()` in `render.ts`.
4. If it produces prey, add its prey kinds to `PREY` in `night.ts`.

## Adding a language

Create `src/lang/xx.ts` exporting a `Messages` object (copy `de.ts`, which shows how to handle grammar with functions), and add it to `DICTS` in `i18n.ts`. The switch in the header lists it automatically. For a new log message, add its params to `LogMessages` in `messages.ts` and a text function to every language.

## Balance

Simulation constants are at the top of `night.ts`. Weight gain per bug and per meal, the nightly loss, coin rewards and the litter rules are in `endNight()` in `game.ts`. The season calendar and the insect multiplier per month are at the top of `game.ts`. After a balance change, run the season simulation and compare a bare garden with a well-stocked one: habitat should clearly matter.

## Verifying

- **Season simulation (no browser).** Write a script in the scratchpad that imports `newGame`, `Night`, `endNight` and `placeItem` from `src/`. Bundle it with `npx esbuild script.ts --bundle --platform=node --format=esm --outfile=out.mjs` and run it with node. Loop over 24 nights, calling `night.update(0.05)` until `night.done`. Log events and report lines are `Msg` objects; format them with `en.log[m.key](m.params)` if you want to read them. Without `setNamePool()` hedgehogs are named `🦔 1`, `🦔 2`, … .
- **Screenshots.**
  - Chromium is a snap. It cannot write to `/tmp`, so save screenshots in a folder under `$HOME` and delete it afterwards.
  - Command: `chromium --headless --disable-gpu --window-size=1400,850 --virtual-time-budget=3000 --screenshot=...`.
  - `requestAnimationFrame` does not advance in headless mode. To see a night, temporarily step `night.update()` in a loop and call `renderer.draw()` once, then remove that debug code.

## Working with the user

- Go step by step. For a new feature, first agree on the design and where it fits in the architecture. Then build it in small steps, explaining each one and checking in before the next. Don't deliver large finished pieces at once: the user wants to understand and shape the code.
- Commit only when asked.
