# 🦔 Hedgehog Garden

A cozy browser game: by **day** you design a wildlife-friendly garden, by **night**
you watch hedgehogs visit, forage, drink and, if you're lucky, move in.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # static build in dist/
npm run typecheck
npm test           # Vitest unit and season tests
npm run sim        # balance report: bare vs stocked garden, safe and with dangers
npm run sim:csv    # the same seasons night by night, as CSV files for plotting
```

## How to play

- **Day:** pick a tool and click (or drag) on the garden. Fence holes go on the fence.
- **Night:** hedgehogs arrive through fence holes, follow the smell of insects,
  drink, use feeders and go home at dawn. Click a hedgehog to follow it; speed up with 2×/4×/8×.
- **Coins** come from visits, well-fed and watered hedgehogs, new residents and hoglets.
- A new garden comes with **dangers**: a light well and cellar stairs that hedgehogs fall into, and a robotic
  mower that runs over the lawn at night. **Make safe** puts a grille on the well, bricks on the steps and a
  timer on the mower. **Slug pellets** kill the insects around them: clear them away with **Remove**.
- **Ponds** are a trap until **Make safe** adds a ramp. After any accident the hedgehog is lifted out by a drone,
  which costs coins, and spends a month at the rescue centre. If it is a mother, the drone also
  searches the houses for her hoglets.
- **Cats** from the neighbourhood drop in now and then, by day and by night. They only look around.
  Many are wary of hedgehogs: they stop, watch and go another way. Hedgehogs don't mind cats.
  **Blackbirds** hop over the lawn by day, and most of all after sunset and before sunrise, until a cat comes too close.
  From April to July a male sings on a house or the fence at that time.
- **Sound** is off until you press the speaker in the header: crickets on warm nights, soft rain, and the
  blackbird's song, and dull bangs on New Year's Eve. At 4× and faster only the crickets and the rain play.
- **Season:** April–November, 3 nights per month. By the end of November adults need
  **800 g** to hibernate, young born this year **500 g**. Lighter ones go to a rescue centre.
  Then the winter passes in about a minute; you only watch, or skip it.
- **Weight:** what a hedgehog eats, minus what the night costs. Cold nights cost more; the temperature
  is shown next to the date.
- **Weather:** the day before shows what the night will bring. **Rain** brings worms and slugs to the surface. In a **dry spell**
  (2 to 4 nights, mostly July to September) worms stay in the ground and hedgehogs get very thirsty: without a water dish or
  pond they leave early and bring only one coin. On nights that are cold for the month, fewer insects are out.
- Visitors who know the garden may move into a free **leaf pile** or **hedgehog house**.
  Well-fed mothers (≥ 800 g) in a hedgehog house can have **hoglets** from June to September,
  mostly in the last two months. Small hoglets follow their mother through the garden at night.

On a phone, drag a finger to build and use two fingers to zoom (browsers don't zoom in full screen). With **Look** selected, and at night,
a finger scrolls the page and a tap shows what is there. The game is best played with the phone held sideways, in full screen (button next to **Gardens**; not on iPhones).
To try it, run `npm run dev -- --host` and open the network address it prints on a phone in the same Wi-Fi.

Progress is saved in the browser (`localStorage`), so every device has its own gardens. **Gardens** in the header lists them:
start as many as you like, switch between them, and duplicate one before you try something. Export a garden to a file to keep
it safe or to import it on another device. Opening a garden during a night loses that night.

The game is available in English and German
(switch in the header; until you choose one, it follows the browser language).

## AI and privacy

This game was developed with the help of AI.

The game sends no data and uses no cookies or tracking; gardens, language and the sound setting stay in the browser. The published
page is hosted by GitHub, which logs visitors' IP addresses. The full text is in the game, under **Contact & privacy** below the log.

## Documentation

Concept, architecture, algorithms and design decisions are in [`docs/`](docs/README.md).

## Demo mode

For checking graphics, the dev server (`npm run dev`) shows a prepared garden as a still picture
that is the same on every load. Your saved gardens are not touched.

| URL | Shows |
| --- | --- |
| `http://localhost:5173/?demo` | A garden with every item, by day |
| `http://localhost:5173/?demo&night=0.4` | The same garden at 40 % of the night, paused |
| `http://localhost:5173/?demo&seed=7` | Another variation (also works with `night`) |
| `http://localhost:5173/?demo&month=10` | The garden in another month, 4 to 11, or in winter with 12 (also works with `night` and `seed`) |
| `http://localhost:5173/?demo&weather=rain` | Rain, or a dry spell with `dry` (also works with `night`, `month` and `seed`) |
| `http://localhost:5173/?demo&winter=0.55` | The winter between two seasons at 55 %, paused: New Year's Eve (also works with `seed`). `P` plays on |
| `http://localhost:5173/?demo&steep` | The pond without its ramp (also works with `night` and `seed`) |
| `http://localhost:5173/?demo&dangers` | The dangers of a new garden, none of them fixed (also works with `night` and `seed`) |
| `http://localhost:5173/?demo&guests` | The passing animals, one of each kind and coat (also works with `night`) |
| `http://localhost:5173/?demo&family` | A mother has just fallen into the pond. Choose a speed to see the drone search for her hoglets (also works with `night` and `seed`). With `&night=0.2` the family is out foraging |

## Debug view

On the dev server you can look into a running night, in your own garden and in the demo. Add `debug` to the
address (`http://localhost:5173/?debug` or `?demo&family&night=0.2&debug`), or use the keys:

| Key | Does |
| --- | --- |
| `D` | Shows or hides the debug view |
| `P` | Pauses the night and plays on |
| `N` | Pauses, then runs a single step (1/20 s) each time. Hold it for slow motion |
| `C` | Calls a cat, unless one is there already (also by day) |
| `B` | Calls a blackbird, unless enough are there already (not in the middle of the night) |
| `M` | Puts a cat on the mower (by day) |

- **Lines** lead to where a hedgehog is going, with a dot at the goal. The word next to it is its state.
- **Circles** around a mother show how far each of her hoglets may stray, in the hoglet's colour. A dashed circle
  appears while she walks: from there on the hoglet follows. A circle turns red when its hoglet is too far away.
- **The table** has a line per hoglet: its state, its distance to the mother / the distance from which it follows,
  and to the nearest sibling. The line is red while it overlaps with a sibling.

`npm run sim` prints the same distances as averages over whole seasons.

## Test page for the sounds

`http://localhost:5173/sounds.html` on the dev server plays every sound on its own and shows its spectrum. It isn't published.

## Code layout

| File | Purpose |
| --- | --- |
| `src/types.ts` | Shared types (tiles, hedgehog records, game state) |
| `src/garden.ts` | Grid, item definitions, placement and spatial queries |
| `src/pathfinding.ts` | A* on the tile grid |
| `src/hedgehog.ts` | Persistent hedgehog records and names |
| `src/night.ts` | Night simulation: insects and hedgehog AI (state machine) |
| `src/guests.ts` | Animals that pass through the garden, such as the cat and the blackbird |
| `src/winter.ts`, `src/fireworks-art.ts` | The winter between two seasons, only to watch, and its rockets |
| `src/game.ts` | Calendar, end-of-night results, litters, season end, reading old saves |
| `src/saves.ts` | The saved gardens in `localStorage`, export and import |
| `src/gardens-window.ts` | The window that lists the gardens |
| `src/about-window.ts` | The window about the game and its privacy |
| `src/contact.ts` | Name and email shown in that window |
| `src/render.ts` | Canvas drawing: order of the layers, lawn, shadows, night overlay, moving things |
| `src/items-art.ts` | How the tiles look: grass, fence and all items |
| `src/insects-art.ts` | How insects and butterflies look |
| `src/drone-art.ts` | How the rescue drone looks |
| `src/house-art.ts` | How the house wall, light well, cellar stairs and slug pellets look |
| `src/mower.ts`, `src/mower-art.ts` | How the robotic mower drives, and how it looks |
| `src/hedgehog-art.ts` | Sprites drawn in code once and cached (the hedgehog) |
| `src/cat-art.ts`, `src/blackbird-art.ts` | How the cats and blackbirds look |
| `src/guest-art.ts` | What these two share: kept pictures, darker at night, and looking around |
| `src/synth.ts` | Computes the sounds: crickets, rain, the blackbird's phrases, distant fireworks |
| `src/sound.ts` | Decides what is heard and plays it |
| `sounds.html`, `src/sounds-page.ts` | Test page for the sounds (dev server only) |
| `src/debug.ts` | The debug view of a night (dev server only) |
| `src/family.ts` | Measures how a family moves, for the debug view and `npm run sim` |
| `src/draw.ts` | Small drawing helpers shared by the files above |
| `src/messages.ts` | Language-free log messages (key + parameters) |
| `src/i18n.ts` | Language selection, `tr()` and message formatting |
| `src/lang/*.ts` | Dictionaries: all texts per language (`en.ts` is the reference) |
| `src/season-art.ts` | How the garden looks in each month and in winter |
| `src/demo.ts` | Demo mode for graphics checks, the stocked garden and seeded randomness |
| `src/main.ts` | UI wiring and main loop |
| `tests/*.test.ts` | Vitest tests; `helpers.ts` has test builders and random stubs |
| `scripts/family.ts` | Averages those figures over a season |
| `scripts/season.ts` | Runs seeded seasons in Node (used by tests, `npm run sim` and `npm run sim:csv`) |
| `scripts/sim.ts` | Balance report printed by `npm run sim` |
| `scripts/export.ts` | Writes the seasons as CSV files (`npm run sim:csv`) |

### Data for plots

`npm run sim:csv -- 20` plays 20 seeded seasons (default 10) in each garden (`bare`, `stocked`,
`steep`: stocked, but the pond has no ramp, and `dangers`: stocked, with the dangers of a new garden) and writes two files to `sim-output/`, replacing older ones:

- `nights.csv`, one row per night: `temperature` (°C), `weather`, `visits`, `coins` (earned, before paying the
  drone and without the bonus in November), `insect_fill` (at dusk, 0 to 1), `rescues`, `births`,
  `thirsty` (hedgehogs that found no water and left early).
- `hedgehogs.csv`, one row per night and known hedgehog: `weight` (g, after the night), `born_this_year`,
  `hoglet`, `away_nights` (above 0: at the rescue centre), `ate` (insects) and `delta` (g). The last two
  are empty if it did not visit. Yes/no columns are 1 or 0. An `id` is only unique within one garden and seed.

`night` counts from 1 to 24, three per month from April to November. Weights in night 24 are those before the winter.

Balance knobs live at the top of `night.ts` (insect rate, sniff radius, night length)
and at the top of `game.ts` (weight per bug and meal, night temperatures, litters, winter loss);
coin rewards are in `endNight()`. What a night costs is `nightlyLoss()` in `hedgehog.ts`.
The risk at a pond is `FALL_CHANCE` in `night.ts`, beside a light well or stairs `PIT_CHANCE`, and on meeting the
mower `MOWER_CHANCE`; the drone's price is `DRONE_COST` in `game.ts`.
