# Roadmap

What we are working on, what comes next, and ideas worth remembering. Keep it short: the
detailed design of a feature goes into [concept.md](concept.md) or
[algorithms.md](algorithms.md) once it is built.

## Now

**Realistic weights, birth months and night temperature.** Based on
[hedgehog-facts.md](hedgehog-facts.md). Weight levels off by itself: food eaten minus a loss that
depends on body weight and the night's temperature. Goals for winter: 500 g for this year's young,
800 g for adults; most litters in August and September.

1. Night temperature and weight model.
2. This year's young, winter goals, winter loss and birth months; tune the balance.
3. Display: temperature next to the date, weight bar, report, size of the sprites, family demo.
4. Documentation.

## Next

Making the game more realistic, based on [hedgehog-facts.md](hedgehog-facts.md). In the suggested
order; the design of each is still to be agreed.

1. **More garden dangers.** Light wells, cellar stairs, robotic mowers and slug pellets, each
   with its simple fix, built on the same rule as the pond.
   A mother who has to go to the rescue centre for any reason: search for her hoglets as after a
   fall (`searchYoung()` in `night.ts`). The same holds for illness.
2. **Illness and the rescue centre.** Parasites depend on food and hygiene: slugs, snails and
   earthworms carry worms, insects are safer, and crowded or dirty feeding places spread
   disease. More insect habitat then means healthier hedgehogs. The largest step.
   Idea: a trained search dog finds sick hedgehogs that hide in the garden.

## Ideas

Undecided. No order, no promise.

### Simulation

- **Lower the risk at ponds.** `FALL_CHANCE` starts at 25 %, so that the danger is easy to see: about
  30 falls per season in a stocked garden without a ramp. 4 % gave about 5.
- **Visitors react to insects.** An eaten-out garden attracts fewer hedgehogs, which gives the
  insects a break. A second feedback loop on top of the insect populations; watch for swings.
- **Hedgehog bodies and minds.** Hunger, thirst and energy instead of weight alone;
  memory of good spots across nights; a home range. New fields in `HedgehogRecord`, read by
  the AI in `night.ts`.
- **Weather.** Rain brings worms and slugs, dry spells make water essential, cold nights
  cost more weight. A weather state per night in `GameState`, multipliers next to the
  month calendar in `game.ts`.
- **Encounters.** Males competing at feeders, courtship. Interactions between actors in
  `night.ts`; the most work for the AI. (Dangers and illness are under *Next*.)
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
- 2026-12-22: Demo mode for graphics checks, development only: `?demo` shows a garden with every
  item, `&night=0.4` the night paused at that point, `&seed=n` another variation.
- 2026-12-22: Safe and unsafe ponds: a pond is a trap until it has a ramp. A hedgehog that falls in
  is lifted out by a drone, which costs coins, and spends a month at the rescue centre.
- 2026-12-22: When a mother is rescued, the drone flies again and searches the houses for her
  hoglets. They stay at the rescue centre with her and come back together. `?demo&family` shows it.
