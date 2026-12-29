# Hedgehog Garden

A cozy browser game in TypeScript and Vite: build a garden by day, watch simulated hedgehogs by night. As few runtime dependencies as possible: only Three.js, only for the 3D view, and loaded only with it. No asset files: graphics and sounds are computed in code. The modules and the data flow are in [docs/architecture.md](docs/architecture.md), the simulation in [docs/algorithms.md](docs/algorithms.md).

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

## Working with the user

- For a new feature, first agree on the design, the steps and where it fits in the architecture. Once the plan is approved, build all steps without checking in between; the user reviews the finished feature. Stop only for a decision that the plan leaves open, or if the user asks to see each step. At the end, explain what was built and how it fits together: the user wants to understand and shape the code.
- Keep [docs/roadmap.md](docs/roadmap.md) current: when a feature is agreed, put it under *Now* with its steps; when it is finished, move it to the end of [docs/changelog.md](docs/changelog.md) with the date, in the same commit as the work. At the start of a session, read only *Now* and *Next*.
- Commit, push or open a pull request only when the user tells you to, each one separately: being asked to commit is not permission to push, and being asked to build a feature or create a branch is not permission to commit. When the user asks for commits on a feature branch, make one per step. Otherwise leave finished work uncommitted, say what changed and wait.
- Keep this file short. A rule belongs here only if breaking it would go unnoticed; a rule about one place in the code is a comment there.
