---
name: balance
description: Change or check the game's balance, such as weights, insects, weather, litters, accidents or coins, and run seeded seasons as an experiment. Use for any change to a tuning constant or a simulation rule.
---

# Balance

The constants are at the top of `night.ts`, `night-setup.ts` (who comes and when), `night-insects.ts`, `family.ts`, `search-drone.ts`, `game.ts` (also the coins), `calendar.ts` (weather and temperature), `insect-population.ts`, `season-end.ts` (also the bonus), `illness.ts` and `hedgehog.ts`, those of the items in `garden.ts` (`ITEMS`).

Run `npm run sim -- <seeds>` before and after the change. It plays seven gardens per seed and is slow on a Raspberry Pi: 20 seeds
take over two minutes. For many seeds, write a script that plays only the gardens in question, and run a few at the same time.

## What should come out

| Figure | Target |
| --- | --- |
| Bare and stocked garden | Habitat clearly matters |
| Insects in the stocked garden, from June on | Settle at 50–75 % of capacity |
| This year's young in the stocked garden | About 90 % reach 500 g, hardly any 700 g. Only about 3 are born per season: use many seeds |
| Hedgehogs in the stocked garden, from May on | About 4 out on average, at most about 7 at once; about 5 meetings per night, 1 quarrel at the feeders and one elsewhere every second night |
| First season if nothing is built | About half end with nobody ready for winter, a third once the dangers are fixed. About one hedgehog in five is ready. Many seeds needed |
| Stocked garden without water | About 40 % fewer hedgehogs are ready for winter than with water |
| Winter goals reached in the stocked garden | By about 90 % of the young, 80 % in their second autumn and two thirds of the older ones |
| Accidents per season with all dangers open | About 6 in a new garden, about 30 in the stocked one, most by the mower, 1 and 4 by the snap trap. In a new garden one or two more eat rat poison, in the stocked one hardly any, because most are too heavy for the box. High on purpose, so that making a place safe pays off |
| Illness | Rare in the stocked garden: about 3 show signs per season and one falls ill every second or third. About 5 fall ill if nobody cleans the feeders, and one or two in a bare garden |
| Siblings in the stocked garden | Together about 98 % of the time, overlapping at most about 3 % |

`tests/season.test.ts` guards the first two. If a change shifts the numbers on purpose, update the expected values there and the
figures in `docs/` that depend on them (*Compared with nature* in `design-decisions.md`).

## Experiments

Import `runSeason()` from `scripts/season.ts` and `stockGarden()` and `makeSafe()` from `src/dev/demo.ts` in a script outside the project, and run it with
`npx tsx`. `runSeason()` calls `onNight` after each night and `onStep` after each update: use these instead of patching `Night`.
By day `runSeason()` plays an attentive player (`tend`); pass `neglect` for one that never looks.
`npm run sim:csv` writes the seasons of five of the seven gardens as CSV files (all but the bare one with dangers and the neglected one).
