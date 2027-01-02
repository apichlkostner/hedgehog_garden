# Hedgehog Garden

A cozy browser game in TypeScript and Vite: build a garden by day, watch simulated hedgehogs by night. No asset files except two fonts: graphics and sounds are computed in code. The modules and the data flow are in [docs/architecture.md](docs/architecture.md), the simulation in [docs/algorithms.md](docs/algorithms.md).

After a change, run `npm run typecheck`, `npm run lint` and `npm test`. After a change to the simulation, also `npm run sim`.

## Easy to miss

- Only `GameState` is saved. Per-night state (`Actor`, insects), guests and the winter never go into it. What can be computed, such as `isSafe()`, is not stored.
- If the shape of `GameState`, `Tile` or `HedgehogRecord` changes, bring old saves up to date in `parseGame()` and extend `isSound()` in `saves.ts`.
- The garden must not change while a `Night` runs: it caches tiles. After any change to the garden, set `renderer.dirty = true`.
- Guests, winter, sound and drawing only look at the simulation and never affect it.
- The simulation contains no text: it returns codes or `msg(key, params)`. Texts are in `src/lang/`, in every language.
- Imported files are untrusted, and names end up in `innerHTML`: see `parseImport()`.
- The game sends nothing. A network request, a new storage key or a file from another server needs a change of the privacy text (`about` in every language, with its date `asOf`).
- The published page lies in a subfolder: never load a file by an absolute path.

## Readable code

`npm run format` formats the code. `npm run lint` checks that, and finds mistakes, imports against the layers and functions with too many branches. It doesn't see these:

- Solve it simply: no layer, option or parameter for a need that doesn't exist yet. Remove what a change leaves unused, also exports.
- One function, one task. If a change makes a long function longer, move a part with a name of its own out of it. Never switch off `complexity`.
- Look for an existing helper first. A rule, a number or a look exists in one place, and the flat and the 3D view share it (`looks.ts`).
- Tuning values are named constants with their unit or meaning in a comment, not numbers in the middle of a formula.
- Names say what something means in the game: `hedgehog`, not `r`. Single letters only for coordinates and within a line or two. Much of the older code is denser than this: don't imitate it.
- A long condition gets a name or a function of its own, and no `? :` stands inside another.
- Comments say why, or what surprises, not what the line does. Correct them together with the code.
- `!` and `as` only where the reason is visible close by. A lint rule is switched off for one line only, with the reason.
- A fixed bug or a new rule of the game gets a test that fails without the change.

## Git

When you start working on a new feature, create a feature branch based on main and commit each step of the plan. Push and PR only when requested.

## This file

- Keep this file short. A rule belongs here only if breaking it would go unnoticed; a rule about one place in the code is a comment there.
