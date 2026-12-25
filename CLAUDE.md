# Hedgehog Garden

A cozy browser game. By day the player builds a garden on a tile grid; by night hedgehogs are simulated. TypeScript and Vite, no runtime dependencies. All graphics are drawn in code on a canvas; there are no image assets.

## Commands

- `npm run dev`: dev server on http://localhost:5173
- `npm run typecheck`: `tsc --noEmit` (strict)
- `npm test`: the Vitest suite in `tests/`
- `npm run build`: type-check plus production build to `dist/`
- `npm run sim [-- seeds]`: balance report over seeded seasons (`sim:csv` writes them as CSV)

After a change, run `npm run typecheck` and `npm test`. For a change to the simulation or balance, also run `npm run sim`. CI runs tests and build on every pull request and publishes `main` to GitHub Pages in a subfolder: never load a file by an absolute path.

## Read before you change

The details are in [docs/development.md](docs/development.md). Read the matching section first (find it with `grep -n '^## '`); the rules below are only the short version.

| Change | Section |
| --- | --- |
| `night.ts`, `game.ts`, `garden.ts`, `hedgehog.ts`, `mower.ts` | *Rules: Simulation* |
| `render.ts`, `season-art.ts`, other `*-art.ts` | *Rules: Drawing* |
| `guests.ts`, `winter.ts`, `sound.ts`, `synth.ts` | *Rules: Guests, winter and sound* |
| `src/lang/`, `messages.ts`, `saves.ts`, anything stored, loaded or sent | *Rules: Texts, saves and privacy* |
| A new item, guest or language | *Adding a …* |
| Any balance number | *Balance* |
| Writing tests, demo mode (`?demo`), debug view, screenshots | *Verifying* |

Module overview and data flow: [docs/architecture.md](docs/architecture.md). AI and night rules: [docs/algorithms.md](docs/algorithms.md).

## Rules that always apply

- **State.** Only `GameState` with its `HedgehogRecord`s is saved. Never put actors, insects, guests or the winter into it. What can be computed (`isSafe()`, `insectCapacity()`, `hibernationWeight()`) is never stored.
- **Night.** The garden is frozen while a `Night` runs. Only `endNight()` applies a night's results.
- **Layers.** The simulation and game logic know no DOM, canvas or language. They return codes or `msg(key, params)`; only UI code calls `tr()`. All player-facing text is in `src/lang/`, in every language.
- **Decoration.** Guests, winter, seasons' looks, fireflies, butterflies and sound only look at the game and never affect it. `night.ts` must not import `guests.ts`.
- **Units.** The simulation uses tile units (a tile's centre is `x + 0.5`); pixels appear only in `render.ts`, `debug.ts` and the art files.
- **Rendering.** After any change to the garden, set `renderer.dirty = true`.
- **Saves.** If you change the shape of `GameState`, `Tile` or `HedgehogRecord`, handle old saves in `parseGame()` and update `isSound()` in `saves.ts`.
- **Untrusted text.** Imported files are untrusted: show a garden's name only through `textContent`.
- **Privacy.** The game sends nothing. A network request, new storage key or file from another server needs a change of the `about` text in every language, with its date (`asOf`).
- **Randomness.** Call `Math.random` directly; tests replace it with the helpers in `tests/helpers.ts`. Don't thread an RNG through game code.
- **Dev-only code** (demo, debug view) is guarded by `import.meta.env.DEV` in `main.ts`.

## Working with the user

- For a new feature, first agree on the design, the steps and where it fits in the architecture. Once the plan is approved, build all steps without checking in between; the user reviews the finished feature. Stop only for a decision that the plan leaves open, or if the user asks to see each step. At the end, explain what was built and how it fits together: the user wants to understand and shape the code.
- Keep [docs/roadmap.md](docs/roadmap.md) current: when a feature is agreed, put it under *Now* with its steps; when it is finished, move it to *Done* with the date, in the same commit as the work. Read it at the start of a session to see where things stand.
- Commit, push or open a pull request only when the user tells you to, each one separately: being asked to commit is not permission to push, and being asked to build a feature or create a branch is not permission to commit. When the user asks for commits on a feature branch, make one per step. Otherwise leave finished work uncommitted, say what changed and wait.
- Keep this file short: it is loaded in every session. Details of one area go into `docs/development.md`.
