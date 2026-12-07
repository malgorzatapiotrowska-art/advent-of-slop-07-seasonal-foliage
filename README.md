# Seasonal foliage: mushrooms in the abandoned toy factory

Day 7 of [Advent of AI Slop](https://advent-of-slop.quesma.com). The toy factory from
[day 6](https://github.com/malgorzatapiotrowska-art/advent-of-slop-06-goldbergs-toy-factory), years later. The
windows are broken, the shop sags, the gears have rusted, and the teddy bears have slumped on the stopped conveyor.
Ivy climbs the walls and turns from spring green to autumn red; leaves, petals and snow blow in through the hole in
the roof.

And the mushrooms have moved in. A mycelium network spreads under the floorboards and fruits with the seasons:
morels in spring, chanterelles in summer, fly agarics, shaggy inkcaps and puffballs in autumn, and ghostly
glowcaps that shine through the winter. Turkey-tail brackets and oyster mushrooms grow on the walls and the old
machines.

Click the floor or the walls to scatter spores, click a puffball to burst it, make it rain to speed things up, and
jump between seasons or speed up time from the panel. Add `?season=autumn` (or spring, summer, winter) to the
address to start in a season.

## Sources

None. Everything is drawn in code on a canvas (`src/main.ts`).

## How it was made

Built by Claude (Opus 5.5, model `claude-opus-5-5`) as an agent in a Claude chat session, from a one-line brief:
mushrooms growing from an abandoned toy factory. Vite and TypeScript, from the
[Advent of AI Slop template](https://github.com/QuesmaOrg/advent-of-slop-template). Token usage was not measured
precisely: on the order of 100k tokens.

```sh
pnpm install
pnpm dev
pnpm build
```
