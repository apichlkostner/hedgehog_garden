# Concept

Hedgehog Garden is a cozy, slow-paced browser game about making a garden friendly to wild
hedgehogs. There is no way to lose quickly and no time pressure within a turn: the player
builds by day and watches by night.

The game is loosely based on real advice for hedgehog-friendly gardens: leave a gap in the
fence, keep wild corners with leaves and logs, provide shallow water (never milk), offer
proper hedgehog food, and give them a place to nest. A garden that follows this advice
should clearly do better than a tidy lawn with a bowl of food.

## Goals

The game has three goals. They pull in different directions at times, so it helps to keep
them in separate layers.

| Goal | What it needs | Layer |
| --- | --- | --- |
| **Teach** adults how to help hedgehogs | Cause and effect that holds in real gardens | The **model**: the simulation rules in `night.ts` and `game.ts` |
| **Entertain** for a while, also children | Variety and surprises, no long runs of bad luck | A gentle **game director** on top of the model (not built yet) |
| **Explore** the simulation and its parameters | Seeing why the numbers behave as they do | **Tools**: `npm run sim` and the season scripts |

Rules for keeping the layers apart:

- **Stability comes from the model first.** Real ecosystems regulate themselves: prey
  grows slowly near the capacity of its habitat, more hedgehogs means less food for each.
  The model should have such feedback loops, so that a varied garden is robust and a
  one-sided one swings. That is also the lesson the game teaches.
- **The director only shapes luck.** It may soften a run of bad nights (a milder night, an
  extra visitor), but never hide a rule of the model. A later cozy mode for children and a
  simulation mode for adults can differ mainly in the director and in a gentler set of
  parameters, not in a second simulation.
- **Tuning values stay in one place** (top of `night.ts` and `game.ts`), and harsh outcomes
  are separate, named rules, so a mode can soften them.
- **Detail is optional in the UI.** Exact numbers live in the inspect panel and the
  morning report, so a simpler mode can show less.

## The core loop

```mermaid
flowchart LR
    day["☀️ Day<br/>spend coins on garden items"] --> night["🌙 Night<br/>hedgehogs visit, forage, drink,<br/>maybe move in"]
    night --> report["📋 Morning report<br/>weight, coins, news"]
    report --> day
```

- **Day.** The player picks a tool and clicks or drags on the 32 × 20 tile garden to place
  or remove items. Nothing moves; the player can take as long as they like.
- **Night.** The player starts the night and watches. Hedgehogs come in through fence
  holes, follow the smell of insects, drink, use feeding stations and go home at dawn. The
  player can only watch: follow a hedgehog by clicking it, or speed the night up (2×, 4×,
  8×, skip to dawn).
- **Morning.** A report shows who came, what they ate, how their weight changed, how many
  coins the night earned, and any news (a hedgehog moved in, hoglets were born, a hoglet
  grew up, the drone had to come).

The garden cannot be changed during the night. Every decision is made by day; the night
shows its consequences.

## The season

A season runs from **April to November**, three nights per month, 24 nights in all.
Insects follow the season: few in spring and late autumn, most in midsummer.
Each night has its own temperature, shown next to the date: mild in summer, near freezing in November.

The season goal is the hedgehogs' **weight**. To survive hibernation an adult
needs **800 g** by the end of November, a young one born this year **500 g**. Those that reach it hibernate
and come back next year, a quarter lighter;
lighter ones are taken to a rescue centre and leave the game. The exception are light ones already
there after falling into a pond: they are fed up over the winter and return in spring. Then a new year starts with
the same garden and these hedgehogs.

## Hedgehogs

Each hedgehog is an individual with a name, sex, weight and history. The garden remembers
every hedgehog it has met, up to a limit.

| Role | How it gets there | At night |
| --- | --- | --- |
| **Visitor** | A hedgehog the garden knows but that has no nest here | May come in through a fence hole; leaves at dawn |
| **New hedgehog** | Meets the garden for the first time. From September on it is a young one born this year | Comes in through a fence hole |
| **Resident** | A visitor that came back and moved into a free nest | Wakes up in its nest and always appears |
| **Hoglet** | Born in a hedgehog house | Goes foraging with its mother until 350 g, then alone. Lives in her nest until it weighs 450 g |

A hedgehog's needs are **food** and **water**. Food comes mainly from insects, which live in
the garden's habitat; feeding stations are a backup that a hungry hedgehog uses when it
smells no insects nearby. Coins reward hedgehogs that went home fed and watered, so the
player is paid for looking after them rather than for building.

**Weight.** A hedgehog gains what it eats and loses what the night costs: more if it is heavy, and more
if the night is cold. So its weight levels off by itself, higher the better the garden feeds it.

**Hoglets.** From June to September, a well-fed female living in a hedgehog house may have a
litter. Most come in August and September, as in nature. Early hoglets have months to grow, late ones
must hurry: of those born in September only about half reach 500 g before winter.

**Family walks.** The young move like a small swarm, with their mother as the leader. A litter appears at 120–160 g, the age of the first walks; the weeks in the nest before
that are left out. Small hoglets leave the house right after their mother, stay loosely around her, eat what they
find and trail behind her on the way home. The heavier a hoglet, the further it strays, and from 350 g on it goes out alone. She
walks at their pace and waits for them. As long as they follow her, they
don't drink and so can't fall into a pond. Below 300 g they also get her milk.

## Garden items

Every item meets one or more of the hedgehogs' needs. What an item does is defined by its
properties in `ITEMS` (`garden.ts`); the AI and the attractiveness score both read those
properties, so a new item works without special code.

| Item | Insects | Cover | Nest | Water | Food | Notes |
| --- | :-: | :-: | :-: | :-: | :-: | --- |
| Lawn (default) | a few worms | | | | | Free; what every tile starts as |
| Wildflowers | ✓ | a little | | | | |
| Native shrub | a little | ✓✓ | | | | Slow to walk through |
| Log pile | ✓✓ | ✓ | | | | |
| Leaf pile | ✓ | ✓ | basic | | | Cheapest nest site |
| Compost heap | ✓✓✓ | a little | | | | The richest insect source |
| Pond | | | | ✓ | | Hedgehogs drink at the edge and may fall in. Only safe with a ramp |
| Pond ramp | | | | | | Goes on a pond tile at the bank; one makes the whole connected pond safe |
| Water dish | | | | ✓ | | |
| Feeding station | | | | | ✓ | Refilled with a few portions every evening |
| Hedgehog house | | ✓✓ | good | | | The only nest where hoglets are born |
| Fence hole | | | | | | Goes on the fence; without one, no visitors can come |

- **Insects** decide how much natural food there is. Each habitat item has its own population:
  a new item needs some nights to fill up, hunting eats it down, and it grows back. Many
  hedgehogs on little habitat find less and less; more habitat feeds them all. The tooltip
  shows how a tile is doing.
- **Cover** makes hedgehogs linger: wandering hedgehogs prefer sheltered tiles.
- **Nest** sites let hedgehogs move in. A hedgehog house is better than a leaf pile, and a
  hedgehog looking for a home picks the best free one.
- **Ponds are a trap until they have a ramp**, as in real gardens. A hedgehog that drinks at a
  pond without one may fall in and can't get out by itself. A water dish is always safe.
- **Fence holes** are the garden's entrances. More holes allow more visitors per night.

## Economy

- The game starts with a small amount of coins and a mostly bare garden: lawn, a few
  shrubs in the corners and one fence hole.
- Coins are earned at night: for every visit, for a hedgehog that went home well fed, for
  one that drank, for a hedgehog that moved in, and for every hoglet born. At the end of
  the season every hedgehog ready to hibernate earns a bonus.
- A hedgehog that falls into a pond is lifted out by a **rescue drone**, which costs far more than
  a ramp. It is paid in the morning. The drone always comes: a player with too few coins pays
  what is there, never more.
- If the rescued hedgehog is a **mother with hoglets**, the drone flies a second time, for the
  same price: it searches the hedgehog houses until it finds them, and takes them all. If their
  house was removed, it picks them up in the garden.
- Removing an item refunds half its price, so the player can rearrange the garden without
  losing everything.

The more hedgehog-friendly the garden, the more hedgehogs come, the more coins they bring,
and the more the garden can grow. The **attractiveness** of the garden (habitat, cover,
nests, plus a capped amount for water and food) decides how many visitors come each night.

## What the player should feel

- **Habitat matters more than handouts.** A garden of compost, logs and leaves should
  feed hedgehogs better than a lawn full of feeding stations. Water and food help, but
  their effect on attractiveness is capped.
- **Individuals matter.** Hedgehogs have names and come back; the player follows their
  weight over the season and cares whether *Bramble* is heavy enough for the winter.
- **Watching is the reward.** The night is a small nature documentary of the player's own
  making. The player can't intervene, only prepare.
- **Gentle stakes.** A hedgehog that is too light is not killed but taken to a rescue
  centre, and a resident whose nest is removed simply becomes a visitor again. One that fell into
  a pond spends a month at the rescue centre, or the winter if that comes first, and returns to its
  nest. Hoglets go with their mother and come back with
  her, also one that was there already after a fall of its own.

The game is playable in English and German; more languages can be added (see
[architecture.md](architecture.md#texts-and-languages)).
