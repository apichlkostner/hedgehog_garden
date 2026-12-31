# Design decisions

The main choices behind the game and the code, each with its reason and its cost. A new
decision gets a new section; if a decision changes, rewrite its section so that it says what
holds now, without the history.

How the resulting code is organised is in [architecture.md](architecture.md).

---

## 1. No asset files

**Decision.** The game is plain TypeScript built with Vite. Everything on screen (tiles,
hedgehogs, insects) is drawn in code: the flat view with the Canvas 2D API, the 3D view with
Three.js. Sounds are computed too.

**Why.** The project stays small and self-contained: no asset pipeline and no licences of
pictures or sounds to track. Any graphic can be tweaked by editing a few lines. Each tile
has a saved random `seed`, so drawn items vary from tile to tile but look the same every
frame and after reloading.

**Cost.** Art changes need code, and detailed drawings need many strokes. The renderer
therefore keeps finished pictures of tiles and hedgehogs instead of painting them each time.

## 2. Day and night are separate phases, and the garden is frozen at night

**Decision.** The player edits the garden only by day. During the night, `applyTool()`
does nothing.

**Why.** For gameplay, every decision is made calmly by day and the night shows its
consequences. For the code, the `Night` can cache food tiles, water spots, holes and habitat
once in its constructor, and no path can become invalid halfway because a pond appeared on
it.

**Cost.** The player cannot react during a night (for example, refill an empty feeder).
That is intended, but it rules out some kinds of gameplay.

## 3. Persistent records, throwaway actors

**Decision.** A `HedgehogRecord` in `GameState` holds what survives between nights. An
`Actor` wraps a record for one night only. Only `GameState` is saved. All of a night's
consequences are applied in one place, `endNight()`.

**Why.** The save stays small and plain JSON. Per-night state (position, path, hunger,
claimed insect) never leaks into the save, which matters because actors and insects
reference each other. Having one function that turns a night into results makes balance
easy to find and change.

**Cost.** A night cannot be saved and resumed; reloading mid-night returns to the evening
before (see decision 9).

## 4. Fixed simulation timestep

**Decision.** The main loop advances the night in fixed steps of 1/20 s. Speed-ups run
more steps per frame instead of larger steps.

**Why.** Behaviour does not depend on the frame rate or on the speed setting: a night at 8×
or "skip to dawn" plays out by the same rules as at 1×, just faster. The same `update()`
can be driven by a plain loop in Node, which is how the season simulation works.

**Cost.** "Skip" burns CPU for a moment (capped at 4000 steps per frame). Randomness uses
`Math.random()` without a seed, so a night cannot be replayed exactly.

## 5. A tile grid with float positions, and A* without caching

**Decision.** The garden is a 32 × 20 tile grid. Hedgehogs and insects have float positions
in tile units. Paths are found with 8-directional A* on the grid, computed fresh for every
decision.

**Why.** A grid matches how the player builds and makes walk costs per item trivial.
640 tiles and a few hedgehogs are too small for a navmesh, flow fields or path caching to
pay off. Float positions with smooth turning keep movement from looking grid-locked.

**Cost.** Paths follow tile centres and can look slightly angular. A much larger garden or
many more hedgehogs would need a cheaper approach.

## 6. A priority-list state machine for the AI

**Decision.** Each hedgehog runs a simple state machine. When idle, `decide()` walks a
fixed priority list (dawn, thirst, insects, feeder, wander) and takes the first option that
works.

**Why.** It is easy to read, easy to explain in a diagram, and enough for two needs and a
handful of targets. It also makes the intended behaviour explicit: insects come before
feeders, so habitat matters more than handouts. Re-thinking about once a second while
walking lets hedgehogs pick up insects on the way without full re-planning every step.

**Cost.** Behaviour is predictable and thresholds are hard-coded. Richer behaviour (fear,
social interaction, weighing several needs at once) would call for a utility-based AI.

## 7. Items are data

**Decision.** An item's behaviour is defined only by its properties in `ITEMS`
(`insects`, `cover`, `nest`, `water`, `food`, `walkCost`, `walkable`, `onFence`). The AI,
the insect spawner and the attractiveness score read these properties instead of checking for a
specific item type. The few exceptions are named in the code, such as litters, which need a hedgehog house.

**Why.** Adding or rebalancing an item is a table edit plus a drawing function; the
simulation picks it up automatically. The table also documents the game design in one
place.

**Cost.** An item with truly unique behaviour would need a new property or special code. The pond
ramp is such a case: it lies on a pond, so it is not an item of its own (decision 14).

## 8. The simulation is language-free

**Decision.** Simulation and game logic never produce text. They return codes
(`PlaceReason`, `ActorState`) or `Msg` objects (a key plus ids and numbers). Only UI
code calls `tr()`. The log is saved as `Msg` objects. Dictionaries are typed
against the English one, and grammar is handled with functions in each language.

**Why.** Switching the language translates everything, including the saved log. A missing
or wrongly shaped text is a compile error. German needs gender and case ("im Laubhaufen",
"in der Wasserschale"), which fixed strings with placeholders cannot express. The
simulation stays testable in Node without any dictionary.

**Cost.** Each new log message needs a key in `LogMessages` and a function in every
language. Hedgehog names are kept once given, so a hedgehog named in English keeps its
English name after a switch to German.

The language preference is stored outside `GameState` because it belongs to the player,
not to one garden.

## 9. Save to `localStorage`, by day only

**Decision.** `GameState` is saved as JSON in `localStorage` after every change by day and
after every night. The save has a `version` field; `parseGame()` accepts only the current
version.

**Why.** No server and no account are needed. Saving only between nights follows from
decision 3: there is no night state to save.

**Cost.** Progress is tied to one browser, unless the player exports it (decision 16). A change to the shape of `GameState`, `Tile` or
`HedgehogRecord` needs a migration in `parseGame()` or a version bump, which resets old
saves.

## 10. Cache the static tiles

**Decision.** The renderer draws the garden once into an offscreen canvas and only redraws it
when `renderer.dirty` is set. A second canvas adds the food, the parked mowers and the night, and is redrawn only when one of
these changes. Moving things are drawn on top every frame.
Ambient animals (fireflies, butterflies) are also drawn every frame, as pure decoration whose
position is a function of time: they have no state, are not simulated and are not saved.

**Why.** Tiles are drawn with many small shapes; redrawing 640 of them every frame would be
wasteful, and they only change by day. The night is a gradient over the whole garden: without a graphics
card, drawing it anew for every frame halved the frame rate.

**Cost.** Any code that changes the garden must remember to set `renderer.dirty = true`.
Anything inside the cache can't move, so the grass doesn't sway. Ambient animals look alive
but don't react to anything; animals that should matter to hedgehogs belong in the
simulation.

## 11. Gentle failure

**Decision.** Nothing dies. A hedgehog too light for hibernation goes to a rescue centre
and leaves the game; a resident whose nest is removed becomes a visitor again.
One that has an accident is rescued and returns after a month.

**Why.** The game is meant to be cozy. The player should care about the outcome without
being punished harshly.

**Cost.** Stakes are low. The challenge comes from the weight goal, especially for
hoglets, rather than from losing.

## 12. Unit tests plus seeded season runs

**Decision.** Vitest (dev dependency only) runs unit tests for the pure rules (placement,
pathfinding, `endNight()`, save/load) and a smoke test that plays seeded seasons in a bare
and a stocked garden. `npm run sim` prints the same seasons as a balance report. Visuals
are still checked with headless browser screenshots (see the skill [check-visuals](../.claude/skills/check-visuals/SKILL.md)).

**Why.** The rules in `endNight()` have many branches that a season run hits only by
chance; unit tests pin them down. Balance and behaviour are still best judged from whole
seasons, so the season runner is shared between the guard test and the report.
Randomness is made repeatable by replacing `Math.random` in tests, not by passing an RNG
through the game code, which keeps the code unchanged.

**Cost.** The season guard depends on balance numbers and must be updated when balance is
changed on purpose. Replacing a global is less explicit than an injected RNG.

## 13. Insect populations: one number per habitat item

**Decision.** Each placed habitat item stores one number, its insect population. It limits how
many insects surface at night, drops by one for each insect eaten, and grows back logistically
each morning. The lawn keeps a constant trickle, new items start a third full, and winter
refills everything. The number of visitors does not depend on the populations.

**Why.** It is the model's first feedback loop: hedgehogs share a limited food supply, so more
habitat makes the garden robust. One number per tile fits the existing save and tile grid, and
the night still changes no saved populations: `endNight()` applies them (decision 3). Starting a
third full teaches that habitat needs time, and keeps replacing an item from refilling it.

**Cost.** Two more constants to balance. Replacing an item that is less than a third full still
saves a few nights of regrowth, for about half its price; that is accepted, as few tiles get
that low. The lawn, about a third of the insects eaten in a stocked garden, stays outside the
loop. Hedgehogs don't avoid a garden with few insects; letting visitor numbers react would be a
second loop, and two loops with a delay can swing.

## 14. Pond ramps: a flag on the tile, and safety computed on demand

**Decision.** A ramp is a flag on a pond tile (`Tile.fixed`, since then shared by all dangers), not an item type. One ramp makes the
whole connected pond safe; this is searched for when needed and never stored. A rescue costs the
player coins in the morning and the hedgehog three nights. Hedgehogs don't avoid unsafe ponds.

**Why.** A tile has one type, and a ramp needs the pond under it. Computing safety means that joining
and splitting ponds can't leave a wrong value behind; the grid is small enough. The coins make the
lesson visible, since prevention is far cheaper than rescue, without a hedgehog dying (decision 11).
Preventing the danger is the player's job, as in a real garden. A mother's hoglets are
rescued too, and the search and its price show that this takes effort. In nature the bigger ones would
manage alone, but leaving one behind felt like losing it, so the family stays together.

**Cost.** The UI needs a few helpers, because a ramp's price and placement rule are not in `ITEMS`. A
player without coins loses little. For the hedgehogs a rescue is mild: they keep their weight, and the
centre feeds those that winter there. It is the coins that suffer, about a fifth of a season's income in the
stocked garden.

## 15. Weight: a loss that grows with weight, instead of a cap

**Decision.** A night costs a hedgehog weight according to its size and the temperature
(`nightlyLoss()`), instead of a fixed amount. This year's young have their own winter goal and burn more
above 500 g. The goal itself is computed (decision 24).

**Why.** With a fixed loss, a well-fed hedgehog gains the same every night and ends at the maximum
weight. With a loss that grows with weight, it levels off by itself, at a weight that shows how good the
garden is. The formula follows nature, so the temperature could be added without another rule.

**Cost.** Weights are harder to predict than with a fixed number per night. The formula alone let some
early-born young reach over 800 g, so they need the extra cost, which is tuned and not measured. The big
appetite of autumn is not modelled: residents are heaviest in September.

## 16. Several gardens that save themselves, instead of save slots

**Decision.** The player has a list of gardens. Each saves itself after every change, and a copy
(*Duplicate*) serves as a snapshot. Export writes one garden to a file; import adds a garden and never
replaces one. Opening a garden during a night loses the night.

**Why.** The game has always saved by itself, so a separate "save" and "load" would add a second way to
lose progress. Nothing but *Delete* removes a garden. The old save stays under its key as garden 1, so no
conversion can fail. Losing the night follows from decision 3, and is useful for testing: the same
evening can be played again.

**Cost.** A snapshot must be made before trying something, not after. A file can come from anybody, so an
import needs a check that has to follow every change of the data's shape (`isSound()` in `saves.ts`).

## 17. Families kept together by a leash, and milk to make up for it

**Decision.** A small hoglet decides like any hedgehog, but only among goals near its mother. The distance
grows with its weight, and from 350 g on it goes out alone. Below 300 g it gains a fixed amount of milk.

**Why.** One limit on the existing AI gives a loose group without a second AI for families, and nothing has
to be saved. Two rules make it look like a swarm with a leader, as in videos of real families: the young set
off when she does, and prefer spots near each other. Full flocking (matching speed and direction) would be
more code, and suits birds better than animals that stop to sniff. A family searches one small area, though: without any help only about one in ten young reached
500 g. Looser leashes and a mother who leaves insects to them brought that to half at most, and left her
almost nothing. Milk is what nature does, and following until 450 g needed much more of it.

**Cost.** The amount of milk is tuned, not measured. More milk also makes them grow faster, so they walk with
their mother for fewer nights.

## 18. Passing animals stay outside the simulation

**Decision.** Animals such as the cat and the blackbird live in modules of their own, `guests.ts` and `guest.ts`. They also run by day, are not
saved, and hedgehogs don't notice them. Cats do notice hedgehogs, and many avoid them, as in real gardens.

**Why.** `Night` exists only at night and relies on a garden that doesn't change; a cat also comes while the player
builds. Kept apart, it can't shift the balance or break old saves. Unlike butterflies it can't be a
function of time, because it has to walk around ponds and react to building.

**Cost.** Bold cats and hedgehogs may walk through each other. In nature a cat would also empty the feeding places. That would
need a part in `night.ts`, since food and hedgehogs are simulated there.

## 19. Sounds are computed as samples

**Decision.** Every sound is an array of numbers that a plain function computes when it is first needed
(`synth.ts`). Web Audio only plays these arrays. There are no recordings and no library.

**Why.** It is the idea of the hedgehog sprites, applied to sound: no files, no licences. The functions run in Node, so tests
check loudness, clipping and loop seams. A recording could replace a single sound without changing `sound.ts`. The
alternative, the browser's own oscillators and filters running live, needs less memory but can't be tested that way.

**Cost.** A few megabytes of memory while the sound is on, and a filter of our own. Whether a sound is pleasant still needs
ears: the test page `/sounds.html` is for that.

**Rain** is noise that works, because it was fitted to a real recording by measuring both: the share of each band of pitches, and how far
the drops stand out. The first version was all clicks and hardly any hiss, and sounded wrong. The loop plays left and right, half a loop apart.

**Left out.** Hedgehogs and wind. Every computed version sounded strange or annoying, also one modelled on
a real recording. What works are the clear tones of the crickets and the blackbird. The rest needs recordings; see the roadmap.

## 20. Weather as three kinds, known the day before

**Decision.** A night is mild, rainy or dry. The kind is drawn in the morning together with the temperature, saved and shown at once. It
acts through one factor per kind of prey, and through how fast thirst rises.

**Why.** The player can only build by day, so weather that comes as a surprise would be bad luck instead of a decision. A factor per kind
of prey needs no rule per item: a tile suffers or gains by what lives in it. Leaving early shows on the screen what a loss
of some grams would hide.

**Cost.** Leaving early costs coins, but in a garden with good habitat hardly any weight: those that leave have mostly eaten by then, and those that
stay lose time at the water. That is why thirst now lasts and does harm (decision 24). There is no soil moisture, so the first dry night is as dry as the last.

## 21. Many visitors, but few at a time

**Decision.** Each hedgehog stays for a part of the night, residents too, and finds some food elsewhere for the rest. Grown ones
avoid each other. They quarrel mostly at feeders, now and then also elsewhere, and nobody is hurt.

**Why.** About eleven were out at once in a stocked garden, and passed within a tile of each other about 36 times a night. Real hedgehogs are
solitary. Fewer visitors would be simpler, but it is fun to know many. The time elsewhere is only a number per night,
since nothing outside the garden is simulated. A quarrel shows the drawback of feeding, without a rule that
forbids it: natural food is spread over the garden, a bowl draws everyone to one place. The morning report therefore recommends
feeders far apart and, above all, natural food. In the game only the feeders lower the number of quarrels at the bowl; habitat makes the hedgehogs
heavier.

**Cost.** Several values had to follow: insects breed half as fast, since less is hunted; thirst rises faster on dry nights, or nobody would notice
them; a meal takes longer, or two would hardly ever meet there. Hedgehogs also have fewer accidents, because they are
here for a shorter time. With less time in the garden, food from elsewhere counts for more: if the player builds nothing, about three
first seasons in ten end with no hedgehog ready for winter, or two in ten once the dangers are fixed. Before it was about one in ten. That is
accepted: building should matter. With the winter goals of decision 24 it became about half of them, or a third with the
dangers fixed, on purpose: in a bare garden only about one hedgehog in five gets through.

## 22. Dangers are discovered, and the first accident is free

**Decision.** The game says that there are dangers and how many are dealt with, but not which. The first night with an accident at each
kind of danger costs no coins. Only `knownAccidents` is saved for this. The count, the plaque and the reward for a safe house are computed.

**Why.** At first the log listed all dangers, because an accident cost a quarter of the first coins. So the start was a list to work off. With a
free first accident the traps are for the hedgehogs only, and the night itself explains them, without staging anything. The reward needs no
memory, since what is dealt with around the house can't come back.

**Cost.** The count shows what is dealt with, not what was found. Players who don't look around will have a hedgehog away for a month that a
warning would have spared. The pond is free the first time too, though its tooltip warns: one rule for all is easier to understand.

## 23. Illness: two loads with a tipping point, and poison

**Decision.** Two numbers per hedgehog, worms and germs, and one per tile for the dirt. Rat poison is a third, either 0 or 1. How ill a hedgehog is, where it lies by day and why it is at the
rescue centre are computed from them. The defence is weakest at high loads, so a load either settles unnoticed or runs away.

**Why.** Real hedgehogs all have parasites, and it is late when it shows. A load that only rises with the food would make all of them a little ill at
the same time. With the tipping point most stay well and a few fall ill, for reasons the player can see and change. One number would have been simpler, but
worms need slugs or other prey in between and can't be caught at a bowl. Two causes with different signs let the player find out what to do.
An own infection of the garden's slugs by droppings was left out: hedgehogs roam through many gardens.

Rat poison is an illness and not an accident, because it shows only days later: the drone would come at once and hide what makes it so treacherous. It has no
degrees, since nobody has measured how much a hedgehog survives. It uses all that illness has already: lying in the garden by day, the call, the rescue centre.

**Cost.** All figures are tuning. A sick hedgehog that the rescue centre feeds up is ready for the winter, so in a bare garden an illness can even save one that
would have been too light. That fits a rescue centre, and it brings no coins while it is away.

That hedgehogs get well by themselves is an assumption: [no study](hedgehog-facts.md#evidence-for-disputed-claims) follows ill ones without treatment. In the game a light cough mostly
passes, a heavy one never did. In 50 measured seasons, 87 of 124 worm loads that peaked between 0.5 and 0.65 fell below 0.5 again before winter, and none of the 108 that went higher. A
weaker defence above 0.65 was tried and left out, because the tipping point does the same already.

## 24. Age and build are saved, the goal is computed, and only thirst has a memory

**Decision.** Each hedgehog has an age in winters and a build, and its winter goal follows from both. Thirst is saved over dry nights, hunger is not. Males and females
have the same goal, but grown males burn more in June and July. The list shows bars that are full when all is well, instead of percentages of need.

**Why.** The same weight can be fine for a small hedgehog and too little for a large one, so the goal belongs to the animal. The young are an exception: rescue centres go by 500 g for
all of them. A long hunger already shows in the weight, so saving it too would count it twice; a long thirst showed nowhere. A difference in weight between the sexes would have
been easy to add, but the best figures we found show none; what differs is the course of the year. "Thirst 20 %" could be read as nearly dry or as hardly thirsty; a full
bar and a word can't.

**Cost.** In the code hunger and thirst still grow with the need, so code and picture run in opposite directions; `needsHtml()` is the only place that turns them round.
Large hedgehogs are harder to get through the winter. The ages of newcomers, the spread of the builds and what thirst costs are tuning.

## 25. Two views of one garden: flat and in three dimensions

**Decision.** Both views stay. The flat one is the default and sets the pace: new things are drawn
there first, and the 3D view may show a plain stand-in for a while. A button in the header changes
between them at any time, and Three.js is only loaded when the player wants it.

**Why.** Each has its charm. The flat view is finished, fast, and runs without WebGL; the 3D view
can grow beside it without hurry. Rules, simulation, texts, tooltips and input exist only once:
both are a `GardenView` and only look at the simulation.

**Cost.** Every new object, animal and kind of weather needs a drawing and a model. Three.js is larger
than the rest of the game, so the first change takes a moment.

**Wind in the 3D view.** Shrubs, hedges and trees only lean slowly in a gust and rise again, and between gusts it is calm.
Tried and dropped: when whole shrubs swung they looked like jelly, and when each leaf moved, like creatures. Grass and
flowers stand still. Up to about one and a half times the strength of now looked good, five times was too much.

## 26. Static analysis with oxlint, formatting with oxfmt

**Decision.** `npm run lint` runs oxlint, also in CI before anything is published. The rules in `.oxlintrc.json` look for mistakes,
imports against the layers, network requests, and functions with more than 25 branches. For files that have been made readable the limit is 12, and no `? :` stands inside another. oxfmt decides how
the code is laid out, and lint fails if a file isn't formatted. The only rule about style is one declaration per statement.

**Why.** ESLint can't check types here: typescript-eslint doesn't support TypeScript 7 yet. oxlint does, and is fast on a Raspberry Pi.
Biome does both jobs with one tool and came close, but its rules for promises are still on trial. The formatter is there because the
code had become too dense to read.

**Cost.** The formatter hides who last changed a line: `git blame -w -C` or `--ignore-rev` helps.

---

## Known limitations

Trade-offs that follow from the decisions above and may be worth revisiting:

- Nights in the game are not reproducible, since randomness is not seeded (decision 4).
  Tests and `npm run sim` get repeatable runs by replacing `Math.random` (decision 12).
- "Nearest" water, feeder or hole is the straight-line distance, not the path length; a
  target behind an obstacle may be chosen over a closer reachable one.
- Reloading during a night loses that night (decisions 3 and 9).
- `parseGame()` only checks the version, not the shape of the data. Only imported files are checked
  completely (decision 16).
- Two tabs with the same garden open overwrite each other's changes.

## Compared with nature

Where the rules of the game follow real hedgehogs and where they leave them, as of December 2026. Numbers in brackets
point to the sources in [hedgehog-facts.md](hedgehog-facts.md#sources), which holds the facts themselves.

| Topic | In the game | In nature |
| --- | --- | --- |
| Hibernation weight | 500 g for young born this year; about 640–860 g in the second autumn and 810–1,090 g later, depending on the build | 500–600 g fits the young; healthy adults should weigh well over 1 kg [2]. The average in London in autumn was 952 g [61] |
| Age and build | Newcomers are 1 to 7 years old, half of them 1. Nobody dies of old age. The build differs by up to 15 % and is half the mother's | Most die young, the oldest reached 16 [6]. Body size differs; how much of it is inherited is an assumption |
| Males and females | Same weights, but grown males burn 15 % more in June and July | Hardly any difference on average [61]; males are lightest in June and July [27]. The 15 % is tuning |
| Weight | New hedgehogs about 320–710 g in their second year, older ones up to 1,070 g, at most 1,500 g; most adults 800–1,150 g in November in a stocked garden, young rarely over 650 g | Fits. New ones are like one-year-olds and thin animals in spring; a well-fed adult weighs 900–1,500 g |
| Weight over the year | Residents are heaviest in September | Heaviest just before hibernation: in autumn they eat much more, which the game leaves out |
| New hedgehogs in autumn | From September on, all of them were born this year | Fits light ones: late-born young are short of time before winter [2]. In nature adults turn up too |
| Winter | Costs a quarter of the weight | About 14–40 % |
| Waking up in winter | A fright on New Year's Eve costs nothing extra: the winter is only a show | Waking up costs reserves; we found [no study](hedgehog-facts.md#evidence-for-disputed-claims) on fireworks, so the game says that they "can" wake hedgehogs |
| Night temperature | 14 °C in July to 2 °C in November on average, each night up to 4 °C warmer or colder | Fits the average minimums in Lower Bavaria ([Fürstenzell](https://en.wikipedia.org/wiki/F%C3%BCrstenzell)); real nights vary more |
| Rain and drought | Rain brings 2.5 times as many worms and slugs, a dry night hides nine in ten. Dry spells last 2 to 4 game nights | The direction fits [51] [52]; the numbers are tuning. We found no good study of how rain changes what hedgehogs do, so the game has no rule for it. In heavy rain they probably shelter; a night here lasts two minutes and shows the breaks between showers |
| Thirst | Without water in the garden, hedgehogs leave early on dry nights. The thirst lasts, costs up to 8 % of the weight per night and weakens the defence against illness; the figures are tuning | Drought is reported to leave them short of water and food [54] |
| Cold nights | A tenth fewer insects per °C below the month's average | Ground beetles are less active when it is cold [53]; the figure is tuning |
| Litters | June to September, about 70 % of the young from August on; 2–4 young | Months fit Germany, where it is about 80 %; 4–5 young on average |
| Place of birth | Only in a hedgehog house | Any good, undisturbed nest |
| Hoglets leave | At 450 g | At 6 weeks, about 300 g |
| Mother and young | She nurses them up to 300 g. They forage with her from their first night up to 350 g, which takes about 3 game nights, then alone. A litter appears at 120–160 g; the weeks before are left out. If the mother is rescued, they are all fetched too | She nurses them for about 6 weeks, up to about 300 g, and takes them foraging for the last 10 days or so. After that they manage alone |
| Living alone | Grown ones avoid each other, and each stays for a part of the night. About 4 are out at once in a stocked garden | They avoid each other too [55]. We found no figures on how many visit a garden, and how long they stay |
| Quarrels | In 55 % of the meetings at a feeder, and about every second night somewhere else in a stocked garden, whatever the sex. The heavier one wins more often. They pull up their spines and roll up more slowly than in nature, so that one can see it | 55 % fits a study of videos from feeding places [56]. Males are the aggressive ones [57]. That weight helps is an assumption |
| Father | Not modelled | Right: he takes no part |
| Prey | Worms, beetles, caterpillars, slugs, woodlice, earwigs | Mostly fits. Woodlice are rarely eaten; millipedes are common prey and missing. Slugs are eaten by most, amount uncertain |
| Fence hole | 13 cm | Fits |
| Pond | Only safe with a ramp. A hedgehog that falls in is always rescued | Only safe with a way out; without one it drowns |
| Light well, cellar stairs | A trap for those that walk past, until a grille or bricks make them safe | Fits: a hedgehog can't leave them by itself [5] |
| Robotic mower | Runs at night until it has a timer. Hurts about four in five hedgehogs that it touches, never small hoglets, and all recover | It has to touch a hedgehog to react, and none of the tested models noticed young under 200 g [19]. Sparing these is a cozy exception; the four in five is tuning, not a measured figure |
| Slug pellets | Kill all insects around them, but harm no hedgehog | They kill prey; the evidence for poisoning is weak [30]. How fast the insects die in the game is tuning |
| Snap trap | Catches half of those that step beside it, once a night, never small hoglets. All recover | Injuries are well reported, figures are missing [67] [71] [72]. Some are maimed or have to be put to sleep. The half is tuning |
| Rat poison | Only those under 600 g get into the bait box. It shows the next day, which stands for about ten. All recover at the rescue centre | Holes of 4 cm let young ones in [65]. The game goes by weight alone, so that thin grown ones fit in too, most often yearlings in spring: that is an assumption, and the 600 g are tuning. Hedgehogs were also seen opening boxes [66], and they eat poisoned prey [30]: both are left out. Bleeding after 3–7 days fits [68]. Rescue centres report that help mostly comes too late [73], so recovery is a cozy exception |
| Worms | From slugs and earthworms, the same share in every garden; a thin hedgehog fights them off badly | Lungworms need slugs or snails in between, hairworms can also come with earthworms or directly from droppings [22] [23]. Most hedgehogs have some [16] [37]. That fewer insects mean more worms is plausible, but not measured [25] |
| Germs at feeders | Only dirty feeders pass them on, after two or three nights with many guests. The soil recovers in some nights | Coccidia and others spread through droppings [23] [37]. In Norway 71 % carried salmonella near feeding places, 25 % elsewhere [24]. For coccidia we found no such study, nor one on whether hedgehogs avoid droppings |
| Course of an illness | Cough or green droppings, then out by day. All recover at the rescue centre | Fits the signs: worms in the lungs cause a cough [22], and slimy, dark green droppings are a warning sign [58]. That ill ones walk more slowly is an assumption, and so is that light cases recover by themselves: [nobody has studied it](hedgehog-facts.md#evidence-for-disputed-claims). In nature many die |
| Skin parasites, ringworm, other illnesses | None | Common |
| Other dangers, such as traffic | None | Major causes of death |
