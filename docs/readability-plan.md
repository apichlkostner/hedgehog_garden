# Plan: readable code

The code was written too densely and is hard to understand. This is the plan for changing that, one step at a time. The rules for the
result are in [CLAUDE.md](../CLAUDE.md), the tools in [design decision 26](design-decisions.md#26-static-analysis-with-oxlint-formatting-with-oxfmt).

Each step stands on its own: do one, check it, commit it, tick it off here. Stopping after any of them leaves the game in order.
Delete this file when everything is done.

## Rules for every step

- The game behaves exactly as before. Whoever finds a mistake on the way notes it below and fixes it in a commit of its own.
- Move first, rename and simplify afterwards, in separate commits. Otherwise nobody can see what has changed.
- The order of the calls of `Math.random()` stays the same. Otherwise a comparison with the version before says nothing.
- After each step: `npm run format`, `lint`, `typecheck`, `test`. After a step in `sim/` or `model/` also the comparison of step 1.
- Add each finished file to the list with the stricter rules in `.oxlintrc.json`, also a new one.
- If files or functions move, update [architecture.md](architecture.md), [algorithms.md](algorithms.md) and the skill `balance`.

## Done

- [x] Lint, formatter, and rules for readable code
- [x] `game.ts`: speaking names, `endNight()` in smaller functions
- [x] Gaps in the lint rules found by a review

## 1. A comparison with the version before

- [x] `scripts/compare.ts` plays seeded years in several gardens and writes a hash of the game and the morning report for each night,
      and of the night's actors, insects and random calls every five seconds in between. `npm run sim` is not enough: it prints averages.

Run it on the old and the new version with the same seed, and compare the two files. The first line that differs shows where it went wrong:

```bash
npm run compare -- /tmp/before.txt     # before the change, or in a git worktree of the old version, after npm ci
npm run compare -- /tmp/after.txt      # after it
diff /tmp/before.txt /tmp/after.txt | head
```

It takes about half a minute. A second seed (`-- file 2`) can run at the same time, and reaches a family that goes home thirsty, which seed 1 doesn't. Both versions need the same script: if it has changed, copy
it to the old one. It doesn't cover guests, the winter to watch, old saves
and what the player clicks: these have only their tests.

## 2. Split `game.ts` by topic

Only move. Each file takes its constants along.

- [x] `calendar.ts`: months, temperature, weather, `preyActivity()`, `gameDate()`
- [x] `old-saves.ts`: `parseGame()` and its helpers
- [x] `insect-population.ts`: `regrowInsects()`, `refillInsects()`
- [x] `season-end.ts`: `endSeason()`, `startNewYear()`
- [x] What stays in `game.ts`: `newGame()`, `endNight()` and its steps

`night.ts` no longer needs `game.ts`, which imports types from it. For the same reason `PreyKind` and `PreyActivity` are in `model/types.ts` now.

## 3. Make the rest of `game.ts` clear

- [x] `endSeason()`: `rescued` means "too light, leaves the game" here, but "fetched by the drone" in `endNight()`. Rename it. Say in one
      place who is ready, who winters at the centre and who leaves, instead of with `isReady` and `inCare`, which overlap.
- [x] `endNight()`: comments where the order matters. The night's coins come before `payRescues()`, since they may pay for the drone, and
      `admitToCentre()` before `spendNightElsewhere()`. Say in `NightReport` that `coins` leaves out the drone and the bonus.
- [x] The steps of `endNight()` return what happened, and only `endNight()` writes the lines of the report. Now some do one, some the other.
- [x] One `clamp()` and one `between()` in `model/` instead of several copies in `sim/`. Name the coins at the start in `newGame()`.

## 4. Stricter rules for finished files

- [x] In `.oxlintrc.json`, a list of the files that are done, with `complexity` at 12 and `no-nested-ternary`. The limit of 25 for all others
      lets most of the dense code pass.
- [x] CLAUDE.md says that the old `complexity` comments need no reason next to them.

## 5. `night.ts`

By far the largest file of the simulation, with the whole behaviour of the hedgehogs. Several commits:

- [x] Move `Actor`, `Insect` and their types with the small questions about them (`isOut()`, `isSpared()`) to `actor.ts`. The comment about the
      feeder that a loser avoids stands above `seat`, but belongs to `shunned`.
- [x] Move parts with a state of their own to classes, as `Mower` and `Quarrel` are already: the insects of the night, the search drone.
- [x] Move the setup of a night (`setupActors()`, `takeTurns()`, `linkFamilies()`) out of the class.
- [x] Look whether the family can be separated: `family.ts` has what only needs the hedgehogs and the garden, such as `leash()` and `makeRoom()`.
      `followMother()` and `keepUp()` stay in `night.ts`, since they choose what a hedgehog does.
- [x] `decide()`: a function for each wish, such as water, food and wandering, which says whether it found something to do.
- [x] `arrive()`: a function for each state. `follow()`: walking apart from what happens on the new tile.
- [x] Speaking names, and names for the bare numbers in the conditions.

`decide()`, `goHome()` and `arrive()` stay together: they are how a hedgehog behaves.

## 6. The rest of the simulation and the model

- [x] `guests.ts`, `winter.ts`. What is typical of a guest is in `guest.ts` now, and where it goes in `guest-places.ts`
- [x] `illness.ts`, `quarrel.ts`, `mower.ts`, `saves.ts`
- [x] `model/`. `TileRef.t` is called `tile` now, everywhere

## 7. The page and the drawing

Check these with the skill `check-visuals`, by comparing screenshots from before and after.

- [x] `main.ts`: over 1,000 lines. Input, side panel and main loop into files of their own; `updateHover()` and `frame()` into smaller functions.
      The parts of the page are classes in `ui/` now, which share the `Session`
- [x] `render.ts`, `view3d.ts`, `life3d.ts`, `guests3d.ts`: the functions with a `complexity` comment
- [ ] The other files in `art/` and `art3d/` only when they are changed anyway. Coordinates are easier to read there than words

## Apart from this

- A Content-Security-Policy in `index.html` would let the browser itself block requests to other servers. Lint only sees the usual ways.
  Try it with the dev server and the published build.

## Found on the way

Nothing yet.
