# Design decisions

The choices that shape the game, where another way would have been just as possible: each with its reason and its cost.
If a decision changes, rewrite its section so that it says what holds now, without the history.

## No asset files

**Decision.** Everything on screen is drawn in code, and every sound is computed as an array of samples. There are no pictures, no
recordings and no sound library. The one exception is two fonts, because letters can't sensibly be drawn in code: Nunito, so that the
game looks the same on every device, and Caveat, the handwriting in the album.

**Why.** The project stays small, with no asset pipeline and hardly any licences to track, and any graphic can be changed by editing a few lines.
Sounds could also come from the browser's own oscillators and filters running live. That needs less memory, but finished samples can be
tested in Node for loudness, clipping and loop seams.

**Cost.** Changes of the art need code, and detailed drawings need many strokes, so finished pictures must be kept. Some sounds don't work
when computed, such as hedgehogs and wind; what was tried is in the [roadmap](roadmap.md#sound).

## Build by day, watch by night

**Decision.** The player edits the garden only by day. At night it can't change.

**Why.** Every decision is made calmly by day, and the night shows its consequences. It also keeps the code simple: a night can look up food,
water and habitat once, and no path becomes invalid because a pond appeared on it.

**Cost.** The player can't react during a night, for example refill an empty feeder. That is intended, but it rules out some kinds of play.

## Gardens that save themselves

**Decision.** The player has a list of gardens in the browser. Each saves itself after every change by day and after every night. A copy
(*Duplicate*) serves as a snapshot. Export writes one garden to a file; import adds a garden and never replaces one. A running night is not saved.

**Why.** No server and no account are needed. A separate "save" and "load" would add a second way to lose progress; now nothing but *Delete*
removes a garden. Without the night the save stays small and simple. Losing the night is also useful for testing: the same evening can be
played again.

**Cost.** A snapshot must be made before trying something, not after. Progress is tied to one browser unless the player exports it, and a
file can come from anybody, so an import needs a check that follows every change of the data's shape.

## Two views of one garden

**Decision.** The flat view and the one in three dimensions both stay. The flat one is the default and sets the pace: new things are drawn there
first, and the 3D view may show a plain stand-in for a while.

**Why.** Each has its charm. The flat view is finished, fast, and runs without WebGL; the 3D view can grow beside it without hurry. Rules,
simulation, texts, tooltips and input exist only once.

**Cost.** Every new object, animal and kind of weather needs a drawing and a model. Three.js is larger than the rest of the game, so it is
only loaded when the player wants it, and the first change takes a moment.

## Nobody dies

**Decision.** A hedgehog too light for hibernation goes to a rescue centre and leaves the game. One that has an accident or falls ill is always
rescued and comes back. A mother's hoglets are fetched too. What an accident costs is mostly coins.

**Why.** The game is meant to be cozy: the player should care about the outcome without being punished harshly. The coins make the lesson
visible, since prevention is far cheaper than a rescue. Preventing a danger is the player's job, as in a real garden, so hedgehogs don't
avoid unsafe ponds. In nature the bigger hoglets would manage without their mother, but leaving one behind felt like losing it.

**Cost.** Stakes are low. The challenge comes from the weight goal, especially for hoglets, rather than from losing. A player without coins
loses little by an accident.

## Dangers are discovered, and the first accident is free

**Decision.** The game says that there are dangers and how many are dealt with, but not which. The first night with an accident at each kind of
danger costs no coins.

**Why.** When the log listed all dangers, the start was a list to work off. With a free first accident the traps are for the hedgehogs only, not
for the player, and the night itself explains them, without staging anything.

**Cost.** The count shows what is dealt with, not what was found. Players who don't look around will have a hedgehog away for a month that a
warning would have spared. The pond is free the first time too, though its tooltip warns: one rule for all is easier to understand.

## First steps are read from the garden

**Decision.** The list of first steps brings no coins, and what is done is worked out from the garden. Only that all of them were done is saved: then the list is gone for good, with a line in the log. It names no danger, and neither do
the tour and the help.

**Why.** A reward would shift the balance of the start. The list is there to
give a direction, not to be worked off for coins.

**Cost.** Whoever removes the only water before all steps are done sees that step open again.

## Illness with a tipping point

**Decision.** Each hedgehog carries two loads, worms and germs. The defence is weakest at high loads, so a load either settles unnoticed or runs
away. Rat poison is an illness too, not an accident, and has no degrees.

**Why.** Real hedgehogs all have parasites, and it is late when it shows. A load that only rises with the food would make all of them a little ill
at the same time. With the tipping point most stay well and a few fall ill, for reasons the player can see and change. One load would have been
simpler, but worms need slugs or other prey in between and can't be caught at a bowl. Two causes with different signs let the player find out
what to do. That hedgehogs infect the slugs of this garden with their droppings was left out: they roam through many gardens.

Poison shows only days later. As an accident, the drone would come at once and hide what makes it so treacherous. Nobody has measured how much
a hedgehog survives, so there are no degrees.

**Cost.** All figures are tuning. A sick hedgehog that the rescue centre feeds up is ready for the winter, so in a bare garden an illness can
even save one that would have been too light. That fits a rescue centre, and it brings no coins while it is away.

## Insect populations

**Decision.** Each habitat item has an insect population that hunting eats down and that grows back. A new item starts a third full. The lawn keeps
a constant trickle. The number of visitors does not depend on the populations.

**Why.** Hedgehogs share a limited food supply, so more habitat makes the garden robust. That is the lesson of the game, as a feedback loop.
Starting a third full teaches that habitat needs time, and keeps replacing an item from refilling it.

**Cost.** Replacing an item that is less than a third full still saves a few nights; few tiles get that low. Hedgehogs don't avoid a garden with
few insects: that would be a second loop, and two loops with a delay can swing.

## Weight levels off by itself

**Decision.** A night costs a hedgehog weight according to its size and the temperature, instead of a fixed amount with a cap.

**Why.** With a fixed loss, a well-fed hedgehog gains the same every night and ends at the maximum weight. With a loss that grows with weight, it
settles at a weight that shows how good the garden is. The formula follows nature, so the temperature needed no rule of its own.

**Cost.** Weights are harder to predict. The formula alone let some early-born young reach over 800 g, so this year's young burn more above 500 g,
which is tuned and not measured.

## A goal for each hedgehog

**Decision.** Each hedgehog has an age and a build, and its winter goal follows from both. Only the young all need 500 g. Males and females have the
same goal. Thirst lasts over dry nights, hunger doesn't. The list shows bars that are full when all is well.

**Why.** The same weight can be fine for a small hedgehog and too little for a large one. For the young, rescue centres go by 500 g for all of
them. The best figures we found show no difference in weight between the sexes; what differs is the course of the year, so grown males burn more in
June and July. A long hunger already shows in the weight, so keeping it too would count it twice; a long thirst showed nowhere.
"Thirst 20 %" could be read as nearly dry or as hardly thirsty; a full bar and a word can't.

**Cost.** Large hedgehogs are harder to get through the winter. In the code hunger and thirst grow with the need, the opposite of the bars.

## Weather known the day before

**Decision.** A night is mild, rainy or dry, and the player sees in the morning what the coming one will be. The weather acts through the prey and
the thirst.

**Why.** The player can only build by day, so weather that comes as a surprise would be bad luck instead of a decision. Acting on the kinds of prey
needs no rule per item: a tile suffers or gains by what lives in it. That thirsty hedgehogs leave early shows on the screen what a loss of some
grams would hide.

**Cost.** There is no soil moisture, so the first dry night is as dry as the last. In a garden with good habitat, leaving early costs coins but
hardly any weight, since most have eaten by then.

## Many visitors, but few at a time

**Decision.** Each hedgehog stays for a part of the night, residents too, and finds some food elsewhere for the rest. Grown ones avoid each other.
They quarrel mostly at feeders, and nobody is hurt.

**Why.** Real hedgehogs are solitary, but it is fun to know many, so fewer visitors were no solution. The time elsewhere is only a number per night,
since nothing outside the garden is simulated. A quarrel shows the drawback of feeding, without a rule that forbids it: natural food is spread
over the garden, a bowl draws everyone to one place.

**Cost.** With less time in the garden, food from elsewhere counts for more. If the player builds nothing, about half of the first seasons end with
no hedgehog ready for the winter. That is accepted: building should matter.

## Families on a leash

**Decision.** A small hoglet decides like any hedgehog, but only among goals near its mother. The distance grows with its weight, and from 350 g on
it goes out alone. Below 300 g it gains a fixed amount of milk.

**Why.** One limit on the existing behaviour gives a loose swarm with a leader, as in videos of real families, without a second AI. Full flocking
would be more code, and suits birds better than animals that stop to sniff. But a family searches only one small area: without any help only about
one in ten young reached 500 g. Looser leashes and a mother who leaves insects to them brought that to half at most, and left her almost
nothing. Milk is what nature does.

**Cost.** The amount of milk is tuned, not measured. More of it also makes them grow faster, so they walk with their mother for fewer nights.

## Passing animals only pass

**Decision.** Animals such as the cat and the blackbird are not part of the simulation. They notice hedgehogs and can
react to them, but never the other way round. The bird feeder is for them only: it changes nothing for the hedgehogs.

**Why.** They also come by day, while the player builds, and the simulation of a night relies on a garden that doesn't change. Kept apart, they
can't shift the balance or break old saves.

**Cost.** Bold cats and hedgehogs may walk through each other. In nature a cat would also empty the feeding places; that would have to become part
of the night.

## Individuals that are not forgotten

**Decision.** Each hedgehog has looks, parents and a character, and a page in an album. Those that leave stay there for good. The character is only text. Hoglets are
born only after a mating that took place in the garden, so there are no unknown fathers.

**Why.** The player should care about *Bramble*, not about a bar with a name. A family tree with gaps wherever someone left would be worthless after a few years.
Traits that change what a hedgehog does would have to be balanced one by one, and bad ones would be unfair to those born with them; as text they can be
funny instead. That a litter needs a courtship makes the carousel matter, and worth watching.

**Cost.** Saves grow slowly with every hedgehog and every night. The carousel has to succeed far more often than in nature, and males are led to the females. A female whom
nobody courts until August has no litter that year. Whoever expects a shy hedgehog to hide will look for it in vain.
