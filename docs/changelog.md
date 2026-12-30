# Changelog

What was built, newest at the end. What is planned is in [roadmap.md](roadmap.md).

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
- 2026-12-26: Solitary hedgehogs: as many visit as before, but each only for a part of the night, residents too, and they find some food
  in other gardens. About 4 are out at a time instead of 11. Grown ones mostly avoid each other, but quarrel at the feeders and now and then elsewhere: they shove with their spines up, and the
  loser often rolls up into a ball, is pushed away and stays unhurt; after several quarrels the morning report recommends feeders far apart and plenty of natural food. Insects breed more slowly, since
  less is hunted. `npm run sim` shows how crowded it is.
- 2026-12-27: Drawn icons on the tool buttons instead of emojis: items look as in the garden, and a magnifying glass, a trowel and a
  hammer stand for looking, removing and making safe.
- 2026-12-27: Hedgehogs marked in the garden are framed in the list, and a click in the list marks them in the garden. Hoglets stand
  below their mother in the list, under a heading that marks the whole family.
- 2026-12-27: At night the list shows the hedgehogs that are out in the garden first, families together. Cards glide to their new place, but
  not while the mouse is on the list or a card is pressed.
- 2026-12-27: Less work for the processor: the night is drawn once and then copied, and the game draws about 30 frames per
  second, or about 15 while another window is used. The pictures look the same.
- 2026-12-27: The dangers of a new garden are to be discovered: the game only counts them. The first night with an accident at each danger
  costs no coins, pale ground and a hint in the morning give the slug pellets away, and a ring of light shows when something is made safe.
  Now and then a hedgehog walks past a pit that is safe now, and the log says so. A safe house brings 15 coins and a plaque.
- 2026-12-27: Own icons instead of emojis everywhere, drawn in code: signs above the hedgehogs (a beetle, a bowl, a drop, a house, a red
  triangle for those that need the drone, a yellow exclamation mark for quarrels and fright), and small pictures in the header, headings, buttons,
  tooltips and lists where they help. Each message in the log and the report starts with one; related messages share a picture.
- 2026-12-28: The source files are in folders that follow the layers (`model`, `sim`, `art`, `sound`, `ui`, `lang`, `dev`), and the
  type check makes sure that the simulation doesn't use the browser. The game itself is unchanged.
- 2026-12-28: Illness and the rescue centre: hedgehogs carry worms from slugs and earthworms, and catch germs at dirty feeders. Most cope with it. Some cough or
  leave green droppings, and a few get so ill that they lie in the garden by day. A click calls the rescue centre for free; if nobody does, the drone comes the
  next night for coins, and the cure takes longer. Feeders get dirty and are cleaned with a click. Compost also has beetles and woodlice. `npm run sim` counts
  the ill and has a stocked garden that nobody looks after. `?demo&ill` shows it.
- 2026-12-28: The beetle, bowl, drop and house above the hedgehogs look like the things in the garden and the icons in the log.
- 2026-12-28: The fence hole is a sawn square gap with a wooden frame, as people make it for hedgehogs. The flower beds have real wildflowers,
  other ones in each month: crocuses and cowslips in spring, poppies and cornflowers in June, asters in autumn. Dry stems with seeds stay over the winter.
- 2026-12-28: Hedgehogs have an age and a build, and with them a winter goal of their own: 500 g if born this year, about 750 g in the second autumn, about 950 g
  later, 15 % more or less for large and small ones. Large and thin hedgehogs are hungrier, hoglets take after their mother, and grown males lose weight in June and July. Thirst lasts
  over dry nights, costs weight and weakens the defence against illness. The list shows bars for food and water with a word each, full is good, and the weight next to the goal.
- 2026-12-29: The debug view has a table with the inner values of all hedgehogs, also by day, in a window of its own (key T).
- 2026-12-29: Feeders get dirty faster, so that neglect shows sooner: if nobody cleans, a small garden has its first ill-looking hedgehog around night 10
  instead of 14. Nothing changes where feeders are kept clean.
- 2026-12-29: Plants grow together, so that a full garden no longer shows the grid of its tiles: shrubs become a hedge, flower beds a meadow, and
  undergrowth fills the gaps between them and beside logs, leaves, compost and houses. `?demo&full` shows a dense garden.
- 2026-12-29: Prototype in three dimensions, development only: `?3d` shows fence, shrubs, hedgehog houses and the hedgehogs as models under sun and moon,
  with a camera that turns and zooms. Both views share the interface `GardenView`, and the
  tooltips moved from `render.ts` to `ui/tooltips.ts`. Three.js is a dev dependency and not in the published game.
- 2026-12-29: The view in three dimensions (`?3d`, still development only) shows everything that the flat one does: models for all tiles with real pits,
  insects, guests, mowers and drones, rain, snow and the winter with its rockets. Two fingers move the camera, and zoomed in it follows the marked
  hedgehog. Building makes only the models of changed tiles anew.
- 2026-12-30: The garden of the 3D view (`?3d`) lies in a village: neighbours with gardens and fences like ours on both sides, a street behind the house with
  more houses and a small park, fruit trees that blossom and stand bare in winter, a farm track with a meadow in front, and fields that end in haze. The
  player's house is a whole one with a ridge and a back. The camera tilts down further to show it all.
- 2026-12-30: Light and water of the 3D view (`?3d`): a warm sun with soft shadows and shade where things touch the ground, a cooler night with lit windows
  that go out one after the other, park lamps and a lamp at the house, which burns only in the early evening. Glass, steel, ice and wet stones shine. The
  ponds have waves, mirror the garden and the sky, glitter, and show rings in the rain. Light spreads around what is bright. Slow devices get a
  simpler picture by themselves.
- 2026-12-30: The 3D view is part of the published game: a button in the header changes between it and the flat view at any time, also during a night. Flat
  is the default, and the choice is remembered in the browser. Three.js is loaded on the first change only, and its licence is linked in *Contact & privacy*.
  Without WebGL the flat view stays, with a message.
- 2026-12-30: Surfaces of the 3D view have relief, slight changes of colour and a shine of their own: the grain of wood, bark and the rings of logs, plaster,
  concrete, stone, roof tiles, earth, gravel and a fine lawn, all computed in code. Leaves shine a little, as if waxed. Snow fills the relief. The simple
  quality looks as before.
- 2026-12-30: Sun, rain and clouds in the 3D view: by day the sun stands high in June and low in November. In the rain, wood, stone, roofs and paths get darker, and
  at the high quality water shines in patches, most of all as puddles on the street. The water
  dishes have real water like the ponds, and rings show where drops fall into both. On days without rain the shadows of clouds drift over garden and village.
  For players whose system asks for less motion, they stand still.
- 2026-12-30: Shrubs, hedges and trees of the 3D view consist of bunches of small oval leaves, darker inside and softly shaded, instead of a few large, pointed ones.
- 2026-12-30: Wind in the 3D view: shrubs, hedges and trees lean slowly in gusts that run over garden and village, more in the rain and less at night and in
  winter. For players whose system asks for less motion, they stand still.
