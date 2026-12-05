# Stars and progression

## Stars (moves only)

There is no timer. A level that is solved earns:

| Stars | Condition |
|---|---|
| ★ | Solved. |
| ★★ | Solved in at most `par` moves. |
| ★★★ | Solved in at most the best known move count: `min(min, par)`, or `par` when `min` is 0 or unknown. |

Implemented in `starsFor()` in `src/engine/game.ts`. A move is one slide that changed the board. A blocked or illegal
slide does not count. Undo gives the move back. Replaying a level keeps the best star count.

`par` and `min` come from the level data. For hand-made levels `min` is the generator's target. For the converted
Drop the Cat levels, `min` is the length of the source solver's solution where one exists. Treat both as hints, not
proofs of optimality: the Swift solver counted slightly differently from real play (see ARCHITECTURE.md, "Two
resolvers"), so a 3-star bar can occasionally be reachable in fewer moves than shown.

## Progression

One linear track of 2,701 levels in the order of `public/levels/index.json`. There are no sectors, worlds or gates.

- The player is at the first level that is neither solved nor skipped. Every level up to and including it is playable.
  Later levels are locked.
- **Skip level** (in the pause menu) marks the level skipped and moves on. It exists because 2,284 of the converted
  levels were imported without a full solver proof, so a rare unwinnable one must never trap the player. A skipped
  level can be replayed later from level select, and solving it clears the skip.
- Nothing is purchasable, nothing is rate-limited, and there are no lives.

## Saved data

Stored in `localStorage` under `galaxy-cats-save-v1` (with the previous write kept as `.prev` in case the latest is
corrupt): best stars per level id, skipped level ids, mechanic intro cards already seen, and the sound/vibration
settings. Settings has Export and Import for moving progress between devices as a JSON file. See `src/systems/save.ts`.
