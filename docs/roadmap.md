# Roadmap

What we are working on, what comes next, and ideas worth remembering. Keep it short: the
detailed design of a feature goes into [concept.md](concept.md) or
[algorithms.md](algorithms.md) once it is built.

## Now

Nothing in progress.

## Next

Making the game more realistic, based on [hedgehog-facts.md](hedgehog-facts.md). In the suggested
order; the design of each is still to be agreed.

1. **Illness and the rescue centre.** Parasites depend on food and hygiene: slugs, snails and
   earthworms carry worms, insects are safer, and crowded or dirty feeding places spread
   disease. More insect habitat then means healthier hedgehogs. The largest step.
   A sick mother who goes to the rescue centre: search for her hoglets as after an accident
   (`searchYoung()` in `night.ts`).
   Idea: a trained search dog finds sick hedgehogs that hide in the garden.

## Ideas

Undecided. No order, no promise.

### Simulation

- **Lower the risk at ponds.** `FALL_CHANCE` starts at 25 %, so that the danger is easy to see: about
  30 falls per season in a stocked garden without a ramp. 4 % gave about 5.
  It should also shrink a side effect: without a ramp, more hedgehogs are ready for winter (+2.5 in the
  first year at 25 %, +0.7 at 4 %), probably because the others find more food.
- **Visitors react to insects.** An eaten-out garden attracts fewer hedgehogs, which gives the
  insects a break. A second feedback loop on top of the insect populations; watch for swings.
- **Hedgehog bodies and minds.** Hunger, thirst and energy instead of weight alone;
  memory of good spots across nights; a home range. New fields in `HedgehogRecord`, read by
  the AI in `night.ts`.
- **Raking leaves.** Autumn leaves on the lawn are only drawn so far (`fallen` in `season-art.ts`). The player could rake
  them into leaf piles, free nests and habitat for a little work.
- **A winter to play.** The winter only plays by itself so far (`winter.ts`). Ideas: make nests winterproof, feed a
  hedgehog that wakes up too early, let the light hedgehogs come back from the rescue centre in spring.
- **Autumn appetite.** Hedgehogs eat much more before winter. In the game residents are heaviest in
  September and lose a little until November.
- **Encounters.** Males competing at feeders, courtship. Interactions between actors in
  `night.ts`; the most work for the AI. (Dangers and illness are under *Next*.)
- **More passing animals.** A squirrel or a hedge sparrow by day, next to the cat and the blackbird in `guests.ts`.
- **Cats at the feeder.** Seen in real gardens: hedgehogs aren't afraid of cats, rather the other way round.
  Shy and bold cats exist already (`Guest.shy`). Next: a cat eats portions, a shy one only
  when no hedgehog is near, and a hedgehog may bite a bold one.
  That belongs in `night.ts` and changes the balance. What the player can do, as in reality: a feeding house with an
  entrance too small for cats, or simply more food.
- **Better sim statistics.** `npm run sim` reports averages only. Add how often a season
  goes badly, the spread between seeds, and later sweeps of one parameter over a range.

- **Thirst that counts more.** Hedgehogs leave a garden without water early on dry nights, but that costs coins, hardly
  weight. Idea: fewer of them come the next night.

- **Bog bed.** A new item beside the pond that stays moist in a dry spell and still sends up worms and slugs, so that it matters what
  the player builds and where. The lawn around it could stay green. Making the tiles next to every pond moist instead was considered: the lawn there would
  give under 2 % more food in dry nights, and a pond with a liner hardly wets the ground.

### Modes and fun

- **Game director.** Softens runs of bad luck (a milder night, an extra visitor) without
  hiding rules of the model.
- **Cozy mode.** For children: a gentler parameter set and director, less detail in the
  UI. Later, gather the tuning values into one `Rules` object, store the mode in
  `GameState` (old saves load as simulation mode) and pass it to `Night` and `endNight()`.

### Phones and tablets

- **Camera.** Zoom and pan the garden with two fingers, done by the game instead of the browser, which
  doesn't zoom in full screen. Only the garden grows, the tools stay in place, and the game becomes
  playable with the phone held upright (tiles are only about 11 px there). At night the view could follow
  the chosen hedgehog. Needs a camera in `render.ts` (`toTile()`, and redrawing the cached layer per zoom
  level) and two-finger gestures in `main.ts`.

### Graphics

- **Hedgehogs under cover.** At night, hide hedgehogs partly under shrubs and leaf piles,
  which shows that these give cover.
- **Swaying grass.** Needs grass outside the cached layer, or a few animated tufts on top.
- **Own icons instead of emojis.** Emojis look different on every system and don't match the
  garden. Show the item drawings on the tool buttons, and small drawn signs above the
  hedgehogs: a beetle (eating an insect), a bowl, a water drop, a house. No faces.

### Sound

- **Hedgehog sounds.** Snuffling and smacking, louder for the hedgehog you follow. Computed ones sounded strange, even modelled on
  a recording, so this needs short clips with a licence that allows it, and a change of the rule that there are no files.
  Measured from a real one: eating is a bite every 0.21 s, wet noise at 4–6.5 kHz with crackles of 5–20 ms;
  snuffling is dull taps of 5–15 ms at 700–1100 Hz, about 60 ms apart in small groups, with faint rustling.

- **Wind by day.** The day is silent now. Computed wind was annoying in every version: a low rumble sounds like a storm, regular gusts
  like a machine, bright rustling like foil, and a wave out of complete silence unnatural. Best was faint, steady air
  with a slow wave every 16 to 28 s, but still not good enough. Try a recording, or birds in the distance instead.

### Tooling and cloud agents

- **Screenshot script.** `npm run shot` finds an installed Chrome (`$CHROME_PATH`,
  `google-chrome` or `chromium`) and saves the standard views (day, dusk, night) at 2× to a
  folder, on this PC and in the cloud. The skill `check-visuals` then uses it.
  No automatic image comparison: hand-drawn graphics change on purpose too often.
- **Cloud sessions.** Claude Code cloud sessions run while the PC is off
  and are steered from the Claude mobile app. They clone from GitHub, so push first, and
  connect GitHub once (claude.ai/code or `/web-setup`). The cloud VM has Node 22 and Chrome
  for Testing at `/usr/bin/google-chrome`; ImageMagick needs `apt install imagemagick` in
  the environment's setup script. Good first tasks are small and clearly defined: a
  step of an agreed design, a graphics step once demo mode and the screenshot script exist.
  They count toward the same usage limits as local sessions.

### Game and project

- **Starter shrubs refund coins.** Removing the 9 shrubs that `createGarden()` places pays
  half their price (36 coins in total). Decide whether that is fine or whether starter
  items should refund nothing (code review, finding 1).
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
- 2026-12-22: Realistic weights, birth months and night temperature. A night costs weight according to body
  weight and temperature, so weight levels off by itself. Winter goals of 500 g for this year's young and
  800 g for adults, a quarter lost over the winter, and most litters in August and September.
- 2026-12-23: Simulation data for plots: `npm run sim:csv` writes one row per night and one per
  hedgehog and night as CSV files.
- 2026-12-23: Playing on a phone: a header in two rows, building by dragging a finger, tooltips
  above the finger, and tools as small tiles. Sideways, garden and tools share one screen.
- 2026-12-23: Playable on GitHub Pages. GitHub Actions runs tests and build on every pull request, and
  publishes `main` if they pass.
- 2026-12-23: Several gardens: a window to start, switch, rename, duplicate and delete them, instead of one
  saved game. Export to a file and import, for backups, other devices and testing.
- 2026-12-23: *Contact & privacy* window: who made the game, that AI helped, and which data is processed.
- 2026-12-23: Family walks. Hoglets leave the house with their mother, move with her like a small swarm, eat
  what they find on the way and go home with her, up to 350 g. They only drink where they can't fall in.
  Below 300 g they get milk.
- 2026-12-23: Debug view on the dev server (keys D, P and N): goals, states and leashes over the running night.
  `npm run sim` reports how closely families keep together.
- 2026-12-24: Passing animals, starting with a cat: now and then, by day and by night, one jumps over the fence, looks
  around, sits and leaves. Four coats. It has no effect on hedgehogs or food. `?demo&guests` shows them.
- 2026-12-24: Blackbirds: by day they fly in, hop, listen and peck, and flee from the cat. Black males, brown females.
- 2026-12-24: Cats respect hedgehogs: more than half of them are shy, stop when one comes near, watch it and go another way.
- 2026-12-24: Blackbirds are busiest after sunset and before sunrise, up to three at a time.
- 2026-12-24: Singing blackbird: from April to July a male sits on a house or the fence at dusk and dawn and sings, with small
  notes above it.
- 2026-12-24: Garden sounds, off until switched on: crickets on warm nights, the blackbird.
  All computed in code; `/sounds.html` on the dev server is a test page.
- 2026-12-24: More garden dangers: every new garden has a light well, cellar stairs, a robotic mower and slug pellets
  in front of a house wall. One *Make safe* tool fixes them all, and replaces the ramp. Slug pellets only kill the
  prey around them, since the evidence for poisoning is weak. `?demo&dangers` shows them. With a timer the mower runs
  only by day. Blackbirds fly away from it.
- 2026-12-24: A joke: by day a cat may jump onto the mower and ride along for a while. Otherwise cats step aside.
- 2026-12-25: Seasons you can see: lawn, shrubs, flowers and pond change from month to month, with blossom in spring, coloured
  shrubs and fallen leaves in autumn and hoarfrost in November. The report at the end of a season shows the garden in the snow, with the
  hedgehogs asleep in their nests. No effect on the simulation. `?demo&month=10` shows a month, 12 the winter.
- 2026-12-25: A winter to watch: after November it runs through the garden in about a minute, with snow, two weak
  strangers fetched by the drone, New Year's Eve with rockets and frightened hedgehogs, and the thaw. A sentence for each
  event, more in the tooltips. It can be skipped and changes nothing. It replaces the picture in the report.
  `?demo&winter=0.55` shows it.
- 2026-12-25: Weather: rain brings worms and slugs, dry spells of 2 to 4 nights hide them and make hedgehogs without water leave early, which brings fewer coins, and
  fewer insects are out on cold nights. Shown the day before. Rain and a straw-coloured lawn to see, soft rain to hear, fitted to a recording.
  `npm run sim` has a stocked garden without water. `?demo&weather=rain` or `dry` shows it.
- 2026-12-26: Short instructions for AI agents: `CLAUDE.md` holds only what is easy to miss, two skills cover checking graphics
  and balance, and rules about one place are comments in the code. The list of source files is only in `architecture.md`.
