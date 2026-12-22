# Roadmap

What we are working on, what comes next, and ideas worth remembering. Keep it short: the
detailed design of a feature goes into [concept.md](concept.md) or
[algorithms.md](algorithms.md) once it is built.

## Now

**Demo mode.** A development-only URL mode, guarded by `import.meta.env.DEV` so the production
build drops it. Replaces the temporary debug code in `main.ts` used for every graphics check so
far. It shows a still picture, the same on every load (`&seed=n` for another one), and never
touches the saved game.

1. Move `stockGarden()`, `withSeed()` and the simulation step into `src/`.
2. `?demo`: the stocked garden, with every item, by day.
3. `?demo&night=0.4`: the night stepped to that point and paused.
4. Documentation.

## Next

Nothing decided yet.

## Ideas

Undecided. No order, no promise.

### Simulation

- **Visitors react to insects.** An eaten-out garden attracts fewer hedgehogs, which gives the
  insects a break. A second feedback loop on top of the insect populations; watch for swings.
- **Hedgehog bodies and minds.** Hunger, thirst and energy instead of weight alone;
  memory of good spots across nights; a home range. New fields in `HedgehogRecord`, read by
  the AI in `night.ts`.
- **Weather.** Rain brings worms and slugs, dry spells make water essential, cold nights
  cost more weight. A weather state per night in `GameState`, multipliers next to the
  month calendar in `game.ts`.
- **Encounters and risks.** Males competing at feeders, courtship, injuries, illness,
  hazards such as slug pellets. Interactions between actors in `night.ts`; the most work
  for the AI.
- **Better sim statistics.** `npm run sim` reports averages only. Add how often a season
  goes badly, the spread between seeds, and later sweeps of one parameter over a range.

### Modes and fun

- **Game director.** Softens runs of bad luck (a milder night, an extra visitor) without
  hiding rules of the model.
- **Cozy mode.** For children: a gentler parameter set and director, less detail in the
  UI. Later, gather the tuning values into one `Rules` object, store the mode in
  `GameState` (old saves load as simulation mode) and pass it to `Night` and `endNight()`.

### Graphics

- **Hedgehogs under cover.** At night, hide hedgehogs partly under shrubs and leaf piles,
  which shows that these give cover.
- **Swaying grass.** Needs grass outside the cached layer, or a few animated tufts on top.
- **Own icons instead of emojis.** Emojis look different on every system and don't match the
  garden. Show the item drawings on the tool buttons, and small drawn signs above the
  hedgehogs: a beetle (eating an insect), a bowl, a water drop, a house. No faces.

### Tooling and cloud agents

- **Screenshot script.** `npm run shot` finds an installed Chrome (`$CHROME_PATH`,
  `google-chrome` or `chromium`) and saves the standard views (day, dusk, night) at 2× to a
  folder, on this PC and in the cloud. `CLAUDE.md` then says: run it and look at the images.
  No automatic image comparison: hand-drawn graphics change on purpose too often.
- **Cloud sessions.** Claude Code cloud sessions run while the PC is off
  and are steered from the Claude mobile app. They clone from GitHub, so push first, and
  connect GitHub once (claude.ai/code or `/web-setup`). The cloud VM has Node 22 and Chrome
  for Testing at `/usr/bin/google-chrome`; ImageMagick needs `apt install imagemagick` in
  the environment's setup script. Good first tasks are small and clearly defined: CI, a
  step of an agreed design, a graphics step once demo mode and the screenshot script exist.
  They count toward the same usage limits as local sessions.

### Game and project

- **Starter shrubs refund coins.** Removing the 9 shrubs that `createGarden()` places pays
  half their price (36 coins in total). Decide whether that is fine or whether starter
  items should refund nothing (code review, finding 1).
- **CI.** A GitHub Actions workflow that runs `npm run typecheck` and `npm test` on every
  push.
- **Licence.** None yet, so all rights are reserved. Decide before accepting the first
  outside contribution (MIT is the simple open choice).

## Done

- 2026-12-21: First version: day building, night simulation, season, save.
- 2026-12-21: All texts in a dictionary, language-free log messages, German translation
  and language switch.
- 2026-12-21: Documentation in `docs/`.
- 2026-12-21: Vitest suite and seeded season report, `npm run sim`.
- 2026-12-21: Code review fixes: New game during a night resets the night state;
  `clearSave()` tolerates blocked storage.
- 2026-12-21: Roadmap and the game's goals in `concept.md`.
- 2026-12-21: Nicer graphics: seamless noise lawn, soft shadows from one light, objects
  spilling over their tile, soft pond and bed edges, golden dusk, fireflies and butterflies.
- 2026-12-21: Living ecosystem: insect populations per habitat item that are eaten down and
  grow back, shown in the tooltip and in `npm run sim`.
- 2026-12-22: Hedgehog sprite: a European hedgehog with banded spines, drawn in code once per
  walking pose and cached (`hedgehog-art.ts`).
- 2026-12-22: Garden art in the hedgehog's style: plants from single leaves, wood with grain,
  ponds with stones, depth and round inner corners, recognisable insects and butterflies.
  Item drawings moved to `items-art.ts`; the renderer keeps a picture of each tile.
