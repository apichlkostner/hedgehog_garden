# Roadmap

What we are working on, what comes next, and ideas worth remembering. Keep it short: the
detailed design of a feature goes into [concept.md](concept.md) or
[algorithms.md](algorithms.md) once it is built.

## Now

**Living ecosystem.** Insect populations persist per habitat tile and grow back from night
to night, with growth that slows near the habitat's capacity: the first feedback loop of
the model (see [concept.md → Goals](concept.md#goals)).

1. Design: what a population is, how it grows and is eaten, where it is stored (`Tile`,
   save format), and how `npm run sim` shows its effect. Agree before coding.
2. Steps: to be filled in once the design is agreed.

## Next

Nothing decided yet.

## Ideas

Undecided. No order, no promise.

### Simulation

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
- **Inner pond corners.** Where an L-shaped pond turns inwards the corner stays square;
  rounding it needs drawing the pond as one outline instead of tiles.
- **An art style.** A chosen look (for example watercolour or pixel art) with sprites drawn
  in code at startup. Collect reference pictures first.

### Game and project

- **Starter shrubs refund coins.** Removing the 9 shrubs that `createGarden()` places pays
  half their price (36 coins in total). Decide whether that is fine or whether starter
  items should refund nothing (code review, finding 1).
- **CI.** A GitHub Actions workflow that runs `npm run typecheck` and `npm test` on every
  push.
- **Licence.** None yet, so all rights are reserved. Decide before accepting the first
  outside contribution (MIT is the simple open choice).

## Done

- 2026-12-21: First version: day building, night simulation, season, save (`d7c4c06`).
- 2026-12-21: All texts in a dictionary, language-free log messages, German translation
  and language switch (`9a7323d` to `76e9016`).
- 2026-12-21: Documentation in `docs/` (`87a9887`).
- 2026-12-21: Vitest suite and seeded season report, `npm run sim` (`752ffc9`).
- 2026-12-21: Code review fixes: New game during a night resets the night state;
  `clearSave()` tolerates blocked storage (`ef78d36`).
- 2026-12-21: Roadmap and the game's goals in `concept.md` (`14d6511`).
- 2026-12-21: Nicer graphics: seamless noise lawn, soft shadows from one light, objects
  spilling over their tile, soft pond and bed edges, golden dusk, fireflies and butterflies
  (`d14f20e` and following).
