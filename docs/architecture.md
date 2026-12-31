# Architecture

Hedgehog Garden is a single-page browser game written in TypeScript and built with Vite.
It has no asset files: graphics and sounds are computed in code, and the garden is drawn on one `<canvas>`.

This document explains how the code is split into modules, how data flows through a day
and a night, and which rules keep the parts independent. The *why* behind several of these
rules is in [design-decisions.md](design-decisions.md); the algorithms inside the modules
are in [algorithms.md](algorithms.md).

## Layers

The code falls into three layers. Lower layers never import from higher ones. The folders in `src/` follow the layers:

| Layer | Folders | Knows about |
| --- | --- | --- |
| **Model** | `model/` | Plain data and pure functions on it |
| **Simulation and rules** | `sim/` | The model; no DOM, no canvas, no language |
| **UI** | `art/` (all drawing), `art3d/` (the view in three dimensions), `sound/`, `ui/` (windows and lists of the page), `lang/` (texts), and `main.ts` | Everything below; the only code that touches the DOM, the canvas, the audio and translated text |

`dev/` stands beside the layers: development tools. Of these, `demo.ts` and `family.ts` also run in Node.

Because the two lower layers never touch the browser, the whole season can run in Node
(`scripts/season.ts`). The one exception is `saves.ts`,
which uses `localStorage` inside `try` blocks.

`npm run typecheck` guards this: it checks `model/` and `sim/` (without `saves.ts`) a second time with
`tsconfig.simulation.json`, which leaves out the browser's types. If the simulation uses `document` or imports a drawing, that is
an error. The error may be reported in the imported file, such as `draw.ts`.

`npm run lint` checks the direction of the imports, with the rules in `.oxlintrc.json`: the model imports from no other folder and the simulation
only from the model, and neither uses a package. Only `main.ts` uses `dev/`, and only `ViewSwitch` loads `art3d/`. A new folder in `src/` needs its own entry there.

## Modules

```mermaid
flowchart TD
    ui["<b>UI</b><br/>main.ts, art/, sound/, ui/, lang/"] --> sim["<b>Simulation and rules</b><br/>sim/"]
    ui --> model["<b>Model</b><br/>model/"]
    sim --> model
```

Files import each other directly. There are no `index.ts` files that re-export a folder, because they hide where something
comes from and easily lead to circular imports.

### `src/`

| Module | Responsibility |
| --- | --- |
| `main.ts` | Puts the page together: makes the parts in `ui/` and connects them, and holds the change between day, night and winter, the buttons, the language, the demo and the debug keys |

### `src/model/`

| Module | Responsibility |
| --- | --- |
| `types.ts` | Shared data types: `Tile`, `Garden`, `TileDef`, `HedgehogRecord`, `LogEntry`, `GameState` |
| `garden.ts` | The 32 × 20 grid, the `ITEMS` table (cost, insects, cover, nest, water, food, walk cost), placing and removing items, the dangers and their fixes, and spatial queries (`findTiles`, `nearestOf`, `waterSpots`, `isSafe`, `pitEdges`, `baitEdges`, `poisonedTiles`, `nestSites`, `attractiveness`, `insectCapacity`) |
| `pathfinding.ts` | `findPath()`: A* on the tile grid; `turnToward()` |
| `hedgehog.ts` | Creating new `HedgehogRecord`s, the name pool, weight limits and goals, what a night costs, the order and the families of the list (`hogGroups()`) |
| `health.ts` | How ill a hedgehog is (`health()`, `illnessOf()`) and which feeders are dirty, read from the saved loads |
| `numbers.ts` | `clamp()`, `between()` and `shuffle()` |
| `messages.ts` | `Msg`: a language-free message (a key plus parameters), and the `LogMessages` table of keys |

### `src/sim/`

| Module | Responsibility |
| --- | --- |
| `night.ts` | The `Night` class: simulates one night of insects and hedgehogs, then stops |
| `actor.ts` | `Actor`: a hedgehog tonight, `Insect`, and small questions about them, such as `isOut()` |
| `family.ts` | How far hoglets stray from their mother (`leash()`), when she waits for them, and how they make room for each other |
| `night-setup.ts` | `setupActors()`: who comes tonight, when, and which hoglets follow their mother |
| `night-insects.ts` | `NightInsects`: the insects of a night, which surface from their habitat and get eaten or leave |
| `search-drone.ts` | `SearchDrone`: how the drone looks for the hoglets of a rescued mother, and how fast it flies |
| `illness.ts` | How worms and germs spread, what they cost, rat poison, dirty feeders, the sick hedgehogs that lie in the garden by day (`sickByDay()`), and the rescue centre |
| `mower.ts` | `Mower`: how a robotic mower drives over the lawn. At night, `Night` decides what happens when it meets a hedgehog. `DayMowers`: all mowers by day, run by `MainLoop` as a mere sight |
| `quarrel.ts` | `Quarrel`: how two hedgehogs shove each other around, and who wins. `Night` decides what follows |
| `guest.ts` | `Guest`: an animal that passes through, and what is typical of its kind (`GUESTS`) |
| `guest-places.ts` | Where guests come in, rest, sing and leave again |
| `guests.ts` | `Guests`: animals that come over the fence or fly in, look around and leave. Not saved, no effect on hedgehogs, food or insects |
| `winter.ts` | `Winter`: the minute between two seasons, only to watch. Not saved, no effect on the game |
| `game.ts` | `newGame()`, and `endNight()`, which applies a night's results to the records. By day `rewardSafeHouse()` and `evictResidents()` |
| `calendar.ts` | The season calendar: months, temperature, weather, and how active the prey is (`preyActivity()`) |
| `insect-population.ts` | How the garden's insects grow back after a night, and over the winter |
| `season-end.ts` | `endSeason()`: who is fit for the winter, and the start of a new year |
| `old-saves.ts` | `parseGame()`: reads a save and brings an old one up to date |
| `saves.ts` | The list of gardens and each garden in `localStorage`; `exportText()` and `parseImport()` for files |

### `src/art/`

| Module | Responsibility |
| --- | --- |
| `view.ts` | `Moment`: what one frame shows. `GardenView`: what the page needs from a view of the garden. `fitScale()`: how large the garden is on the page |
| `render.ts` | `Renderer`, the flat `GardenView`: draws the garden (lawn, ground, shadows, objects), food, insects, hedgehogs, the night overlay and decorative fireflies and butterflies |
| `looks.ts` | What both views agree on: the looks of months, winter and weather (`lookOf()`, `rainOf()`), what is left in the feeders, in which nests someone sleeps, sizes and signs of the hedgehogs, places of fireflies and butterflies. Draws nothing |
| `lawn-art.ts` | `lawnTexture()`: the lawn under the whole garden, for both views |
| `draw.ts` | Helpers for the art files: seeded random numbers, colours, ellipses, hairs |
| `season-art.ts` | How the garden looks in each month and in winter: colours, amounts, frost and snow |
| `items-art.ts` | `drawGround()`, `drawObject()`, `drawPonds()`, `drawPellets()`: how each tile looks |
| `flowers-art.ts` | `drawFlowers()`: a bed of wildflowers from above, with a drawing for each plant. `drawMeadow()` and `drawUndergrowth()`: what grows between the tiles |
| `joins.ts` | `joins()`: where plants grow across the borders of their tiles. `signature()`: what the picture of a tile depends on |
| `house-art.ts` | The house wall, light well and cellar stairs with their fixes, slug pellets |
| `bait-art.ts` | The snap trap and the bait box for rats |
| `hedgehog-art.ts` | `hedgehogSprite()`: the hedgehog, drawn in code once per walking pose and step of rolling up, and kept in offscreen canvases |
| `insects-art.ts` | `drawInsect()`, `paintButterfly()` |
| `signs-art.ts` | `drawSign()`: the signs above the hedgehogs, readable on grass and snow by their dark edge. Beetle, drop and house are the drawings of the icons, and the bowl of the feeder is seen from the side. `drawMark()`: the triangle and the exclamation mark, which the page uses too |
| `cat-art.ts`, `blackbird-art.ts` | `drawCat()`, `drawBlackbird()`: pictures per coat and pose. The head of an animal at rest is a separate picture, so that it can turn |
| `guest-art.ts` | What they share: `stamp()` keeps the pictures and a darker one for the night, `lookAngle()` lets a resting animal look around |
| `mower-art.ts` | The mower, its lamp and its station |
| `drone-art.ts` | The rescue drone with its sling (`drawDrone()`) or basket (`drawBasketDrone()`), and its light |
| `fireworks-art.ts` | The rockets of New Year's Eve |
| `safe-art.ts` | The ring and sparks when a danger is dealt with |
| `icons.ts` | `installIcons()` paints the icons of the page once, `icon()` returns one as HTML |
| `icons-art.ts` | The icons that have no counterpart in the garden: coin, sun, moon, weather and so on. Also the bowl above the hedgehogs |
| `tool-icons.ts` | `toolIcon()`: the pictures on the tool buttons. Items use the drawings of `items-art.ts` |
| `tools-art.ts` | The magnifying glass, the trowel and the hammer for the other buttons |

### `src/art3d/`

The garden in three dimensions. `View3d` and `Renderer` are both a `GardenView`; `ViewSwitch` in `ui/` loads this folder, and Three.js with it, when the
player first changes to it, so it is a file of its own in the build. On the dev server, `?3d` opens it. It takes colours, signs and the lawn from `art/`. One tile is one unit; the garden's `y` is the depth `z`.

| Module | Responsibility |
| --- | --- |
| `view3d.ts` | `View3d`: the stage, the mouse for the camera, and the frame rate in the corner while the debug view is on |
| `life3d.ts` | `Life`: decides in each frame what moves where, from the state of the simulation. It uses the modules of the second table |
| `camera.ts` | `GardenCamera`: tilt, turn and zoom, the hedgehog that it follows, and the place under the mouse. Tested in Node |
| `garden3d.ts` | `GardenModel`: everything that stands still. It is put together anew when the garden or the month changes; `TileModels` keeps the tiles that are still the same |
| `ground3d.ts` | The lawn with openings for the pits, the ponds without their water, and `pitDepth()`: how deep a hedgehog falls |
| `plants3d.ts`, `house3d.ts`, `bait3d.ts` | A `Builder` for each type of tile: what grows, what people have built, and what they put out against rats |
| `village3d.ts` | `buildVillage()`: the neighbours' gardens, the street and the village around ours, made anew only when the look changes, with month, weather or stage of the winter. Beside the garden and in front of it everything stays low, since the view turns |
| `shapes.ts` | The shapes that the models consist of, with their materials: matt, shining, or a surface with relief such as `WOOD_BOX`. `snowy()`: materials on which snow can lie and which get wet in the rain (`soak()`), and `shade()`: the dark patch where something touches the ground |
| `relief.ts` | `SURFACES`: how wood, bark, plaster, roofs, gravel, the lawn and so on look close up. `reliefPicture()` computes the slopes as a picture that repeats without a seam, and `addRelief()` lays it on a shape in the shader, by the real size and with the grain along the longest side. `prepareRelief()` computes the pictures one by one while the view loads. Tested in Node |
| `batch.ts` | `Batch`: draws many copies of a shape at once, at the simple quality those of `Shape.simple` |
| `textures.ts` | Small pictures painted in code |
| `light3d.ts` | `lightOf()`: sun, moon, sky and haze by the month, the time of the night, the winter and the weather; the shadows; the fireflies |
| `clouds3d.ts` | `driftClouds()`: where the clouds are and how dark. `addClouds()` lets their shadows fall on a material, in its shader |
| `wind3d.ts` | `blow()`: the time and how strong the wind is. `addWind()` lets shrubs, hedges and trees lean in gusts, in the shader of their materials |
| `lamps3d.ts` | `litLamps()`: which lamps and windows are lit when. `Lamps`: the lamp at our house, a real light, and the glow of those in the park |
| `sky3d.ts` | `SkyDome`: the sky, which only shows in what mirrors it: water, glass, steel, ice and wet stones |
| `water3d.ts` | `Water`: the water of ponds and dishes with waves, drops and glitter. For the mirror image in the ponds, the garden is drawn a second time from below the water |
| `picture3d.ts` | `Picture`: the way of a frame onto the canvas, with light that spreads around lamps. `Pace` notices when a device is too slow for it |
| `weather3d.ts`, `rockets3d.ts` | Rain and falling snow; the rockets of New Year's Eve, which light up the snow |
| `heights.ts` | `topOf()` and `floorAt()`: how high things are, and the ground under those who climb over them. `hoisted()`: how a drone lifts a hedgehog |

There are two qualities. The high one has surfaces with relief and shine, fine soft shadows, the garden mirrored in the ponds, and light that spreads (bloom). If the frames come
too slowly for a while, `View3d.simplify()` goes over to the low one until the page is loaded again; nothing is saved. All models are then made anew from matt shapes, and those
that differ only in their surface are drawn together again. Things in the layer
`NO_MIRROR_LAYER` are left out of the mirror image: the village, signs and names.

What moves:

| Module | Responsibility |
| --- | --- |
| `sculpt.ts` | `Sculpt`: melts simple parts into one coloured shape. `Swarm`: many copies of a shape, placed anew in every frame |
| `hedgehog3d.ts` | `HedgehogModel`: the hedgehog, posed anew in every frame. Its spines are one shape per step of rolling up, shared by all |
| `figures3d.ts` | `Figures`: the hedgehogs in the garden, with sign, ring and name |
| `insects3d.ts`, `guests3d.ts` | Insects and butterflies; cat and blackbird |
| `machines3d.ts` | The robotic mower, and `Drones` with their light and load |
| `effects3d.ts` | `Effects`: small signs in the air, such as notes, Zzz and clouds, and rings on the ground |

### `src/sound/`

| Module | Responsibility |
| --- | --- |
| `sound.ts` | `soundScene()`: what is heard now, as a pure function. `Sound`: plays it with Web Audio and keeps the setting |
| `synth.ts` | `crickets()`, `rain()`, `firework()`, `blackbirdPhrase()`: each computes a finished sound as an array of samples. Runs without a browser |
| `sounds-page.ts` | The test page `sounds.html` for the sounds, dev server only |

### `src/ui/`

| Module | Responsibility |
| --- | --- |
| `session.ts` | `Session`: the garden being played and what goes on in it now: night or winter, guests, mowers, marked hedgehogs, speed. Most other parts of the page get it |
| `main-loop.ts` | `MainLoop`: runs the night, the winter or the animals by day, then draws and plays the sound |
| `garden-input.ts` | `GardenInput`: mouse, pen and finger on the garden |
| `pointing.ts` | `Pointing`: what the pointer points at, with the marked tile and the tooltip |
| `gardening.ts` | `Gardening`: what a click by day changes: the tools, help for the sick, cleaning a feeder, and the plaque |
| `toolbox.ts` | `Toolbox`: the buttons of the tools, the chosen one and the costs |
| `side-panel.ts` | `SidePanel`: the header and the panel beside the garden, except the tools |
| `report-window.ts` | `ReportWindow`: the morning report, the spring after the winter, and the plaque in large |
| `game-log.ts` | `GameLog`: the log below the garden |
| `autosave.ts` | `Autosave`: saves the garden being played, and warns if that is not possible |
| `dom.ts` | `$()` finds an element, `windowOpen()` says whether a window pauses the game |
| `hog-list.ts` | `HogList`: the hedgehogs in the side panel, whose buttons mark them in the garden |
| `gardens-window.ts` | The window that lists the gardens. It knows the running game only through `GardensHost` |
| `about-window.ts` | The window *Contact & privacy*. Its text is `about` in the dictionaries; like the gardens' window, it pauses a running night |
| `view-switch.ts` | `ViewSwitch`: the flat view and the one in three dimensions, and the change between them |
| `tooltips.ts` | `describeTile()` and the others: the text of the tooltip in the garden, for both views |
| `message-html.ts` | `messageHtml()`: a message of the log or the report with its icon |
| `contact.ts` | Name and email of the person responsible, and the link to GitHub's privacy statement |
| `pace.ts` | `frameDue()`: how often the game is drawn |

### `src/lang/`

| Module | Responsibility |
| --- | --- |
| `i18n.ts` | Current language, `tr()`, `formatMsg()`, the language switch |
| `en.ts`, `de.ts` | One dictionary per language with every player-facing text |

### `src/dev/`

| Module | Responsibility |
| --- | --- |
| `demo.ts` | Demo mode: reads `?demo` and its options and builds the stocked garden with seeded randomness. Never touches the browser, so the season simulation and the tests share it |
| `debug.ts` | Debug view, dev server only: a table with the inner values of all hedgehogs, and at night goals, states and leashes. `main.ts` hands it to the renderer |
| `family.ts` | `measureFamily()`: the distances within a family, read by `debug.ts` and `npm run sim` |

### `scripts/` and `tests/`

| Module | Responsibility |
| --- | --- |
| `scripts/season.ts` | `runSeason()`: plays a seeded season in Node, for the tests, the balance report and the CSV files; `compare.ts` uses its players. By day a player cleans the feeders and helps the sick (`tend()`), or never looks (`neglect()`) |
| `scripts/sim.ts`, `scripts/export.ts` | The balance report (`npm run sim`) and the CSV files (`npm run sim:csv`) |
| `scripts/compare.ts` | Hashes of everything that happens in seeded years (`npm run compare`). Files from the old and the new version are equal if a change leaves the game as it was |
| `scripts/family.ts` | Averages the figures of `family.ts` over a season |
| `scripts/crowd.ts` | How many hedgehogs are out at once, and how often they meet |
| `tests/helpers.ts` | Builders for hedgehogs and finished nights, and fixed or seeded randomness |

## State: records and actors

There are two kinds of hedgehog data, with different lifetimes.

```mermaid
classDiagram
    class GameState {
        version: 1
        garden: Garden
        coins
        night
        year
        temperature
        weather, dryNights, knownAccidents
        hedgehogs: HedgehogRecord[]
        nextId
        log: LogEntry[]
    }
    class HedgehogRecord {
        id, name, sex
        weight, visits
        nest: "x,y" or null
        hoglet, winters, frame
        mother, hadLitter
        awayNights
        worms, germs, poison, thirst
        last: result of last night
    }
    class Night {
        t, done
        actors: Actor[]
        insects: Insect[]
        drones: SearchDrone[]
        eaten: per habitat tile
        meals: per feeder
    }
    class Actor {
        rec: HedgehogRecord
        x, y, path, state
        hunger, thirst
        ate, wormy, bowls, drank, ateBait
        rescued
        insect: Insect
    }
    class Insect {
        x, y, kind, age, life
        claimed: Actor
        home: tile
    }
    GameState "1" *-- "*" HedgehogRecord
    Night "1" *-- "*" Actor
    Night "1" *-- "*" Insect
    Actor --> HedgehogRecord : wraps
    Actor <--> Insect : claims
```

- A **`HedgehogRecord`** lives in `GameState` and is saved. It holds what must survive from
  one night to the next: name, weight, age, build, number of visits, nest, family, and the thirst that a dry night left.
- An **`Actor`** lives only inside a `Night`. It wraps a record and adds the per-night state:
  position, path, AI state, hunger, thirst and the counters for this night (`ate`, `bowls`,
  `drank`). When the night ends, `endNight()` reads the counters and writes the results into
  the records. Then the `Night` and all its actors are thrown away.
- **Insects** also live only inside a `Night`. What survives is a number per habitat item,
  `Tile.insects`: how many live there. The night counts what was eaten in `night.eaten`, and
  `endNight()` takes it off the tiles and lets the populations grow.

Only `GameState` is serialized. Actors and insects must never be put into it: an insect
points to the actor that claimed it and the actor points back, so `JSON.stringify` would
fail on the cycle.

## A day and a night

The game alternates between two phases. The `Session` has a field `night: Night | null`;
`null` means it is daytime.

```mermaid
stateDiagram-v2
    [*] --> Day: openCurrent()
    Day --> Day: place / remove item<br/>(saveGarden)
    Day --> Night: Start the night<br/>new Night(game, ...)
    Night --> Night: night.update(STEP)<br/>many times per frame
    Night --> Report: night.done<br/>endNight(game, night)<br/>saveGarden
    Night --> Day: open a garden<br/>(the night is lost)
    Report --> Day: Good morning!
```

### Day

The player picks a tool and clicks tiles. `applyTool()` in `gardening.ts` calls `canPlace()` and
`placeItem()` or `removeItem()` from `garden.ts` (or `fix()`, `removeRamp()`, `clearAway()`), updates the coins, sets
`renderer.dirty = true` and saves. `allDangers()` counts what is dealt with for the day panel: the dangers of the house, and ponds as one more. It is computed, not saved. Removing a nest also calls `evictResidents()`, so its
residents become visitors again. `applyTool()` returns early while a night is running.

Before the tools, `careFor()` handles what a click does by itself: a sick hedgehog goes to the rescue centre, whatever tool is active, and with
*Look* a dirty feeder is cleaned.

### Night

```mermaid
sequenceDiagram
    participant UI as main.ts and MainLoop
    participant N as Night
    participant G as game.ts
    participant R as Renderer

    UI->>N: new Night(game, log, preyActivity(game))
    Note over N: caches food, water, holes, habitat<br/>creates actors for residents and visitors
    loop every animation frame
        UI->>N: update(1/20 s) × (frame time × speed)
        N-->>UI: onEvent(Msg), e.g. "Bramble is back for a visit."
        UI->>R: draw(moment)
    end
    UI->>G: endNight(game, night)
    Note over G: weight, visits, coins, new residents, illness,<br/>hoglets, litters, insects, season end
    G-->>UI: NightReport
    UI->>UI: saveGarden(id, game), show report
```

1. **Setup.** The `Night` constructor caches the food tiles, water spots, fence holes and
   habitat tiles, since the garden cannot change until morning. `setupActors()` creates an actor for
   every resident (starting in its nest) and picks visitors: known hedgehogs without a nest,
   plus new ones. Visitors enter through fence holes.
2. **Simulation.** Each `update(dt)` advances time, spawns insects, runs every actor's AI
   and removes eaten or expired insects. After `NIGHT_LENGTH` simulated seconds it sets
   `done = true`.
3. **Morning.** `endNight()` in `game.ts` is the only place where a night changes
   persistent state: weight, visits, coins, new residents, grown-up hoglets, litters,
   rescues, the next night's temperature and weather, and at the end of November the season result. It returns a `NightReport` for the UI.

`Night` itself only writes to the records in two small ways: it adds newly met hedgehogs
to `game.hedgehogs`, and it sets `rec.nest` when a visitor moves into a free nest.

## Main loop

`MainLoop` runs one `requestAnimationFrame` loop for the whole game. During the night it
advances the simulation with a **fixed timestep** of 1/20 s, independent of the frame rate:

```ts
timeToPlay += seconds * speed;     // real seconds × 1, 2, 4, 8 (or 200 for "skip")
while (timeToPlay >= STEP && steps < MOST_STEPS) {
  night.update(STEP);
  timeToPlay -= STEP;
}
```

The panels (hedgehog list, selected hedgehog, night progress bar) refresh only every
0.25 s.

**Pace.** Drawing costs far more than the simulation, so `MainLoop` skips calls of the browser (`frameDue()` in `pace.ts`): it draws
about 30 frames per second, and about 15 while the player uses another window. A skipped frame
loses no time, since the next one simulates it too. While the windows for the gardens or about the game are open, the picture
stands still like the game. `renderer.dirty` overrides all this.

**Marked hedgehogs.** `selected` in the `Session` is a set of hedgehog ids, valid for one night and not saved. Ids rather than
`Actor`s, because the list also shows hedgehogs that aren't here tonight. A click in the garden or in the list goes through
`SidePanel.select()`; the renderer draws the rings, `HogList` the frames. The list keeps its buttons and only replaces
their content, so that a refresh never swallows a click or the keyboard focus.

**Order of the list.** By day `hogGroups()` alone decides. At night the blocks (a card, or a family) with someone to be seen in the
garden (`isVisible()`) stand in an upper part, in the order they came out (`outInOrder()`). `HogList` moves the buttons, lets them
glide and gives the focus back. While a mouse is on the list, or a finger or key presses a card,
nothing moves.

In demo mode (`?demo`, development only) the loop starts `frozen`: no simulation steps and a
constant animation time, so the picture stands still while hover and resizing still work.
`&night=` first plays the night up to that point. Starting a night, choosing a speed, *Skip to
dawn* or a new game ends the freeze.

## Rendering

`Renderer` keeps an offscreen canvas (`layer`) with the whole garden already drawn. Each frame
it copies a finished picture to the screen and draws the changing parts on top: driving mowers, insects, hedgehogs,
fireflies or butterflies, the hover highlight.

That picture is a second canvas, `still`: the layer with the food pellets, the parked mowers and the night overlay.
`drawStill()` redraws it only when one of these changes, since filling the whole garden with the night is the most expensive
part. In the twilight the colour changes in small steps (`TWILIGHT_STEPS`). What is drawn later lies above the night, so
anything new that should be darkened belongs into `still`, or must be coloured on its own like a driving mower
(`drawMowerInTheDark()`).

The layer is built in passes, so that shadows fall on the ground but never on another object,
and lower objects overlap higher ones:

1. **Lawn.** One texture for the whole garden from layered value noise (`lawnTexture()`), so
   light patches and darker clumps run across tile borders. Built once per month.
   On it lies the pale ground around slug pellets (`drawPoisonedGround()`).
2. **Ground** (`drawGround()`): grass blades, fence and holes, pond rims.
   Then the undergrowth (`drawUndergrowth()`): leaves and flowers in the gaps between plants, and between plants and logs, leaves, compost
   or houses. It lies below these items, so they stay easy to see.
   Then all ponds together (`drawPonds()`): water, stones, plants, ramps. Each pass covers every
   pond tile, so stones and lilies can cross tile borders. Light well, stairs (`drawPits()`) and the mower's station
   follow. They look different once they are safe, so no picture of them is kept.
3. **Shadows** (`shadowLayer()`): every object's footprint from the `SHADOWS` table, shifted
   away from the light (top left) by its height, drawn opaque into one half-resolution layer
   and then laid over the ground with one alpha. Overlapping shadows don't get darker, and the
   upscaling softens the edges.
4. **Objects** (`drawObject()`): flowers, shrubs, logs, leaves, compost, house, dish, feeder, row by
   row from the top. Some are bigger than their tile (a shrub, the house roof), so lower ones
   cover the ones above. Last the covers of safe light wells (`drawCovers()`), which
   go up the wall over the cellar window, and the plaque of a hedgehog-friendly garden.

**Tile pictures.** Fences, holes, undergrowth and all objects consist of many small strokes.
`Renderer.stamp()` paints each of them once into a canvas of its own and copies it when the
layer is redrawn. A picture is painted again when the type or `seed` of its tile or of one it can join changes
(`signature()`), and all of them after a resize. A drawing may reach at most `TILE_MARGIN` pixels beyond its tile and must
depend only on the tile itself and those to its left, above it and in the corner between them. Ponds depend on all neighbours, so they are not kept.

**Joins.** Plants grow across tile borders. `joins()` gives the sides and corners where a tile meets those drawn before it, so
each is painted once, by the later tile, and a change concerns four tiles at most. Shrubs join to a hedge
(`drawHedge()`, with its shadow in `shadowLayer()`), flower beds to a meadow (`drawMeadow()`), and the undergrowth fills the rest, except between shrubs, where the hedge would hide it. The
joins have random numbers of their own, so a plant looks the same with and without neighbours.

**Seasons.** `season-art.ts` says how the garden looks in each month: a `SeasonLook` with colours, the plants in the flower beds, fallen
leaves, butterflies and fireflies, frost and ice. When the month changes, `Renderer.setLook()` drops all tile pictures and the
layer is drawn anew. `drawWhite()` puts hoarfrost (November) or snow on a tile's finished picture, only where something is
painted, so items need no winter drawing of their own; only fence holes, flowers and the undergrowth draw their snow themselves. The table `BED` gives
each place in a flower bed its plants from March to November, so that they fade where they flowered. The stages of the winter have looks
of their own (`WINTER_LOOKS` in `looks.ts`), and `draw()` fades from one to the next.

**Weather.** `GameState.weather` is the coming night's, so its look is there on the day before. In a dry spell `lookOf()` takes the
month from `DRY_LOOKS`, with a lawn like straw. Rain is drawn by `drawRain()` as a function of time: at night below the insects and
hedgehogs, by day only as a drizzle. Fireflies and butterflies stay away then.

**Winter.** After a season's last night `main.ts` starts a `Winter` (`winter.ts`) behind the report; it runs once the report is
closed. `endSeason()` has already set the game to April, and it is saved, so the winter only reads the garden and the sleepers in
`SeasonSummary.asleep`. `MainLoop` updates it in steps of `STEP`, `Renderer.drawWinter()` draws it, and at its end, or when it is
skipped, `finishWinter()` drops it and opens the window of the spring.

**Ambient life.** Fireflies (at night, near shrubs, flowers, ponds, leaves and logs) and
butterflies (by day, near flower beds) are decoration only: the simulation doesn't know about
them and nothing is saved. Their home tiles are picked when the layer is redrawn
(`fliersNear()`); each frame their position and glow or wing beat are computed from the time.
A bare lawn has none, so the view itself shows that habitat brings life.

**Guests.** `Guests` in `guests.ts` lives as long as the open garden, not only for a night. `MainLoop` updates it
in real time by day and together with `night.update()` at night, so a cat can stay from day into night, while blackbirds
fly off when it gets dark. The `GUESTS` table says how each kind behaves; each has its own clock, and `most` limits
how many are there by day, in the twilight and at night. Blackbirds are busiest in the twilight (`timeOfDay()`: the first 16 %
and the last 20 % of the night): then up to three come, one soon after the other. Each step gets the current garden, since the player may build in an animal's way: it then looks for
another way or landing place, and a cat that finds none walks straight out. At night
`MainLoop` also passes how far the night is and the hedgehogs that are out (`NightView`). A shy cat (`Guest.shy`, drawn for each visit) stops when one comes near,
watches it and takes the way that keeps furthest from them all; a bold one doesn't care. `Guest.up` is its height, over the fence or in
flight; `drawGuest()` moves the shadow away accordingly. Guests are drawn below the hedgehogs. At night a darker picture
is laid over the normal one, as strongly as the night overlay covers the garden. Looking around, pecking, the tail and
the wing beat follow from the time and are known only to the drawing code.

**The singing blackbird.** In the twilight of the months in `GUESTS.blackbird.singsIn` (April to July) the next blackbird
to come is a male singer, unless one is there. It flies to a house or the fence and sings in phrases with pauses
(`Guest.phrase`), until its time is up, the twilight ends or a cat comes close. The notes above it and the sound both
follow `Guest.phrase`, so they fit together, and the notes also show with the sound off.

**The mower** is part of `still` while it is parked. Where it drives (`night.mowers`, by day `DayMowers`) it is drawn every
frame, at night in the colour of the night overlay. Only its lamp shines brightly.

**The rescue drone.** After an accident, the simulation only knows how long the flight takes. `drawRescue()` works out
where the drone is from the hedgehog's state and timer, and draws it after all other hedgehogs, so
that it flies above them: searchlight, ripples, hedgehog, drone with sling. The drone that searches
for hoglets has a route, so it is part of the simulation (`night.drones`); `drawSearch()` draws it
where it is, with the hoglets in a basket.

**Hedgehog sprites.** A hedgehog has over a hundred spines, too many to draw every frame.
`hedgehogSprite()` in `hedgehog-art.ts` paints each picture (adult or hoglet, five leg poses) the
first time it is needed and keeps it; `drawHedgehog()` picks the pose, then moves, rotates and
scales the picture by position, direction and weight. The pictures are painted for the current
screen scale, so a resize clears them.

The night overlay blends from golden dusk light into night blue and warms up again at dawn
(`DUSK_TINT`, `NIGHT_TINT`, `DAWN_TINT`).

The layer is redrawn only when `renderer.dirty` is `true`: after the garden changes, when the month
changes and after a resize. Food pellets are in `still` rather than in the layer, because their number goes down
during the night.

Each tile has a random `seed`, set once when the garden is created and saved with it. The
renderer feeds it to a small seeded random generator, so a shrub or a pile of leaves looks
the same in every frame and after reloading. Ground and object get separate sequences from
the same seed, so a change to the grass doesn't change how a shrub looks.

## Sound

`MainLoop` calls `sound.update()` after drawing. It has two halves, like a control loop and its driver:

- `soundScene()` gets the state of the game and returns what should be heard: the volume of the crickets and the rain,
  the blackbird's phrase and the bangs of New Year's Eve, both with their position from left to right. It keeps nothing.
- `Sound` turns that into audio: it moves the volume there gently, and plays a phrase when the blackbird begins one. It fades the
  phrase out when the bird leaves or the game stops, and joins in the middle when the game goes on. Crickets and rain are loops that keep running, at volume 0 if they aren't wanted. The rain is only computed when it first rains.

The day is silent. Crickets need a night of at least 10 °C and get louder up to 17 °C. On rainy nights soft rain plays instead. A hidden tab
pauses the audio. Browsers allow sound only after a click or a key, so after a reload it starts with the first one.

The setting is stored under `hedgehog-garden-sound` in `localStorage`, only while the sound is on.

## Two views

`ViewSwitch` (`ui/view-switch.ts`) is a `GardenView` itself, so the rest of the page doesn't need to know which view is seen. Each view has a canvas of its own, because
a canvas can't change from 2D to WebGL. Once made, both stay: only the visible one is drawn, but `dirty` goes to both, so that the hidden one knows of every
change of the garden. The choice is stored under `hedgehog-garden-view` in `localStorage`, only while the garden is shown in 3D. If the view can't be
loaded or there is no WebGL, `change()` returns false and the flat view stays.

## Icons

The icons are to look like the garden: lit from the top left, in natural colours, without outlines. Where the garden has the thing itself, the
icon is that drawing (house, beetle, hedgehog, plaque, tools).

There are no emojis in the game, because they look different on every system; `tests/icons.test.ts` checks that. At the start `installIcons()`
paints every drawing of the table in `icons.ts` into a picture and offers it as the class `icon-<name>` and the CSS variable
`--icon-<name>`. HTML in the code uses `icon('coin')`, `index.html` the class, `style.css` the variable. The text
beside an icon has an element of its own there, since `translatePage()` replaces the whole content of an element. Where the icon says something that no text
says, it gets a label for screen readers. Texts in the dictionaries contain no icons except the coin before an amount, so only those are HTML.

`LOG_ICONS` in `message-html.ts` names an icon for every key of a message; a new key without one is a compile error. The log saves only
keys, so old logs get the icons too. The signs above the hedgehogs follow from their state (`STATE_SIGN` in `looks.ts`).
`signs-art.ts` paints each thing once per screen scale, a little brighter than in the garden and with a dark edge, and then copies the picture.

## Coordinates

- The simulation works in **tile units** as floats. Tile `(x, y)` covers `x … x+1`, and its
  centre is `x + 0.5`. Actors and insects have float positions; `Math.floor()` gives the tile.
- **Pixels** appear only in `render.ts`, `debug.ts` and the art files. One tile is `TILE = 24` logical pixels; the
  renderer scales this to the window size and the device pixel ratio.
  `Renderer.toTile()` converts a screen position back to tile units.
- Positions in saved data (a hedgehog's nest) are stored as a string key `"x,y"`
  (`key()` and `parseKey()` in `garden.ts`).

## Input and small screens

- The garden takes **pointer events**, one path for mouse, pen and finger. While a tool is dragged,
  `tilesBetween()` (`garden.ts`) fills in the tiles that a fast movement skips.
- Whether a finger builds or scrolls the page is up to the browser, through `touch-action` in
  `style.css`. `Toolbox.refresh()` sets the canvas class `building` while a tool is active: then one finger
  builds and two zoom, except in full screen, where browsers don't zoom. Otherwise the finger scrolls. When
  the browser takes over, it ends the gesture with `pointercancel`.
- `GardenInput` follows one `Gesture` at a time, from press to release, by its `pointerId`. A finger's first tile
  is built when the finger moves on or lifts, because it could be the start of a zoom.
- `style.css` has four layouts: garden beside the panel (desktop), garden above the panel (narrow windows,
  the page scrolls), and for phones an upright one, with the tools in a row to swipe, and a sideways one,
  where garden, header and panel share one screen in a grid. `--reserved` is the height each leaves free around the garden;
  `Renderer.resize()` reads it.

## Texts and languages

The simulation and the game logic never produce text. They produce:

- **codes**, such as `PlaceReason` (`'occupied'`, `'cornerPost'`, …) or an `ActorState`, or
- **messages**, `Msg` objects built with `msg(key, params)`, for example
  `msg('movedIn', { name: 'Bramble', item: 'leaves' })`. Parameters are ids and numbers,
  never translated words.

The UI turns these into text with the dictionary of the current language:

```mermaid
flowchart LR
    sim[night.ts / game.ts] -- "msg('movedIn', {name, item: 'leaves'})" --> log[game.log<br/>saved as Msg]
    log --> fmt["formatMsg(m)<br/>= tr().log.movedIn(params)"]
    fmt --> en["en: 'Bramble moved into your leaf pile!'"]
    fmt --> de["de: 'Bramble ist in deinen Laubhaufen eingezogen!'"]
```

Because the log stores `Msg` objects rather than strings, switching the language also
translates the existing log.

`lang/en.ts` is the reference dictionary and defines the `Messages` type. Every other
language is typed as `Messages`, so a missing text is a compile error. German uses
functions for texts that depend on grammatical gender or case. Hedgehog names come from the
dictionary via `setNamePool()`; once given, a name is kept even if the language changes.

The chosen language is stored under its own `localStorage` key (`hedgehog-garden-lang`),
not in `GameState`, so it is the same for all gardens.

## Saving

The player can have several gardens. `saves.ts` keeps them in `localStorage`:

| Key | Content |
| --- | --- |
| `hedgehog-garden-saves` | The list: `current`, `nextId`, and an `id` and optional `name` per garden |
| `hedgehog-garden-save-v1` | Garden 1 as JSON (`GameState`). Before there were several, this was the only save |
| `hedgehog-garden-save-v1-<id>` | Every other garden |

If the list is missing, it is rebuilt from the garden keys. `Autosave` remembers the id of the garden being
played and saves it:

- after every change by day (`applyTool`),
- after every night (`finishNight`).

Nothing is saved during the night. Reloading mid-night returns to the evening before it.
`parseGame()` accepts only `version: 1`; a change to the shape of `GameState`, `Tile` or
`HedgehogRecord` must either be handled there or bump the version. For example, saves from
before insect populations have no `Tile.insects`; `parseGame()` fills such habitat to capacity.

If a save fails (storage full or disabled, or the garden was deleted in another tab), `saveGarden()` returns
false. `Autosave` then shows a warning and keeps `latest`, a copy of the garden from the last `persist()`.
The window offers to save it again or export it, and asks before leaving it.

**Files.** `exportText()` returns `{ app, name, game }` as text, made from the save and not from the live
game, which a running night changes. `parseImport()` treats a file as untrusted: names and log texts reach
the page through `innerHTML`, so it removes `<`, `>`, `&` and `"` from every text, and `isSound()` refuses
a game whose shape or numbers would break the rest of the code. An import always adds a garden.
