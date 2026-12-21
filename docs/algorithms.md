# Algorithms

This document describes how the simulation works: how hedgehogs find their way, where
insects come from, how many hedgehogs visit, how a hedgehog decides what to do, and what
happens to the records in the morning. For where these parts sit in the code, see
[architecture.md](architecture.md).

Balance values (rates, thresholds, weights) are named here by their constant or function
rather than given as numbers, so this document stays correct when the balance changes. The
simulation constants are at the top of `night.ts`; the morning rules are in `endNight()` in
`game.ts`, and the capacity of habitat (`INSECTS_PER_UNIT`) is in `garden.ts`.

## Pathfinding

`findPath()` in `pathfinding.ts` is a standard A* on the tile grid. It returns the list of
tiles from the start (excluded) to the target, or `null` if the target cannot be reached.

How it is used in this game:

- **Eight directions, no corner cutting.** A hedgehog may move diagonally only if both
  orthogonal neighbours are walkable, so it never squeezes between a fence post and a pond.
- **Walk cost per tile.** Entering a tile costs its `walkCost` (× √2 for a diagonal step).
  Shrubs, logs and compost are slower to cross than grass, so paths tend to go around them
  unless the detour is long.
- **Walkable tiles.** Fences and ponds block movement; a fence hole is walkable, which is
  how hedgehogs get in and out.
- **No path caching.** Every decision runs a fresh search. With 32 × 20 = 640 tiles and at
  most a handful of hedgehogs this is cheap, and it means paths are always correct.
- **Failure is a normal outcome.** If a target is unreachable (for example water behind a
  wall of ponds), `goTo()` returns `false` and the AI falls through to its next option.

`Night.goTo()` turns the tile path into a list of tile centres (`x + 0.5`). For an insect it
replaces the last point with the insect's exact position, so the hedgehog walks right up to
it. While moving, a hedgehog's speed is divided by the walk cost of the tile it is on, and
its heading turns smoothly toward the next point.

## Insects

Insects are the hedgehogs' main food. They appear on habitat tiles, live for a while, and
disappear when eaten or when their time is up.

**Habitat.** When the night starts, every walkable tile whose item has an `insects` value
becomes a habitat tile, weighted by that value. Plain grass has a very small weight, so even
a bare garden has the occasional worm; compost and logs have the highest.

**Populations.** Every habitat item has a population, saved in `Tile.insects`. Its capacity is
the item's `insects` value × `INSECTS_PER_UNIT` (`insectCapacity()` in `garden.ts`). A new item
starts at `NEW_HABITAT_FILL` of its capacity. The lawn has no population: its trickle of worms
is constant. During the night, a habitat tile's weight is

```
weight = insects value × population / capacity        (lawn: just the insects value)
```

so a half-empty log pile sends up half as many insects. `Night` works on its own copy of the
counts: eating an insect lowers its home tile's count at once and is noted in `night.eaten`. An
insect that hides again is not lost. The population is a soft limit: on a nearly empty tile,
insects already on the surface can all be eaten even if they are more than the count, which then
stays at zero. This is rare (well under 1 % of the insects eaten). The saved populations change
only in the morning (see [Insects grow back](#morning-endnight)).

**Spawn rate.** Each update adds `habitatTotal × INSECT_RATE × insectMult × dt` to an
accumulator (`habitatTotal` is the sum of the weights, updated whenever an insect is eaten); every whole unit spawns one insect. The accumulator lets the rate be a
fraction of an insect per step. `insectMult` comes from the month (`INSECT_SEASON` in
`game.ts`): few insects in April and November, most in midsummer.

**Where.** The tile is drawn by weighted random choice (roulette wheel) over the habitat
weights, so a compost heap spawns far more insects than a patch of grass. The insect gets a
random position inside the tile and a kind from `PREY` for that tile type (worms in compost,
woodlice under logs, …). The kind is only for drawing.

**Limits.** An insect's lifetime is `INSECT_LIFE` with some random spread. At
`MAX_INSECTS` new spawns are dropped (not postponed). An insect is removed when it is eaten,
or when it is old *and not claimed*: an insect a hedgehog is walking toward stays until the
hedgehog gets there.

## Who comes tonight

`setupActors()` in the `Night` constructor decides who appears.

**Residents** (records with a nest) always come. Before that, any record whose nest tile no
longer exists loses its nest. Residents wake up in their nest early in the night.

**Visitors** enter through a random fence hole at a random time in the first part of the
night. With no fence hole there are no visitors at all. Their number depends on the
garden's **attractiveness** (`attractiveness()` in `garden.ts`):

```
score = Σ over items (insects × 2 + cover + nest bonus)
      + min(cap, water items × w)  +  min(cap, food items × f)
```

Water and feeders are capped so a garden full of bowls does not beat a garden full of
habitat. The visitor count is

```
n = round((1 + score / 12) × random factor around 1)
n = min(n, 2 + 2 × holes, 7)
```

so more fence holes allow more visitors, up to a fixed maximum.

The places are filled first by known hedgehogs without a nest (in random order, each with a
fixed chance of coming), then by new hedgehogs while the garden knows fewer than
`MAX_KNOWN`.

## Hedgehog AI

Each actor runs a small state machine. Two needs drive it, **hunger** and **thirst**, both
between 0 and 1. They start at a random medium level and rise slowly every second; eating
and drinking lower them.

### One update

`updateActor()` does exactly one of these per step, in this order:

1. **Waiting** to appear → do nothing until `spawnAt`, then appear (and log it).
2. **Dawn** reached and not yet heading home → start going home.
3. **Busy** (eating, drinking, feeding, sniffing) → count down the timer; when it runs out,
   become `idle`.
4. **Walking** → follow the path; on arrival, handle the target (see below).
5. Otherwise → **decide** what to do next.

### Deciding

`decide()` goes through the options in priority order and takes the first that works:

| Priority | Condition | Action | State |
| --- | --- | --- | --- |
| 1 | Dawn | Go home | `toNest` / `toHole` |
| 2 | Thirsty and water exists | Walk to the nearest water spot | `toWater` |
| 3 | Hungry | Hunt the nearest unclaimed insect within `SNIFF` tiles | `toInsect` |
| 4 | Very hungry | Walk to the nearest feeder with portions left | `toFood` |
| 5 | Always | Wander to an appealing spot nearby | `wander` |
| 6 | Nothing reachable | Stand and sniff for a moment | `sniff` |

Insects come before feeders: a hedgehog only uses a feeder when it is hungry enough and
smells nothing nearby. This keeps natural habitat more important than a bowl.

"Nearest" is the straight-line distance, not the path length. That is cheaper, and in an
open garden the difference is rarely visible.

**Wandering** samples a few random tiles within a square around the hedgehog and scores
each one by insects and cover, minus a little for distance, plus some noise. The hedgehog
walks to the best one. So hedgehogs drift toward habitat even when they are not hunting,
which is where new insects will appear.

**Water spots** are water dishes, and the walkable tiles next to a pond (a pond itself
cannot be entered). Holes do not count.

### States

```mermaid
stateDiagram-v2
    [*] --> waiting
    waiting --> idle: spawnAt reached
    idle --> toWater: thirsty
    idle --> toInsect: hungry, insect smelled
    idle --> toFood: very hungry, feeder
    idle --> wander
    idle --> sniff: nowhere to go
    wander --> toInsect: insect smelled on the way
    wander --> sniff: arrived
    toInsect --> eat: arrived, insect still there
    toInsect --> idle: insect gone
    toFood --> feed: arrived, portion left
    toFood --> idle: feeder empty
    toWater --> drink: arrived
    eat --> idle: timer
    feed --> idle: timer
    drink --> idle: timer
    sniff --> idle: timer

    idle --> toNest: dawn, has or claims a nest
    idle --> toHole: dawn, visitor
    toNest --> sleeping: arrived
    toHole --> gone: arrived
    sleeping --> [*]
    gone --> [*]
```

Dawn can interrupt any state, not just `idle`; the diagram shows it once to stay readable.

### Claiming insects

When a hedgehog picks an insect, it sets `insect.claimed` to itself. Other hedgehogs skip
claimed insects, so two hedgehogs never race for the same beetle. Every new decision first
releases the previous claim. If the insect is eaten by someone else anyway, the hedgehog
notices at its next re-think and gives up.

### Re-thinking on the way

A path is not followed blindly. About once a second while walking, the hedgehog checks:

- heading for an insect that is gone → stop and decide again;
- wandering and hungry → look for an insect nearby and switch to it.

### Going home and moving in

At `DAWN` (a fraction of the night length) every hedgehog heads home and walks faster:

- A **resident** walks to its nest and falls asleep there.
- A **visitor** that has been here before, is not a hoglet and is not too hungry may
  **claim a free nest**: free nests are sorted by quality (a hedgehog house beats a leaf
  pile), then by distance, and the first reachable one is taken. The claim is reserved for
  the rest of the night, so two visitors cannot pick the same nest. The record's `nest` is
  set when the hedgehog arrives.
- Any other visitor walks to the nearest fence hole and leaves.

When the night ends, `finish()` settles the stragglers: a hedgehog still on its way to a
claimed nest moves in, the rest are counted as asleep or gone.

### Feeders

Each feeder is refilled to its full number of portions when the night starts. A feeding
hedgehog takes one portion. If a feeder is empty when a hedgehog arrives, it turns back to
`idle`, and empty feeders are no longer chosen as targets.

## Morning: `endNight()`

`endNight()` in `game.ts` applies a night's results to the records. It is the only place
where a night changes weights, visits and coins.

**Hedgehogs that came.**

```
delta = ate × weight per insect + bowls × weight per meal   (× factor for hoglets)
        − nightly loss
```

The weight is clamped to a minimum and maximum. Each visit earns coins, with extra coins
for a hedgehog that went home well fed, one that drank, and one that moved in.

**Hedgehogs that stayed away** get a small random change in weight, about zero on average.
A hedgehog that visits a good garden gains clearly more, so habitat pays off.

**Hoglets grow up.** A hoglet that reaches `ADULT_WEIGHT` becomes an adult and leaves its
mother's nest. It is now a visitor and may move into a free nest of its own later.

**Litters.** In June and July, each female that is an adult, has not had a litter this
year, lives in a hedgehog house and weighs enough has a chance per night of having hoglets.
She loses some weight; the hoglets are new records with a low weight, placed in her nest.

**Insects grow back.** For each habitat item, `regrowInsects()` first takes off what was eaten
there (never below zero), then lets the rest grow:

```
population += INSECT_GROWTH × population × (1 − population / capacity)     breeding
            + INSECT_SETTLING × (capacity − population)                     moving in from next door
```

Breeding is logistic growth: slow when few insects are left, fastest at half capacity, and slow
again when the tile is nearly full. Without the second term an emptied tile would stay empty.
This is a feedback loop: many hedgehogs eat the populations down, so each finds less, and the
insects recover. In the stocked test garden the populations settle at about two thirds of
capacity.

**Season end.** After `SEASON_NIGHTS` nights (end of November), `endSeason()` checks every
hedgehog against `HIBERNATION_WEIGHT`:

- heavy enough → hibernates and returns next year (a coin bonus each);
- too light → goes to a rescue centre and is removed from the game.

Then the litter flags are reset, mothers that left are unlinked, all insect populations are
refilled (nothing hunts them over the winter), and the next year begins.
