# Roadmap

What we are working on, what comes next, and ideas worth remembering. Keep it short: the
detailed design of a feature goes into [concept.md](concept.md) or
[algorithms.md](algorithms.md) once it is built, and the feature moves to [changelog.md](changelog.md).

## Now

**Discover the dangers.** A new garden lists its dangers at once, and fixing them is a chore of five clicks. Instead the player
finds them, by looking around or through a first accident that costs nothing, and sees what the work was good for:

1. **First flight for free.** The first night with an accident at a danger costs no coins, also for the young of a rescued
   mother. The morning report says so, and what the next flight costs. New field in `GameState`: the dangers that have had it.
2. **No more spoilers.** The log and the tool texts only hint that not everything here is safe. The day panel counts the
   dangers of the house that are dealt with, without naming the others. Computed, not saved.
3. **Slug pellets give themselves away.** Pale ground around them, and one line in the morning when the insects in a habitat
   nearby drop below half.
4. **Work that shows.** A short animation and a sound when a danger is made safe or cleared away. At night, at most one line
   when a hedgehog passes a pit that is safe now.
5. **A plaque.** With the last danger of the house gone, the player gets some coins once, and a plaque hangs on the house
   as long as no pond is without a ramp.

**Own icons instead of emojis.** Emojis look different on every system and don't match the garden. The tool buttons
are done (`tool-icons.ts`). The design of the other steps is still to be agreed:

1. Small drawn signs above the hedgehogs instead of `STATE_ICON` in `render.ts`: a beetle (eating an insect), a bowl,
   a water drop, a house. No faces.
2. Header, headings, buttons, tooltips and lists. In the messages of the log, probably no icons at all.

## Next

Making the game more realistic, based on [hedgehog-facts.md](hedgehog-facts.md). In the suggested
order; the design of each is still to be agreed.

1. **Illness and the rescue centre.** Parasites depend on food and hygiene: slugs, snails and
   earthworms carry worms, insects are safer, and crowded or dirty feeding places spread
   disease (since hedgehogs avoid each other, feeders are where they still meet). More insect habitat then means healthier hedgehogs. The largest step.
   A sick mother who goes to the rescue centre: search for her hoglets as after an accident
   (`searchYoung()` in `night.ts`).
   Idea: a trained search dog finds sick hedgehogs that hide in the garden.

## Ideas

Undecided. No order, no promise.

### Simulation

- **Lower the risk at ponds.** `FALL_CHANCE` is 25 %, so that the danger is easy to see: about 9 falls per season in a
  stocked garden without a ramp. It was about 30 before hedgehogs stayed for only a part of the night.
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
- **Courtship.** A male circles a female for a long time, and she huffs. The hedgehogs avoid each other and quarrel at the food
  already (`keepDistance()` in `night.ts`, `quarrel.ts`). Males could also quarrel more often than females, as in nature.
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

- **More to do at the start.** After "Discover the dangers": an overgrown or sterile garden to clear, where some of the mess is
  valuable habitat; dangers that arrive during the season, such as a new mower; dangers in different places in each garden;
  a choice of solutions, such as selling the mower and letting the grass grow.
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
- **Smooth steps.** The simulation runs in 20 steps per second and the drawing shows the last one, so at 1× everything moves
  20 times per second, a little unevenly at 30 frames. Drawing each animal between its last two places would be smoother than
  60 frames ever were. Only for the picture: the last place must not go into the simulation, and nothing may glide when it
  appears.
- **Even less drawing.** If the game still keeps a computer busy: two canvases on top of each other, so that only the places
  where something moves are drawn, and a limit for the resolution on very sharp screens.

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
