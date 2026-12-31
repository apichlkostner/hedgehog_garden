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
| **Teach** adults how to help hedgehogs | Cause and effect that holds in real gardens | The **model**: the simulation rules in `sim/` |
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
- **Tuning values stay in one place** (see [algorithms.md](algorithms.md)), and harsh outcomes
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
  holes, follow the smell of insects, drink, use feeding stations and move on or go home. The
  player can only watch: follow a hedgehog or a whole family by clicking it, in the garden or
  in the list, or speed the night up (2×, 4×, 8×, skip to dawn).
- **Morning.** A report shows who came, what they ate, how their weight changed, how many
  coins the night earned, and any news (a hedgehog moved in, hoglets were born, a hoglet
  grew up, the drone had to come).

The garden cannot be changed during the night. Every decision is made by day; the night
shows its consequences.

## The season

A season runs from **April to November**, three nights per month, 24 nights in all.
Insects follow the season: few in spring and late autumn, most in midsummer.
Each night has its own temperature, shown next to the date: mild in summer, near freezing in November.

**Weather.** Most nights are mild. Some bring **rain**, and with it worms and slugs. In summer there are **dry spells** of 2 to 4 nights:
worms stay deep in the ground, and hedgehogs get so thirsty that they leave early if the garden has no water, and bring fewer coins. The thirst
lasts until the next night, costs weight and makes them prone to illness, so a long dry spell without water does real harm. The weather is shown the day before,
so the player can still put out a dish, which never runs dry. A bare lawn depends on worms and suffers most; varied habitat carries hedgehogs through.

The garden shows the time of year: blossom in spring, coloured shrubs and fallen leaves in autumn, hoarfrost in November.

Between two seasons the **winter** passes in about a minute, and the player only watches: snow falls, the hedgehogs sleep in
their nests, the drone fetches two weak strangers, on New Year's Eve rockets frighten some out of their sleep, and the
snow melts. It has no effect on the game and can be skipped. What there is to learn stays in the background: one sentence for each
event, and more for those who point at a nest or a hedgehog.

The season goal is the hedgehogs' **weight**. Each hedgehog has a goal of its own for the end
of November: **500 g** if it was born this year, about **750 g** in its second autumn, and about **950 g** after that, up to 15 % more or less depending on its build. Those that reach it hibernate
and come back next year, a quarter lighter;
lighter ones are taken to a rescue centre and leave the game. The exception are light ones already
there after an accident: they are fed up over the winter and return in spring. Then a new year starts with
the same garden and these hedgehogs.

## Hedgehogs

Each hedgehog is an individual with a name, sex, age, build, weight and history. The build is for life, and hoglets
get it partly from their mother: large hedgehogs need more food and a higher weight, small ones less. The garden remembers
every hedgehog it has met, up to a limit.

| Role | How it gets there | At night |
| --- | --- | --- |
| **Visitor** | A hedgehog the garden knows but that has no nest here | May come in through a fence hole, stays for a part of the night and moves on |
| **New hedgehog** | Meets the garden for the first time. From September on it is a young one born this year | Comes in through a fence hole |
| **Resident** | A visitor that came back and moved into a free nest | Wakes up in its nest, always appears, and moves on to other gardens later |
| **Hoglet** | Born in a hedgehog house | Goes foraging with its mother until 350 g, then alone. Lives in her nest until it weighs 450 g |

A hedgehog's needs are **food** and **water**. Food comes mainly from insects, which live in
the garden's habitat; feeding stations are a backup that a hungry hedgehog uses when it
smells no insects nearby. Coins reward hedgehogs that went home fed and watered, so the
player is paid for looking after them rather than for building.

**Solitary.** A garden is only one stop on a hedgehog's way, so many different ones come in a night, but only a few are there at the same
time. Grown ones mostly go out of each other's way. At a feeding station they meet more closely, and often quarrel, elsewhere now and then: they shove
each other around, and the loser often rolls up and is pushed away like a ball, but is never hurt. Several feeding stations far apart help. Better still is habitat: it offers natural food all over the garden, where nobody has to share a bowl.

**What the list shows.** Bars for food, water and weight, and full is always good. A word next to them says how the hedgehog is, and it changes when its behaviour does:
a *hungry* one hunts insects, a *very hungry* one also goes to a feeding station, a *thirsty* one looks for water, and a *very thirsty* one will soon give up on a garden without any. The mark on the weight bar is the goal for the winter.

**Weight.** A hedgehog gains what it eats and loses what the night costs: more if it is heavy, and more
if the night is cold. So its weight levels off by itself, higher the better the garden feeds it.

**Hoglets.** From June to September, a well-fed female living in a hedgehog house may have a
litter. Most come in August and September, as in nature. Early hoglets have months to grow, late ones
must hurry: of those born in September only about half reach 500 g before winter.

**Family walks.** The young move like a small swarm, with their mother as the leader. A litter appears at
120–160 g, the age of the first walks; the weeks in the nest before that are left out. Small hoglets leave the
house right after their mother, stay loosely around her, eat what they find and trail behind her on the way
home. She walks at their pace and waits for them. The heavier a hoglet, the further it strays, and from 350 g
on it goes out alone. Until then it only drinks where it can't fall in. Below 300 g it also gets her milk.

## Garden items

Every item meets one or more of the hedgehogs' needs. What an item does is defined by its
properties in `ITEMS` (`garden.ts`); the AI and the attractiveness score both read those
properties, so a new item rarely needs special code.

| Item | Insects | Cover | Nest | Water | Food | Notes |
| --- | :-: | :-: | :-: | :-: | :-: | --- |
| Lawn (default) | a few worms | | | | | Free; what every tile starts as |
| Wildflowers | ✓ | a little | | | | |
| Native shrub | a little | ✓✓ | | | | Slow to walk through |
| Log pile | ✓✓ | ✓ | | | | |
| Leaf pile | ✓ | ✓ | basic | | | Cheapest nest site |
| Compost heap | ✓✓✓ | a little | | | | The richest insect source |
| Pond | | | | ✓ | | Hedgehogs drink at the edge and may fall in. Only safe with a ramp |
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
- **Fence holes** are the garden's entrances. More holes allow more visitors per night.

## Dangers

Every new garden belongs to a house and has the dangers of an ordinary garden. The game only says how many there are, and counts ponds as one more once there is one. The player finds
them, by looking around or by a first accident, which costs no coins, and makes them safe with one tool, *Make safe*, which always costs the same and applies what fits the place.

| Danger | At night | Made safe by |
| --- | --- | --- |
| Pond (bought by the player) | A hedgehog that drinks there may fall in | A ramp at the bank; one is enough for all connected tiles |
| Light well | A hedgehog that walks past may fall in: its grating only lies on the ground and leaves a gap at the wall | A grille that also covers the window |
| Cellar stairs | The same | Bricks that make the steps lower |
| Robotic mower | Drives over the lawn, and hurts most hedgehogs that it touches | A timer: it runs only by day |
| Slug pellets | Kill the insects around them, night after night. The pale ground gives them away | Nothing; they are cleared away with *Remove*, for free |
| Snap trap for rats | Catches a hedgehog that walks past, whatever its size, once a night | The same |
| Bait box with rat poison | Hedgehogs under 600 g fit in and may eat from it. By day they lie poisoned in the garden, see [Illness](#illness) | The same |

- **Once the house is safe**, the player gets some coins, a little more than all its fixes cost, and a plaque hangs on the house as
  long as no pond is without a ramp. A window shows it in large together with the
  coins; if a pond had no ramp then, only the log mentions it when it goes up later.
- **No hedgehog dies.** The rescue drone takes it to the rescue centre for a month.
- **Small hoglets are spared** while they follow their mother. In nature they are the most at risk.
- **Nothing makes a trap or a bait box safe** in the game: on the ground, no snap trap is safe for hedgehogs, and small ones get into the boxes.
- **By day every mower runs**, where it harms nobody and only scares the birds. With a timer it stops at dusk.
- **The mower stays on the lawn**, so wild corners also protect from it.
- **Slug pellets don't poison hedgehogs** in the game, because the evidence for that is weak (see
  [hedgehog-facts.md](hedgehog-facts.md)). What is clear is the lost prey.
- A garden saved before there were these dangers stays as it is. In one from before the trap and the bait box, these count as dealt with.

## Illness

Every hedgehog carries some parasites, and that is normal. Only when there are too many does it fall ill, and by the time it shows, it is late.
There are two causes that build up, and the signs tell which one it is:

| | Worms | Germs |
| --- | --- | --- |
| Come from | Slugs and earthworms, in every garden alike | Dirty feeding stations where many eat |
| Course | Slow | Fast |
| Signs at night | Cough | Green droppings |
| What helps | Many insects, so that hedgehogs are well fed | Cleaning the feeding stations, moving them, or having several |

- **First nothing, then signs, then help.** With signs a hedgehog is slower and gets thinner, but may still recover by itself. If it doesn't, it lies in the
  garden in broad daylight.
- **Rat poison** is the third cause, and works differently: nothing shows in the night, and the next day the hedgehog lies ill in the garden. A night
  of the game stands for about ten days, and the bleeding begins within a week. It never gets well by itself.
- **The player calls the rescue centre** with a click on it. That is free, and the hedgehog is back after a month, well and well fed. If nobody calls, the
  drone fetches it the next night. That costs coins and takes two months. All of them come back, also the
  poisoned ones. In nature that is often not so, and the log says it.
- **No habitat makes ill.** More of it always helps. Only feeding stations need care: cleaning is free, one click, about every second night
  where many hedgehogs eat.

## Economy

- The game starts with a small amount of coins and a mostly bare garden: lawn, a few
  shrubs in the corners and one fence hole.
- Coins are earned at night: for every visit, for a hedgehog that went home well fed, for
  one that drank, for a hedgehog that moved in, and for every hoglet born. At the end of
  the season every hedgehog ready to hibernate earns a bonus.
- A hedgehog that has an accident is fetched by a **rescue drone**. The first night with an accident at each danger is free, so that
  a trap for the hedgehogs isn't one for the player. After that a flight costs far more than making the place safe. It is paid in the morning. The drone always comes: a player with too few coins pays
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
- **Looking pays off.** Who notices a sick hedgehog in time helps it for free.
- **Gentle stakes.** A hedgehog that is too light is not killed but taken to a rescue
  centre, and a resident whose nest is removed simply becomes a visitor again. One that had
  an accident spends a month at the rescue centre, or the winter if that comes first, and returns to its
  nest. Hoglets go with their mother and come back with
  her, also one that was there already after an accident of its own.

The game is playable in English and German; more languages can be added (see
[architecture.md](architecture.md#texts-and-languages)).
