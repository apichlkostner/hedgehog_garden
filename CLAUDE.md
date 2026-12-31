# Hedgehog Garden

A cozy browser game in TypeScript and Vite: build a garden by day, watch simulated hedgehogs by night. No asset files: graphics and sounds are computed in code. The modules and the data flow are in [docs/architecture.md](docs/architecture.md), the simulation in [docs/algorithms.md](docs/algorithms.md).

After a change, run `npm run typecheck` and `npm test`. After a change to the simulation, also `npm run sim`.

## Easy to miss

- Only `GameState` is saved. Per-night state (`Actor`, insects), guests and the winter never go into it. What can be computed, such as `isSafe()`, is not stored.
- If the shape of `GameState`, `Tile` or `HedgehogRecord` changes, bring old saves up to date in `parseGame()` and extend `isSound()` in `saves.ts`.
- The garden must not change while a `Night` runs: it caches tiles. After any change to the garden, set `renderer.dirty = true`.
- Guests, winter, sound and drawing only look at the simulation and never affect it.
- The simulation contains no text: it returns codes or `msg(key, params)`. Texts are in `src/lang/`, in every language.
- Imported files are untrusted, and names end up in `innerHTML`: see `parseImport()`.
- The game sends nothing. A network request, a new storage key or a file from another server needs a change of the privacy text (`about` in every language, with its date `asOf`).
- The published page lies in a subfolder: never load a file by an absolute path.

## This file

- Keep this file short. A rule belongs here only if breaking it would go unnoticed; a rule about one place in the code is a comment there.
