# Algorithms

Balance values are named here by their constant, so that the text stays correct when they change. The constants are at the top of
`night.ts`, `night-setup.ts` (who comes and when), `night-insects.ts`, `family.ts`, `search-drone.ts`, `game.ts` (also the coins), `calendar.ts`, `insect-population.ts`, `season-end.ts` (also the bonus), `illness.ts` and `hedgehog.ts`, those of the items in `garden.ts` (`ITEMS` and below it).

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
becomes a habitat tile, weighted by that value and by how active its kinds of prey are tonight (see below). Plain grass has a very small weight, so even
a bare garden has the occasional worm; compost and logs have the highest.

**Populations.** Every habitat item has a population, saved in `Tile.insects`. Its capacity is
the item's `insects` value × `INSECTS_PER_UNIT` (`insectCapacity()` in `garden.ts`). A new item
starts at `NEW_HABITAT_FILL` of its capacity. The lawn has no population: its trickle of worms
is constant. During the night, a habitat tile's weight is

```
weight = insects value × mean activity of its kinds × population / capacity        (lawn: without the last factor)
```

so a half-empty log pile sends up half as many insects. `NightInsects` works on its own copy of the
counts: eating an insect lowers its home tile's count at once and is noted in `night.eaten`. An
insect that hides again is not lost. The population is a soft limit: on a nearly empty tile,
insects already on the surface can all be eaten even if they are more than the count, which then
stays at zero. This is rare (well under 1 % of the insects eaten). The saved populations change
only in the morning (see [Insects grow back](#morning-endnight)).

**Spawn rate.** Each update adds `habitatTotal × INSECT_RATE × dt` to an
accumulator (`habitatTotal` is the sum of the weights, updated whenever an insect is eaten); every whole unit spawns one insect. The accumulator lets the rate be a
fraction of an insect per step.

**Activity.** `preyActivity()` in `calendar.ts` gives a factor for each kind of prey, and `Night` gets the result:

```
activity = INSECT_SEASON[month] × weather factor × (1 − cold × °C below the month's average)
```

- **Month:** few insects in April and November, most in midsummer.
- **Weather:** worms and slugs need a wet ground (`MOIST_PREY`): rain brings them up in numbers, and in a dry night nearly all stay
  hidden (`MOIST_ACTIVITY`). The other kinds change little (`OTHER_ACTIVITY`).
- **Cold:** counts only against the month's average, since `INSECT_SEASON` already has the seasons in it. Worms and slugs hardly
  mind (`COLD_MOIST`), the others do (`COLD_OTHER`). A warm night brings nothing extra.

The lawn has only worms, so a bare garden lives on them and suffers most when it is dry.

**Where.** The tile is drawn by weighted random choice (roulette wheel) over the habitat
weights, so a compost heap spawns far more insects than a patch of grass. The insect gets a
random position inside the tile and a kind from `PREY` for that tile type (worms or beetles in compost,
woodlice under logs, …), the active kinds more often.

**Limits.** An insect's lifetime is `INSECT_LIFE` with some random spread. At
`MAX_INSECTS` new spawns are dropped (not postponed). An insect is removed when it is eaten,
or when it is old *and not claimed*: an insect a hedgehog is walking toward stays until the
hedgehog gets there.

## Who comes tonight

`setupActors()` in `night-setup.ts` decides who appears.

**Residents** (records with a nest) always come out. Before that, any record whose nest tile no
longer exists loses its nest. Families wake up early in the night, the other residents one after
another in its first half (`RESIDENT_WAKES`). A hoglet that follows
its mother comes out within `FAMILY_DELAY` after her; see [Family walks](#family-walks).

**Visitors** enter through a random fence hole, at times spread over the first two thirds of the night (`VISITOR_ARRIVES`).
`takeTurns()` gives everyone a slot of their own, so that few are out at once. With no fence hole there are no visitors at all. Their number depends on the
garden's **attractiveness** (`attractiveness()` in `garden.ts`):

```
score = Σ over items (insects × 2 + cover + nest bonus)
      + min(cap, water items × w)  +  min(cap, food items × f)
```

Water and feeders are capped so a garden full of bowls does not beat a garden full of
habitat. The visitor count is

```
n = round((1 + score / ATTRACTIVENESS_PER_VISITOR) × random factor around 1)
n = min(n, MAX_VISITORS_PER_HOLE × (holes + 1), MAX_VISITORS)
```

so more fence holes allow more visitors, up to a fixed maximum.

The places are filled first by known hedgehogs without a nest (in random order, each with a
fixed chance of coming), then by new hedgehogs while the garden knows fewer than
`MAX_KNOWN`. From September on (`YOUNG_NEWCOMERS_FROM`), new ones count as born this year.

**How long they stay.** One garden is only a part of a hedgehog's home range. At `leaveAt` it moves on (`moveOn()`): it leaves through a
hole and is gone for the night. A resident does so too, and keeps its nest. Until dawn stay

- hoglets, and a mother with young in the garden,
- a visitor that may move into a nest, as long as there are free ones for all who wait for one (`settling`),
- everyone, if there is no way to a hole.

**Males come when a female is there.** From May to August, `leadToFemales()` lets a suitable male come while a female that lives here is out. It only moves his
time, so the number of visitors stays the same. Without it most would miss each other, since few are out at once.

## Hedgehog AI

Each actor runs a small state machine. Two needs drive it, **hunger** and **thirst**, both
between 0 and 1. 0 means content, 1 in great need; the player sees the
opposite, bars that are full when all is well (`needsHtml()`). They start at a random medium level and rise slowly every second, thirst at a rate that
depends on the weather (`THIRST_RATE`); eating and drinking lower them. The levels at which the behaviour changes (`HUNGRY`, `VERY_HUNGRY`, `THIRSTY`,
`PARCHED`) are in `hedgehog.ts`, because the words in the list change there too.

- **Hunger** starts higher the further a grown hedgehog is below its winter goal (`hungerFromWeight()`). A large one gets less full from the same food: the
  effect of a meal is divided by its `frame`. So it hunts longer and eats more. Hunger is not saved, since the weight remembers it.
- **Thirst** starts higher by what is left from last night (`HedgehogRecord.thirst`), see [Thirst in the morning](#morning-endnight).

### One update

`updateActor()` does exactly one of these per step, in this order:

1. **Waiting** to appear → do nothing until `spawnAt`, then appear (and log it).
2. **Rescued** (had an accident) → wait for the drone or be carried by it; see
   [Accidents](#accidents).
3. **Dawn** reached and not yet heading home → start going home.
4. **Busy** (eating, drinking, feeding, sniffing) → count down the timer; when it runs out,
   become `idle`.
5. **Walking** → follow the path; on arrival, handle the target (see below).
6. Otherwise → **decide** what to do next.

### Deciding

`decide()` goes through the options in priority order and takes the first that works:

| Priority | Condition | Action | State |
| --- | --- | --- | --- |
| 1 | Dawn | Go home | `toNest` / `toHole` |
| | A mother whose hoglet is far behind; a hoglet whose mother had an accident | Wait a moment | `sniff` |
| | A hoglet too far from its mother | Walk to her | `follow` |
| 2 | Thirsty and water exists | Walk to the nearest water spot | `toWater` |
| | Thirst at its limit, no water to go to | Leave the garden, or go home early | `toHole` / `toNest` |
| | A male from May to August, not too hungry, with a suitable female in reach | Follow her | `toMate` |
| 3 | Hungry | Hunt the nearest unclaimed insect within `SNIFF` tiles | `toInsect` |
| 4 | Very hungry | Walk to the nearest feeder with portions left | `toFood` |
| 5 | Always | Wander to an appealing spot nearby | `wander` |
| 6 | Nothing reachable | Stand and sniff for a moment | `sniff` |

Insects come before feeders: a hedgehog only uses a feeder when it is hungry enough and
smells nothing nearby. This keeps natural habitat more important than a bowl.

"Nearest" is the straight-line distance, not the path length. That is cheaper, and in an
open garden the difference is rarely visible. But a target behind an obstacle may be chosen over one that is quicker to reach.

**Without water.** Thirst reaches its limit before dawn only on a dry night. A hedgehog that then finds no water in the garden leaves
through a hole (`leaveThirsty()`, `Actor.leavesGarden`) and is gone for the night, also a resident, which keeps its nest. If
there is no way out, it goes to bed early, and so does a mother who has her young with her. Small hoglets never leave on their own.

**Wandering** samples a few random tiles within a square around the hedgehog and scores
each one by insects and cover, minus a little for distance, plus some noise. The hedgehog
walks to the best one. So hedgehogs drift toward habitat even when they are not hunting,
which is where new insects will appear.

**Water spots** are water dishes, and the walkable tiles next to a pond (a pond itself
cannot be entered). Holes do not count. A spot also names the pond tile a hedgehog can fall into
from there, if that pond has no ramp.

### States

```mermaid
stateDiagram-v2
    [*] --> waiting
    waiting --> idle: spawnAt reached
    idle --> toWater: thirsty
    idle --> toInsect: hungry, insect smelled
    idle --> toFood: very hungry, feeder
    idle --> wander
    idle --> sniff: nowhere to go, or waiting for the family
    idle --> follow: hoglet too far from its mother
    follow --> idle: caught up
    follow --> toInsect: insect smelled on the way
    wander --> toInsect: insect smelled on the way
    wander --> sniff: arrived
    toInsect --> eat: arrived, insect still there
    toInsect --> idle: insect gone
    toFood --> feed: arrived, portion left
    toFood --> idle: feeder empty
    toWater --> drink: arrived
    toWater --> inPond: arrived, pond without ramp, bad luck
    wander --> atBait: beside a bait box, small enough
    atBait --> idle: has eaten, timer
    wander --> trapped: beside an open pit, bad luck
    wander --> hurt: met the mower or a snap trap, bad luck
    inPond --> airlift: the drone is there
    trapped --> airlift
    hurt --> airlift
    [*] --> sick: lay ill in the garden by day
    sick --> airlift
    airlift --> gone: over the top edge
    eat --> idle: timer
    feed --> idle: timer
    drink --> idle: timer
    sniff --> idle: timer

    wander --> avoid: met another hedgehog
    toInsect --> avoid: met another hedgehog
    avoid --> wander: another way
    toFood --> quarrel: someone eats there, bad luck
    quarrel --> toFood: won
    quarrel --> avoid: lost
    quarrel --> rolledUp: lost
    rolledUp --> idle: timer

    idle --> toMate: male, smells a female
    toMate --> courting: reached her, she becomes courted
    courting --> paired: she lets him
    courting --> idle: she walks away
    paired --> idle: timer

    idle --> toNest: dawn, has or claims a nest
    idle --> toHole: dawn, visitor, or time to move on
    toNest --> sleeping: arrived
    toHole --> gone: arrived
    sleeping --> [*]
    gone --> [*]
```

The mower and the pits can end any state in which a hedgehog is out, or walks, not just `wander`. When its time is up, a hedgehog moves on before it decides anything else, also in the middle of a
walk, but not while it eats, drinks, rests or quarrels. Dawn can interrupt any
state except those after an accident, not just `idle`; the diagram shows it once to stay readable.

### Keeping apart from others

Grown hedgehogs are solitary. Hoglets neither avoid nor are avoided, and a mother with her young out doesn't give way: others do.

- **Goals.** `pickWander()` scores spots within `SHUN_REACH` of another one lower (`SHUN`), and `huntInsect()` leaves it the insects within
  `OWN_PREY`.
- **Meetings.** `keepDistance()` looks at every pair. When two come within `NOTICE`, one that has no pressing goal stops, sniffs towards the
  other and walks off roughly the opposite way (`turnAway()`, state `avoid`). One meeting counts once, until they are `NOTICE_AGAIN` apart.
- **Quarrels elsewhere.** Instead, two that meet go for each other with the probability `MEETING_QUARREL_CHANCE`, if neither is busy with
  something more important and nothing is in the way between them. Afterwards the winner goes on.
- **Seats.** Close to a bowl, `chooseSeat()` picks a place beside it, as near as possible but away from those that eat there already. So they
  don't stand on each other.
- **Quarrels at a feeder.** One that arrives at a feeder while another eats there starts a quarrel with the probability `QUARREL_CHANCE`; else they eat side
  by side. They also quarrel over an empty bowl. Small hoglets never quarrel, nor do mother and child or siblings while one of them
  still lives in the nest.

`Actor.curl` slides from 0 over 1 (spines over the face) to 2 (a ball) and back within `CURL_TIME` per step, only for the picture.

**A quarrel** (`quarrel.ts`) moves the two itself, until it is over or dawn or a mower interrupts it:

1. They go for each other, if they are not that close yet, and shove each other back and forth, head to head, with their spines pulled over their faces. Every `BOUT_TIME` the other one pushes forward, and they turn a little. The heavier
   one gains more ground.
2. One wins, with a chance of `weight² / (weight² + other weight²)`: the heavier one more often, but not always.
3. With the probability `ROLL_UP_CHANCE` the loser rolls up into a ball (`rolledUp`), and the winner pushes it away shove by shove.
   Otherwise it goes away at once.
4. The winner returns to the food. If it was eating before, it finishes that meal and takes no new portion. The loser uncurls after `UNCURL_TIME`. It shuns this feeder for `SHUN_FEEDER` seconds, but not others.

### Courtship

From May to August (`isCourtingSeason()`) males look for females (`seekMate()` in `night.ts`, `courtship.ts`).

- **Who suits whom** (`isPossiblePair()`): both grown, past their first winter and well; she has had neither a litter nor a mating this year; they are not
  parent and child, nor siblings, also with only one parent in common.
- **Seeking.** He follows the nearest such female within `SCENT` that he can get to, but those that live here first, because only they can have hoglets here. He courts each only
  once a night, and only one male courts her at a time.
- **The carousel** (`Courtship`). He circles her for `CIRCLE_TIME` and changes direction now and then, and wherever something is in his way. She keeps turning her nose to
  him. The two don't avoid each other or quarrel meanwhile. Dawn or a mower ends it.
- **The end.** With the probability `SUCCESS` she lets him, and `Night` notes it in `matings`. Otherwise she walks away, and another night brings another chance.
  Only `endNight()` writes the mating into her record (`mate`).

### Family walks

A hoglet below `INDEPENDENT_WEIGHT` follows its mother. `linkFamilies()` connects the two actors for the
night (`mother` and `young`); nothing about it is saved. Heavier hoglets still live in the nest, but go out
alone at their own time.

**The leash.** `leash(weight)` is the distance a hoglet strays from her. It grows in a straight line from
`LEASH_NEWBORN` to `LEASH_GROWN`. It works in three ways:

- Within the leash a hoglet decides like any hedgehog, but `reach()` allows only insects, water, feeders and
  wandering goals that lie within the leash around its mother. So the family spreads out loosely.
- Wandering goals score higher the closer they are to the mother and the siblings (`FAMILY_PULL`), so the
  young stay together like a small swarm.
- Beyond it, the hoglet walks to a tile next to her (`follow`), faster than usual, until it is within half the
  leash. The gap between the two limits stops it from switching back and forth, like the hysteresis of a
  thermostat. It eats insects it smells on the way, and gives one up only if she has moved away from it and
  the hoglet is too far behind as well.

She is the leader: while she walks, the young follow from `SET_OFF` times the leash on, so they set off
together with her. When she stops, they may spread out to the full leash.

**Keeping apart.** Paths lead through the centres of tiles, so without help hoglets with the same goal would
stand on one spot. Each hoglet of a family therefore walks through its own place in a tile (`PLACES`). In
addition, `makeRoom()` moves those that are still too close to each other or to their mother slowly apart
(`HOGLET_GAP`, `MOTHER_GAP`), slower than they walk, so it never stops anyone.

**The mother** walks at her hoglets' pace while they are out. Before she chooses a new goal, she waits for
those still in the nest or more than `WAIT_SLACK` beyond their leash.

**At a pond,** a hoglet below `INDEPENDENT_WEIGHT` can't fall in, with its mother or alone: it only drinks at
dishes and at ponds with a ramp. Pits and mowers spare it too (`isSpared()`). If the
mother has an accident, her followers wait where they are until she is out; then the search below sends them home.

**Without a nest,** because the player removed the house, mother and hoglets come in one by one as visitors.
A small hoglet joins her once both are in the garden. If there is no way to her, it is on its own that night.

### Accidents

**Is it safe?** `isSafe()` in `garden.ts` answers this for every danger that can be made safe (`FixableType`). It starts at one tile and
searches all tiles of the same type connected to it, up, down, left and right. They are safe as soon as one of them
is `fixed`. For a pond the fix is a ramp, which must also reach a bank: a neighbour a hedgehog can stand on. Whether a
place is safe is never stored, so the answer stays right when ponds are joined, split or extended around their ramp. A
drinking spot that touches both a safe and an unsafe pond counts as safe.

**At a pond.** On arrival at an unsafe spot, the hedgehog falls in with the probability `FALL_CHANCE`
instead of drinking. The random number is drawn only there, so a garden with ramps plays exactly
as if falling did not exist.

**At a light well or stairs.** Nobody walks onto these tiles. `pitEdges()` lists the tiles beside those that are open.
Whenever a hedgehog steps onto one of them, on whatever errand, it falls in with the probability `PIT_CHANCE`. Beside those that are safe nothing happens, but the first one
that passes in a night is worth a message (`passedSafely`), without a random number.

**At a snap trap or bait box.** Nobody walks onto these either. `baitEdges()` lists the tiles beside them, and `passBait()` runs like the check for pits. Nothing makes them
safe (`ClearableType`); the player takes them away. The trap catches with `TRAP_CHANCE`, and then stays shut for the night. From the box only a hedgehog under
`FITS_IN_BOX` eats, with `BAIT_CHANCE`, once a night and not on its way home. It walks up to the box in the state `atBait`, eats for `BAIT_TIME` and then goes on as before: the poison isn't an accident but an [illness](#illness).

**The mower** (`mower.ts`) drives straight on until something that isn't lawn is in its way, then in a random free
direction. It only notices a hedgehog when it touches it (`MOWER_REACH`), as in the tests with real mowers. It hurts it
with the probability `MOWER_CHANCE`; otherwise the hedgehog stops for a moment and drops its goal. Either way the
mower turns away. One meeting counts once, until they are `MOWER_CLEAR` apart. Mowers with a timer don't exist for
the night, so they use no random numbers either. By day all mowers run (`DayMowers`), outside the simulation.

**The rescue.** `callDrone()` is the same for all of them. The simulation has no drone, only a flight time: the
distance from beyond the top edge at `DRONE_SPEED`, plus `DRONE_DELAY`. While that timer runs, the hedgehog is
`inPond`, `trapped` or `hurt`; then `airlift` moves it up and out of the garden at the same speed. The
renderer computes the drone's place from the timer. `rescued` names the danger and is set at once, so a night that ends during the flight counts too.

### Searching for a mother's young

Once a rescued mother is out of the garden, `searchYoung()` looks for her hoglets, whatever
their weight. If there are any, they go back to their nest and wait there, and a `SearchDrone`
sets off. Unlike the first, this drone is an object in the simulation, because it has a route:

1. Fly to the nearest house it has not checked yet, starting from the top edge.
2. Hover over it for `SEARCH_TIME`.
3. If it is the wrong house, go on with step 1. If it is the right one, wait until all hoglets
   are in, then take them on board.
4. Carry everyone out over the top edge.

**Hoglets without a nest**, because the player removed their house, are visitors. Those in the garden
curl up where they are (`curledUp`), and after the houses the drone picks them up one by one. One that
comes in later that night makes it fly again. One that stays elsewhere that night can't be found.

It uses no random numbers. If the morning comes first, `finish()` counts the hoglets as rescued.

### Claiming insects

When a hedgehog picks an insect, it sets `insect.claimed` to itself. Other hedgehogs skip
claimed insects, so two hedgehogs never race for the same beetle. Every new decision first
releases the previous claim. If the insect is eaten by someone else anyway, the hedgehog
notices at its next re-think and gives up.

### Re-thinking on the way

A path is not followed blindly. About once a second while walking, the hedgehog checks:

- heading for an insect that is gone → stop and decide again;
- wandering and hungry → look for an insect nearby and switch to it;
- a hoglet whose mother has moved on → drop the goal and follow her; if it follows already, find a new way
  to where she is now.

### Going home and moving in

At `DAWN` (a fraction of the night length) every hedgehog heads home and walks faster:

- A **resident** walks to its nest and falls asleep there. A hoglet that follows its mother trails behind
  her, trotting to catch up, until she is in the house, and then goes in too.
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
delta = ate × BUG_GRAMS + bowls × MEAL_GRAMS + milk + elsewhere × FOOD_ON_THE_WAY − nightCost
nightCost = nightlyLoss(weight, temperature) × mating + illnessLoss + THIRST_LOSS × dehydration × weight
```

**On the way.** `elsewhere` is the share of the night, up to dawn, that a hedgehog spent outside: before it came and after it moved on. There it
finds less than one that stays away completely (`foodElsewhere()`), so that this garden still decides how heavy it gets. Hoglets, rescued
hedgehogs and those that left thirsty get nothing.

**Thirst in the morning.** After a dry night a hedgehog keeps its thirst, less a part for the time it spent elsewhere (`WATER_ELSEWHERE`). After other nights
it is 0, because there is dew, and a puddle somewhere. It is also 0 for one that drank here, because it knows where the water is, and after milk or a rescue. One that
gave up on the garden finds water late, so only a part of that relief counts (`FOUND_LATE`); a family that went to bed instead gets none. What is above `THIRSTY` counts as `dehydration()`, from 0 to 1. It costs
weight and weakens the defence against worms and germs. So a dry spell gets harder from night to night in a garden without water.

**Mating.** In June and July (`MATING_MONTHS`) grown males burn `MATING_COST` times as much, because they look for females instead of food. Courting itself costs them time to eat on top of that.

**Milk.** A hoglet below `WEANED_WEIGHT` gains `MILK_GRAMS` if its mother was there that night. The amount is
tuned, not measured: a family shares the insects of one small area, so without milk most young stay too
light for the winter.

**What a night costs.** `nightlyLoss()` in `hedgehog.ts`:

```
loss = NIGHTLY_LOSS × (weight / 1000 g)^0.75 × (35 °C − temperature) / (35 °C − 10 °C)
```

- `NIGHTLY_LOSS` is the loss of a 1,000 g hedgehog at 10 °C.
- The exponent (Kleiber's law) makes small animals lose more per gram: at 10 °C a hedgehog of 300 g loses
  12 % of its weight, one of 1,000 g 9 %.
- Heat flows out in step with the gap between body and air, like current through a resistance. A night at
  2 °C costs about 55 % more than one at 14 °C.
- For young born this year, the loss is also multiplied by `weight / GROWTH_COST_FROM` once they are
  heavier than that. This is a game rule: it keeps them below about 700 g in their first autumn.

The loss grows with weight and the food doesn't, so weight settles where both are equal. It behaves
like a first-order low-pass whose input is the food the garden offers.

**Temperature.** `GameState.temperature` is the coming night's temperature. Each morning the next one is
drawn evenly within `TEMPERATURE_SPREAD` of the month's average (`NIGHT_TEMPERATURE`). `Night` doesn't know it.

**Weather.** `drawWeather()` draws the coming night's weather after that: rain with `RAIN_CHANCE`, or with `DRY_CHANCE` the start of a dry
spell of `DRY_SPELL` nights, else a mild night. `GameState.dryNights` counts the spell down. No spell directly follows another, and
none lasts over the winter.

The weight is clamped to a minimum and maximum. Each visit earns coins, with extra coins
for a hedgehog that went home well fed, one that drank, and one that moved in. One that
left early because there was no water brings only `THIRSTY_COINS`.

**Rescued hedgehogs** gain and lose weight like the others but bring no coins. They get
`awayNights = RESCUE_NIGHTS`, or `OVERLOOKED_NIGHTS` if they lay ill in the garden (`nightsAtCentre()`). After the night's coins are added, the player pays `DRONE_COST` for
each, at most what there is. The young fetched from one nest cost one more flight together.
The first night with an accident at a danger is free, whatever the number of flights; `GameState.knownAccidents` lists the dangers that
have had theirs.

**Hedgehogs at the rescue centre** keep their weight and nest, have no litters and don't take part in
the night. `awayNights` drops by one each morning; at 0 they are back, hoglets with at least
`WEANED_WEIGHT`. A hoglet that was there already when its mother is rescued stays at least
as long as she does.

**Hedgehogs that stayed away** find `foodElsewhere()`, give or take `LUCK_ELSEWHERE`, and pay for the night like
the others. The food is what the hedgehog burns at 10 °C a little below its winter goal (`FOOD_FOR`), so its weight drifts towards that. Large
ones find more (`foraging()`), this year's young as much as an average one in its second year, which is more than their goal needs. So few of the others reach their goal without a good garden, least of all in the cold of October and November.
A hedgehog that visits a good garden gains clearly more, so habitat pays off.

**Hoglets grow up.** A hoglet that reaches `ADULT_WEIGHT` becomes an adult and leaves its
mother's nest. It is now a visitor and may move into a free nest of its own later.

**Litters.** Each female that has survived a winter, has not had a litter this year, lives in a hedgehog house
isn't `sick`, and weighs at least `MOTHER_SHAPE` of her winter goal has a chance per night of having hoglets, if she mated at least
`PREGNANCY_NIGHTS` ago this year. `LITTER_CHANCE` sets it per month: small in June and July, high in August and September.
She loses some weight; the hoglets are new records with a low weight, placed in her nest. Their father is the male she mated with, so every
hoglet born here has two known parents. `expectedFather()` finds him also if he has left.

**Character.** Each of the two traits comes from a parent with the probability `INHERITED`, else by chance, and some never go together (`character.ts`). The quirk is
always by chance. Nothing in the simulation reads them. Both are saved as numbers, and `parseGame()` draws new ones for numbers it doesn't know.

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

**Near slug pellets** (`poisonedTiles()`, within `PELLET_REACH`) there is no growth. Instead `PELLET_LOSS` of the insects
die every night, and the winter doesn't refill these tiles. In the morning after which a population there has fallen below `FEW_INSECTS`
of its capacity, the report hints that something nearby kills them (`insectsDying`).

**Illness.** `spreadIllness()` in `illness.ts` gives everyone who isn't at the rescue centre new loads; see [Illness](#illness). It runs after
the weights, because they decide how well a hedgehog defends itself.

**Quarrels.** From `MANY_QUARRELS` in one night on, the report recommends feeders far apart and, above all, natural food. Only those at feeders count.

**Season end.** After `SEASON_NIGHTS` nights (end of November), `endSeason()` checks every
hedgehog against its own `hibernationWeight()`. It is computed from two saved numbers, the age `winters` and the build `frame`:

| `winters` | Goal |
| --- | --- |
| 0, born this year | 500 g, whatever the build |
| 1 | 750 g × `frame` |
| 2 and more | 950 g × `frame` |

`frame` is 1 for an average hedgehog, and at most `FRAME_SPREAD` more or less. Hoglets get half of it from the average of their parents. The goal is also the measure for the
defence against illness, for litters and for the hunger at dusk. What happens then:

- heavy enough → hibernates and returns next year (a coin bonus each), lighter by `WINTER_LOSS`. One that is
  at the rescue centre is fed there and loses nothing;
- too light but at the rescue centre already, or `sick` on this last morning, however heavy → is cared for there over the winter and returns with
  at least its `hibernationWeight()`, without a bonus. A hoglet returns as an adult without a nest;
- otherwise too light → goes to a rescue centre for good: it moves to `former`, for the album and the family tree.

Then everyone is a year older (`winters`), thirst, the litter flags, matings and stays at the rescue centre are reset, all
insect populations are refilled (nothing hunts them over the winter), and the next year begins.

## Illness

Rules and constants are in `illness.ts`. Each hedgehog carries two loads from 0 to 1, saved in its record, and `poison`, which is 0 or 1. No figure here has been
measured; see [Compared with nature](compared-with-nature.md).

| | `worms` | `germs` |
| --- | --- | --- |
| Caught from | Each worm and slug eaten (`WORMS_PER_PREY`) | Each meal at a dirty feeder (`GERMS_PER_MEAL`) |
| In other gardens, for a whole night | `WORMS_ELSEWHERE` | `GERMS_ELSEWHERE` |
| Defence | `WORM_DEFENCE`, slow | `GERM_DEFENCE`, fast |

**A night** changes a load `L` like this (`nextLoad()`):

```
L += caught − defence × fitness × L × (1 − L)
```

**The tipping point.** The last term is largest at `L = 1/2`, where it is `defence × fitness / 4`. A hedgehog that catches less than that per night
settles at a load below one half, and nobody notices anything. One that catches more has no balance at all: its load rises, slowly at first,
until it is ill. It is the same with one that is past one half already, unless it catches much less than before.
In 50 measured seasons, 87 of 124 worm loads that peaked between 0.5 and 0.65 fell below 0.5 again before winter, and none of the 108 that went
higher. So no extra rule has to weaken the defence of those that are badly ill.

**Fitness** is the weight divided by `hibernationWeight()`, within `FITNESS`, times a constitution that follows from the id: some hedgehogs are
hardier than others all their lives. The worst thirst takes away `THIRST_WEAKENS` of it. From `HARMLESS` on, a load costs up to `ILLNESS_LOSS` grams per night. So an ill hedgehog gets thinner,
defends itself worse and gets more ill: a second feedback loop. Hoglets are protected by their mother's milk, so their weight doesn't count. They start with
a part of her loads (`FROM_MOTHER`).

**What it means** is computed by `health()` from the heavier load and never saved:

- from `SIGNS_FROM` (one half) on `signs`: the hedgehog is slower at night (`UNWELL_SPEED`). With worms it coughs, with germs it leaves droppings
  (`Night.droppings`). The morning report mentions it once, if
  it began here;
- from `SICK_FROM` on `sick`: if it was in the garden last night, it lies there by day.

**Rat poison** has no tipping point. Whoever ate from a bait box (`Actor.ateBait`) gets `poison = 1` in the morning, which `health()` counts as `sick` at once. Only `discharge()` takes it
away, so it always needs the rescue centre.

**Dirty feeders.** `Tile.dirt` runs from 0 to 1. Each meal adds `DIRT_PER_MEAL`, more if the one that eats carries many germs, and each night
takes `DIRT_FADES` away. Up to `DIRTY` it does no harm. The dirt belongs to the tile and not to the feeder, so it stays when the feeder is moved.
The winter clears it away. `Night` only notes the meals (`night.meals`), and the dirt changes in the morning, like the insects.

**By day** `sickByDay()` computes where the sick lie: the piece of lawn next to a spot that follows from the id and the night, near the nest for a
resident. So nothing has to be saved. If the player calls the rescue centre (`callCentre()`), the hedgehog is away for `RESCUE_NIGHTS`, for free, and a mother's
hoglets go along. If not, `Night` puts it at the same place in the state `sick`, and the drone comes as after an accident, with a search for its young. That
costs `DRONE_COST`, and the stay is `OVERLOOKED_NIGHTS`.

**Back home** (`discharge()`) nobody carries poison or more than `TREATED`, and one that was ill weighs at least its `hibernationWeight()`. Those at the centre keep
their loads until then, so `health()` also tells why they are there. The winter lowers all loads to `AFTER_WINTER`.

## Winter

What the player then sees is only a show (`winter.ts`): a table of six days and nights, 60 seconds in all,
and events at fixed times. Hedgehogs run to random tiles near their nest with `findPath()`. When it gets quiet again,
each one's speed is set so that it is home within 4.5 seconds, however far it ran. Without sleepers, strangers come out from
under shrubs and leaf piles, or else through a fence hole. The drone needs the same time for every distance.
