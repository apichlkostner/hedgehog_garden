# Architecture

How the code is split into modules, and how data flows through a day and a night.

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
`tsconfig.simulation.json`, which leaves out the browser's types.

`npm run lint` checks the direction of the imports, with the rules in `.oxlintrc.json`: the model imports from no other folder and the simulation
only from the model, and neither uses a package. Only `main.ts` uses `dev/`, and only `ViewSwitch` loads `art3d/`. A new folder in `src/` needs its own entry there.

## Modules

What a file does is said in the comment at its top.

| Folder | What is in it |
| --- | --- |
| `src/main.ts` | Puts the page together, and holds the change between day, night and winter |
| `src/model/` | The data types, the garden with the `ITEMS` table, hedgehog records, pathfinding, language-free messages |
| `src/sim/` | `night.ts` simulates a night, with parts of it in files of their own. `game.ts` applies its results in the morning. Also calendar, illness, passing animals, winter, and saves |
| `src/art/` | The flat view (`render.ts`) and all drawings, icons included. `view.ts` says what the page needs from a view, `looks.ts` what both views agree on |
| `src/art3d/` | The view in three dimensions: `view3d.ts` is the stage, `garden3d.ts` what stands still, `life3d.ts` what moves |
| `src/sound/` | `synth.ts` computes the sounds, `sound.ts` decides what is heard and plays it |
| `src/ui/` | The parts of the page: main loop, input, side panel, windows. Most get the `Session`: the garden being played and what goes on in it now |
| `src/lang/` | One dictionary per language |
| `src/dev/` | Demo mode and debug view |
| `scripts/` | Seeded seasons in Node: balance report, CSV files, and a comparison of two versions of the code |

There are no `index.ts` files that re-export a folder, because they hide where something comes from and easily lead to circular imports.

## Items are data

What an item does is defined only by its properties in `ITEMS` (`garden.ts`), such as `insects`, `cover`, `nest` or `walkCost`. The AI, the insects
and the attractiveness read these properties instead of asking for a certain type, so adding or rebalancing an item is an edit of the table plus a
drawing for each view. The few exceptions are named in the code, such as litters, which need a hedgehog house.

What makes a danger safe, such as a pond's ramp, is not an item but the flag `Tile.fixed`: a tile has one type, and a ramp needs the pond under it.
So its price (`FIX`) and the rule where it may be placed are not in `ITEMS` either.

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
        former: FormerHedgehog[]
        nextId
        log: LogEntry[]
    }
    class HedgehogRecord {
        id, name, sex
        weight, visits
        nest: "x,y" or null
        hoglet, winters, frame
        mother, father, hadLitter, mate
        firstSeen, firstYear, weights
        seed, traits, quirk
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
    HedgehogRecord <|-- FormerHedgehog : and leftYear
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

**Former hedgehogs.** Who leaves in November moves from `hedgehogs` to `former`, a list of its own. So the simulation, the side panel and the limit
`MAX_KNOWN` don't have to know about them; only the album, the family tree and the choice of new names look there. Ids are never used twice, so
`mother` and `father` stay valid. Everything else about a family is computed (`kinship.ts`).

**What a hedgehog looks like** follows from its `seed` (`hedgehogLook()`), and is not saved either. The large portrait shows all of it, the garden only one of
four tones, because there the finished pictures are kept for each tone and not for each hedgehog.

**Weights.** `weights` has one number per night and no dates: the last one belongs to the last night, and the others are counted back from it.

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

A higher speed means more steps per frame, not larger ones. So a night plays by the same rules at every speed and frame rate, and a plain loop in
Node can run it too. The price is that *Skip to dawn* keeps the processor busy for a moment.

Randomness comes from `Math.random()` without a seed, so a night in the game can't be replayed. Tests and scripts replace `Math.random` to get
repeatable runs, so that no random generator has to be passed through the simulation.

**Pace.** Drawing costs far more than the simulation, so `MainLoop` skips calls of the browser (`frameDue()` in `pace.ts`): it draws
about 30 frames per second, and about 15 while the player uses another window. A skipped frame
loses no time, since the next one simulates it too. While the windows for the gardens, the album or about the game are open, the picture
stands still like the game. `renderer.dirty` overrides all this.

**Marked hedgehogs.** `selected` in the `Session` is a set of hedgehog ids, valid for one night and not saved. Ids rather than
`Actor`s, because the list also shows hedgehogs that aren't here tonight. A click in the garden or in the list goes through
`SidePanel.select()`; the renderer draws the rings, `HogList` the frames. The list keeps its buttons and only replaces
their content, so that a refresh never swallows a click or the keyboard focus.

**Order of the list.** By day `hogGroups()` alone decides. At night the blocks (a card, or a family) with someone to be seen in the
garden (`isVisible()`) stand in an upper part, in the order they came out (`outInOrder()`). `HogList` moves the buttons, lets them
glide and gives the focus back. While a mouse is on the list, or a finger or key presses a card,
nothing moves.

**The album** (`album-window.ts`) builds a page when it is opened and never refreshes it, since the game stands still meanwhile. Painting a portrait takes up to
a tenth of a second, so `photos.ts` fills the photos one after the other. Names come from files too, so they are only set as `textContent`.
Every page that is opened becomes an entry in the browser's history (`album-history.ts`), so the back button of a mouse or phone works too. Going to
the next or previous hedgehog only replaces the entry. Closing the album goes back past all of them, which is why there are at most `MOST_PAGES`.

In demo mode (`?demo`, development only) the loop starts `frozen`: no simulation steps and a
constant animation time, so the picture stands still while hover and resizing still work.
`&night=` first plays the night up to that point. Starting a night, choosing a speed, *Skip to
dawn* or a new game ends the freeze.

## Rendering

This is about the flat view, `Renderer`. It keeps two finished pictures and draws only what moves on top of them in every frame:

- **`layer`**: the whole garden. Drawn anew only when `renderer.dirty` is set: after a change of the garden or the month, and after a resize.
- **`still`**: the layer with the food pellets, the parked mowers and the night over it. Drawn anew when one of these changes. Without a graphics
  card, drawing the night for every frame halved the frame rate.

What is drawn later lies above the night. So anything new that should be dark at night belongs into `still`, or must be coloured on its own like
a driving mower.

The layer is built in passes, so that shadows fall on the ground but never on another object, and lower objects overlap higher ones:

1. **Lawn:** one texture for the whole garden.
2. **Ground:** grass, fence, the undergrowth between plants, then all ponds together, since they cross tile borders, and the pits.
3. **Shadows:** all in one layer with one alpha, so that overlapping ones don't get darker.
4. **Objects:** row by row from the top, since some are bigger than their tile.

**Tile pictures.** Each tile's picture is painted once and then copied. So a drawing may reach at most `TILE_MARGIN` pixels beyond its tile, and must
depend only on the tile itself and those to its left, above it and in the corner between them: where plants grow together, the later tile
paints the join. Ponds depend on all neighbours and pits change once they are safe, so these are not kept.

**Seeds.** Each tile has a random `seed`, saved with the garden, so that its plants look the same in every frame and after reloading. Ground,
object and joins use separate sequences from it, so a change to the grass doesn't change how a shrub looks.

**Seasons and weather.** `season-art.ts` and `looks.ts` say how each month, dry spells and the winter look. Frost and snow are laid on a tile's finished
picture, so items need no winter drawing of their own. `GameState.weather` is the coming night's, so its look is there on the day before.

**Winter.** After a season's last night a `Winter` runs as soon as the report is closed. `endSeason()` has already set the game to April, and it is saved, so the
winter only reads the garden and the sleepers in `SeasonSummary.asleep`.

**Ambient life.** Fireflies and butterflies are decoration without a state: their places are a function of the time. Animals that should matter to
hedgehogs belong in the simulation.

**Guests.** `Guests` lives as long as the open garden, not only for a night, and runs by day and at night. Each step gets the current garden, since the
player may build in an animal's way. At night it also gets the hedgehogs that are out: a shy cat keeps away from them, a bold one doesn't care. The singing
of the blackbird is a part of its state (`Guest.phrase`), so that sound and notes fit together. Sparrows come as a flock: each follower knows its
leader (`Guest.leader`), looks for places near it, and leaves with it (`guest-flock.ts`). At a bird feeder each guest has a seat of its own, and the
sparrows make room for a squirrel (`guest-feeding.ts`).

**The rescue drone.** After an accident, the simulation only knows how long the flight takes, and each view works out where the drone is. The
drone that searches for hoglets has a route, so it is part of the simulation (`night.drones`).

## Sound

`MainLoop` calls `sound.update()` after drawing. It has two halves, like a control loop and its driver:

- `soundScene()` gets the state of the game and returns what should be heard: the volume of the crickets and the rain,
  the blackbird's phrase and the bangs of New Year's Eve, both with their position from left to right. It keeps nothing.
- `Sound` turns that into audio: it moves the volume there gently, and plays a phrase when the blackbird begins one. It fades the
  phrase out when the bird leaves or the game stops, and joins in the middle when the game goes on. Crickets and rain are loops that keep running, at volume 0 if they aren't wanted. The rain is only computed when it first rains.
  Its loop plays left and right, half a loop apart.

The day is silent. Crickets need a night of at least 10 °C and get louder up to 17 °C. On rainy nights soft rain plays instead. A hidden tab
pauses the audio. Browsers allow sound only after a click or a key, so after a reload it starts with the first one.

The setting is stored under `hedgehog-garden-sound` in `localStorage`, only while the sound is on.

## Two views

`ViewSwitch` (`ui/view-switch.ts`) is a `GardenView` itself, so the rest of the page doesn't need to know which view is seen. Each view has a canvas of its own, because
a canvas can't change from 2D to WebGL. Once made, both stay: only the visible one is drawn, but `dirty` goes to both, so that the hidden one knows of every
change of the garden. The choice is stored under `hedgehog-garden-view` in `localStorage`, only while the garden is shown in 3D. If the view can't be
loaded or there is no WebGL, `change()` returns false and the flat view stays.

Three.js is loaded together with `art3d/` when the player first changes to it, so both are a file of their own in the build.

The 3D view has two qualities. If the frames come too slowly for a while, it goes over to the simple one until the page is loaded again; nothing is saved.
What lies in the layer `NO_MIRROR_LAYER` is left out of the mirror image in the ponds: the village, signs and names.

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

The UI turns these into text with the dictionary of the current language (`formatMsg()`). Because the log stores `Msg` objects rather than strings, switching the language also
translates the existing log.

`lang/en.ts` is the reference dictionary and defines the `Messages` type. Every other
language is typed as `Messages`, so a missing text is a compile error. German uses
functions for texts that depend on grammatical gender or case ("im Laubhaufen", "in der Wasserschale"), which fixed strings with
placeholders can't express. Hedgehog names come from the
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
`HedgehogRecord` must either be handled there or bump the version.

If a save fails (storage full or disabled, or the garden was deleted in another tab), `saveGarden()` returns
false. `Autosave` then shows a warning and keeps `latest`, a copy of the garden from the last `persist()`.
The window offers to save it again or export it, and asks before leaving it.

Two gaps are known: two tabs with the same garden open overwrite each other's changes, and `parseGame()` doesn't check the shape of a save
from `localStorage`. Only imported files are checked completely.

**Files.** `exportText()` returns `{ app, name, game }` as text, made from the save and not from the live
game, which a running night changes. `parseImport()` treats a file as untrusted: names and log texts reach
the page through `innerHTML`, so it removes `<`, `>`, `&` and `"` from every text, and `isSound()` refuses
a game whose shape or numbers would break the rest of the code. An import always adds a garden.
