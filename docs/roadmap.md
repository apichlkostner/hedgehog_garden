# Roadmap

## Ideas

Undecided. No order, no promise.

### Simulation

- **Lower the risk at ponds.** `FALL_CHANCE` is 25 %, so that the danger is easy to see: about 9 falls per season in a
  stocked garden without a ramp. It was about 30 before hedgehogs stayed for only a part of the night.
- **Visitors react to insects.** An eaten-out garden attracts fewer hedgehogs, which gives the
  insects a break. A second feedback loop on top of the insect populations; watch for swings.
- **Hedgehog minds.** Memory of good spots across nights; a home range. New fields in `HedgehogRecord`, read by
  the AI in `night.ts`.
- **Raking leaves.** Autumn leaves on the lawn are only drawn so far (`fallen` in `season-art.ts`). The player could rake
  them into leaf piles, free nests and habitat for a little work.
- **A winter to play.** The winter only plays by itself so far (`winter.ts`). Ideas: make nests winterproof, feed a
  hedgehog that wakes up too early, let the light hedgehogs come back from the rescue centre in spring.
- **Autumn appetite.** Hedgehogs eat much more before winter. In the game residents are heaviest in
  September and lose a little until November.
- **Rivals.** Often several males court one female, and fight over her (`courtship.ts`, `quarrel.ts`). She may walk away meanwhile. Males could also quarrel
  more often than females in general, as in nature.
- **Character that shows.** Traits are only text so far. Some could show without touching the balance: a sleepy one comes out a little later, a curious one sniffs longer.
- **Cats at the feeder.** Seen in real gardens: hedgehogs aren't afraid of cats, rather the other way round.
  Shy and bold cats exist already (`Guest.shy`). Next: a cat eats portions, a shy one only
  when no hedgehog is near, and a hedgehog may bite a bold one.
  That belongs in `night.ts` and changes the balance. What the player can do, as in reality: a feeding house with an
  entrance too small for cats, or simply more food.
- **Better sim statistics.** `npm run sim` reports averages only. Add how often a season
  goes badly, the spread between seeds, and later sweeps of one parameter over a range.
- **Bog bed.** A new item beside the pond that stays moist in a dry spell and still sends up worms and slugs, so that it matters what
  the player builds and where. The lawn around it could stay green. Making the tiles next to every pond moist instead was considered: the lawn there would
  give under 2 % more food in dry nights, and a pond with a liner hardly wets the ground.
- **Ringworm.** Spreads through quarrels, mating and old nests, so it could build on `quarrel.ts` once there is illness.
- **Search for the hoglets of a sick mother.** A female, also a visitor, can have a litter that the game doesn't mention until the young leave
   the nest. If she falls ill before that, the rescue centre says that she may be nursing. The player looks for the nest by day with the
   magnifying glass, in a few places only; whoever watched where she came from has an advantage. The centre takes young that are found for
   free. If they are not found, the drone searches the next night (`searchYoung()` in `night.ts`), also in other gardens, and costs coins if
   there are any.
   Idea: a trained search dog helps, and also finds sick hedgehogs that hide in the garden.
- **Through the logs, around the compost.** So far hedgehogs walk over both. On a branch of its own, in this order:
   - **Log pile:** they creep through the gaps between the logs, as slowly as now, and eat there. Only the drawing changes: in 3D they stay on the
     ground (`CLIMBED` in `heights.ts`) and the pile gets gaps that show; the flat view draws them under the upper logs.
   - **Compost heap:** closed and dense, so only burrowing animals get in. It becomes an obstacle, and its worms and beetles come out at its edge, on
     a free tile beside it, where the hedgehogs look for them. If it has no free tile around it, it gives no insects, and the tooltip says why. It
     must not block a fence hole, also not in old saves. Then check the balance with `npm run sim`.
   - Leaf piles stay as they are: hedgehogs nest in them.
- **Bird bath** Birds could take a bath and drink
- **Genetic inheritance** with genotype and corresponding phaenotype.

### Modes and fun

- **More to do at the start.** The player already discovers the dangers. Next: an overgrown or sterile garden to clear, where some of the mess is
  valuable habitat; dangers that arrive during the season, such as a new mower; dangers in different places in each garden;
  a choice of solutions, such as selling the mower and letting the grass grow.
- **Family tree of the garden.** The album shows only the close relatives of one hedgehog. Next: a tree for each family, with a row for each year of birth
  and small photos; those without relatives stay in the overview. A click marks the ancestors and descendants, and leads on to the page in the album.
  It is a net rather than a tree: both sexes have several mates over the years, and half-siblings may mate. Try it with a garden that is
  several years old, and on a phone. The parents are saved already. Would go well with the genetic inheritance above.
- **Game director.** Softens runs of bad luck (a milder night, an extra visitor) without
  hiding rules of the model.
- **Cozy mode.** For children: a gentler parameter set and director, less detail in the
  UI. Later, gather the tuning values into one `Rules` object, store the mode in
  `GameState` (old saves load as simulation mode) and pass it to `Night` and `endNight()`.
- **Hedgehog nursing** Hedgehog in need of help, when first treatment was done by hedgehog station, could be nursed at home in a subwindow and set free in the garden later whey they are fully recovered.

### Phones and tablets

- **Camera.** Zoom and pan the garden with two fingers, done by the game instead of the browser, which
  doesn't zoom in full screen. Only the garden grows, the tools stay in place, and the game becomes
  playable with the phone held upright (tiles are only about 11 px there). At night the view could follow
  the chosen hedgehog. Needs a camera in `render.ts` (`toTile()`, and redrawing the cached layer per zoom
  level) and two-finger gestures in `garden-input.ts`.

### Graphics

- **More for the 3D view** 
  Look at the frame rate and at both qualities on a phone.
  Just for fun, not for playing: the world seen from a hedgehog's height, with stars in the sky.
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

- **A sound for making a danger safe.** Tried and dropped: two knocks on wood, a music box, a whistle and a drop, all computed, were not pleasant.

- **Wind by day.** The day is silent now. Computed wind was annoying in every version: a low rumble sounds like a storm, regular gusts
  like a machine, bright rustling like foil, and a wave out of complete silence unnatural. Best was faint, steady air
  with a slow wave every 16 to 28 s, but still not good enough. Try a recording, or birds in the distance instead.

### Game and project
- **Full item refund** Mayb full coin refund when items are removed is better to allow experiments.
