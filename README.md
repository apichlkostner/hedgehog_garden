# 🦔 Hedgehog Garden

A cozy browser game: by **day** you design a wildlife-friendly garden, by **night**
you watch hedgehogs visit, forage, drink and, if you're lucky, move in.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # static build in dist/
npm run typecheck
npm run lint       # static analysis with oxlint, and whether the code is formatted
npm run format     # formats the code with oxfmt
npm test           # Vitest unit and season tests
npm run sim        # balance report: seasons in a bare and a stocked garden, also with dangers, a steep pond or no water
npm run sim:csv    # such seasons night by night, as CSV files for plotting
npm run compare -- file.txt   # hashes of seeded years, to check that a refactoring changes nothing
```

## How to play

- **Start:** a short tour shows a new player around, and a list of **first steps** gets a tick for what is done. The **?** in the header
  explains the controls and the game, and shows the tour again.
- **Day:** pick a tool and click (or drag) on the garden. Fence holes go on the fence.
- **Night:** hedgehogs arrive through fence holes, follow the smell of insects,
  drink, use feeders and move on or go home. Click a hedgehog, in the garden or in the list, to follow it,
  or the heading of a family to follow them all; speed up with 2×/4×/8×, or pause with the button beside them or `P`.
- **Coins** come from visits, well-fed and watered hedgehogs, new residents and hoglets.
- A new garden comes with **dangers**: a light well and cellar stairs that hedgehogs fall into, and a robotic
  mower that runs over the lawn at night. **Make safe** puts a grille on the well, bricks on the steps and a
  timer on the mower. **Slug pellets** kill the insects around them, a **snap trap** for rats hurts hedgehogs, and small ones eat the **rat poison** in a
  bait box: clear them away with **Remove**.
- **Ponds** are a trap until **Make safe** adds a ramp. After any accident the hedgehog is lifted out by a drone,
  which costs coins from the second time at the same danger on, and spends a month at the rescue centre. If it is a mother, the drone also
  searches the houses for her hoglets.
- **Cats** from the neighbourhood drop in now and then, by day and by night. They only look around.
  Many are wary of hedgehogs: they stop, watch and go another way. Hedgehogs don't mind cats.
  **Blackbirds** hop over the lawn by day, and most of all after sunset and before sunrise, until a cat comes too close.
  From April to July a male sings on a house or the fence at that time.
  **House sparrows** come by day as a small flock, and a **squirrel** runs along the fence and buries nuts. A **bird feeder** brings both more often,
  and they eat there. It makes no difference to the hedgehogs.
- **Sound** is off until you press the speaker in the header: crickets on warm nights, soft rain, and the
  blackbird's song, and dull bangs on New Year's Eve. At 4× and faster only the crickets and the rain play.
- **Season:** April–November, 3 nights per month. By the end of November each hedgehog needs a weight
  that suits its age and build: **500 g** if born this year, about **750 g** in its second autumn, about **950 g** later. Lighter ones go to a rescue centre.
  Then the winter passes in about a minute; you only watch, or skip it.
- **Weight:** what a hedgehog eats, minus what the night costs. Cold nights cost more; the temperature
  is shown next to the date.
- **Weather:** the day before shows what the night will bring. **Rain** brings worms and slugs to the surface. In a **dry spell**
  (2 to 4 nights, mostly July to September) worms stay in the ground and hedgehogs get very thirsty: without a water dish or
  pond they leave early, bring only one coin, and go on losing weight and strength the longer it lasts. On nights that are cold for the month, fewer insects are out.
- Visitors who know the garden may move into a free **leaf pile** or **hedgehog house**.
  Well-fed mothers (close to their winter goal) in a hedgehog house can have **hoglets** from June to September,
  mostly in the last two months, once a male has won them over. Small hoglets follow their mother through the garden at night.
- **Courtship:** from May to August males look for females. He circles her while she huffs at him, the hedgehog carousel. A heart shows that it went well.
- **Album:** a page for every hedgehog the garden has ever known, also those that have left: portrait, character, birthday, weight over its whole life
  and family tree. Open it with the button beside the list, or by day with a click on a hedgehog in the list.

On a phone, drag a finger to build and use two fingers to zoom (browsers don't zoom in full screen). With **Look** selected, and at night,
a finger scrolls the page and a tap shows what is there. The game is best played with the phone held sideways, in full screen (button next to **Gardens**; not on iPhones).
To try it, run `npm run dev -- --host` and open the network address it prints on a phone in the same Wi-Fi.

The button **3D** in the header shows the garden in three dimensions, and **2D** flat again. In 3D the wheel zooms; dragging with the right mouse button
turns; with the middle one, or the right one and Ctrl, it moves, once zoomed in. On a touchpad, two fingers zoom; hold Shift and move the pointer to turn
and tilt, or use the arrow keys. On a touchscreen, two fingers do all of it. Zoomed in, the view follows the marked hedgehog.

Progress is saved in the browser (`localStorage`), so every device has its own gardens. **Gardens** in the header lists them:
start as many as you like, switch between them, and duplicate one before you try something. Export a garden to a file to keep
it safe or to import it on another device. Opening a garden during a night loses that night.

The game is available in English and German
(switch in the header; until you choose one, it follows the browser language).

## Documentation

Concept, architecture, algorithms and design decisions are in [`docs/`](docs/README.md). What each source file does is
said in the comment at its top.

## Demo mode

For checking graphics, the dev server (`npm run dev`) shows a prepared garden as a still picture
that is the same on every load. Your saved gardens are not touched.

`http://localhost:5173/?demo` is a garden with every item, by day in April. Add parameters to change it, for example
`?demo&night=0.4&weather=rain`:

| Parameter | Shows |
| --- | --- |
| `night=0.4` | The night, paused at 40 % |
| `seed=7` | Another variation |
| `month=10` | Another month, 4 to 11, or the garden in winter with 12 |
| `weather=rain` | Rain, or a dry spell with `dry` |
| `steep` | The pond without its ramp |
| `dangers` | The dangers of a new garden, none of them fixed |
| `full` | Plants on nearly every tile, to see how they grow together |
| `ill` | Dirty feeders, and a hedgehog lying ill in the garden. With `night=0.42` one coughs and one leaves droppings, with `night=0.08` the drone comes |
| `guests` | The passing animals, every kind in all its coats, some of them at a bird feeder; at night only those that come then |
| `family` | A mother has just fallen into the pond. Choose a speed to see the drone search for her hoglets. With `night=0.2` the family is out foraging |
| `courtship` | A male circling a female in June. Choose a speed to see how it ends |
| `album` | The album of a family of three generations |
| `3d` | The view in three dimensions, also without `demo` |
| `quality=high` | In 3D, also in the published game: the high quality also on a slow device, or the simple one with `low`. Otherwise the view goes over to the simple one when frames come too slowly |
| `winter=0.55` | The winter between two seasons, paused at 55 %: New Year's Eve. `P` plays on. `night` has no effect then |

Some accidents to look at. A change of the balance may shift them:

- `?demo&dangers&seed=1&night=0.3821`: the mower's victim and the drone
- `?demo&dangers&seed=1&night=0.2313`: a hedgehog in the light well
- `?demo&dangers&seed=17&night=0.6758`: one caught in the snap trap
- `?demo&dangers&seed=5&night=0.6450`: a small one at the bait box
- `?demo&steep&seed=116&night=0.8183`: a rescue at the pond

## Debug view

On the dev server you can look into the hedgehogs and a running night, in your own garden and in the demo. Add `debug` to the
address (`http://localhost:5173/?debug` or `?demo&family&night=0.2&debug`), or use the keys:

| Key | Does |
| --- | --- |
| `D` | Shows or hides the debug view; in 3D only the frame rate |
| `T` | Opens or closes a window with a table of all hedgehogs (also by day). The keys work there too. Leave a part of the game visible: browsers stop pages that are covered or in another tab |
| `P` | Stops and starts the animals by day, also in the demo. At night and in winter it is the pause that every player has |
| `N` | Pauses, then runs a single step (1/20 s) each time. Hold it for slow motion |
| `C` | Calls a cat, unless one is there already (also by day) |
| `B` | Calls a blackbird, unless enough are there already (not in the middle of the night) |
| `E` | Calls a squirrel, unless one is there already (by day) |
| `S` | Calls a flock of sparrows, unless one is there already (by day) |
| `M` | Puts a cat on the mower (by day) |

- **Lines** lead to where a hedgehog is going, with a dot at the goal. Next to it are its name and its state.
- **Circles** around a mother show how far each of her hoglets may stray, in the hoglet's colour. A dashed circle
  appears while she walks: from there on the hoglet follows. A circle turns red when its hoglet is too far away.
- **The table of all hedgehogs** (`T`), with those that are out first, shows the raw numbers, also by day: sex and `age` in winters, weight and winter goal, `frame` (build), hunger and
  thirst (0 is content, 1 is great need, the opposite of the bars in the list), the loads of worms and germs, rat poison (`pois`), and `fit`, how well it fights them off.
  At night also what it has eaten, the second at which it moves on (`leaves`) and its state. Red: ill, or thirsty enough to be harmed. Grey: not out.
- **At its end** is a line per hoglet of a family that is out: its state, its distance to the mother / the distance from which it follows,
  and to the nearest sibling. The line is red while it overlaps with a sibling.

`npm run sim` prints the same distances as averages over whole seasons.

## Test page for the sounds

`http://localhost:5173/sounds.html` on the dev server plays every sound on its own and shows its spectrum. It isn't published.

## Data for plots

`npm run sim:csv -- 20` plays 20 seeded seasons (default 10) in each garden (`bare`, `stocked`,
`no_water`: stocked, but without any water, `steep`: stocked, but the pond has no ramp, and `dangers`: stocked, with the dangers of a new garden) and writes two files to `sim-output/`, replacing older ones:

- `nights.csv`, one row per night: `temperature` (°C), `weather`, `visits`, `coins` (earned, before paying the
  drone and without the bonus in November), `insect_fill` (at dusk, 0 to 1), `rescues`, `births`,
  `thirsty` (hedgehogs that found no water and left early).
- `hedgehogs.csv`, one row per night and known hedgehog: `weight` (g, after the night), `born_this_year`,
  `hoglet`, `away_nights` (above 0: at the rescue centre), `ate` (insects) and `delta` (g). These two
  are empty if it did not visit. `winters` is the age, `goal` the weight it needs for the winter (g), `thirst` what is left in the morning (0 to 1). Yes/no columns are 1 or 0. An `id` is only unique within one garden and seed.

`night` counts from 1 to 24, three per month from April to November. Weights in night 24 are those before the winter.
