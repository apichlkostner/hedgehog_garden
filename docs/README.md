# Documentation

| Document | What it covers |
| --- | --- |
| [concept.md](concept.md) | The game idea: the day/night loop, the season, hedgehog roles, garden items, economy and intended feel |
| [architecture.md](architecture.md) | Modules and layers, records versus actors, the flow of a day and a night, main loop, rendering, coordinates, languages and saving |
| [algorithms.md](algorithms.md) | How the simulation works: pathfinding, insect spawning, visitor numbers, the hedgehog AI state machine and the morning rules |
| [design-decisions.md](design-decisions.md) | The main choices, why they were made, what they cost, known limitations, and how the game compares with nature |
| [hedgehog-facts.md](hedgehog-facts.md) | Facts about real European hedgehogs with sources: body, year, young, food, diseases, garden dangers and how to help. Nothing about the game |
| [roadmap.md](roadmap.md) | What we are working on now, what comes next, and open ideas |
| [readability-plan.md](readability-plan.md) | The steps that make the code easier to read, and how far we are |

Reading order for someone new to the code: concept → architecture → algorithms. Read the
design decisions when you wonder why something is the way it is. The roadmap shows where the
game is heading.

For how to run and build the game, see the [main README](../README.md). Rules for AI
agents are in [CLAUDE.md](../CLAUDE.md), and their instructions for checking graphics and balance in
[`.claude/skills/`](../.claude/skills).

The diagrams use [Mermaid](https://mermaid.js.org/), which GitHub and the VS Code Markdown
preview render directly. Most balance values are deliberately not copied into these documents:
[algorithms.md](algorithms.md) says where they are in the code.
