# Level format

Levels ship as compact JSON packs in `public/levels/`: `index.json` plus `pack-00.json` ... (100 levels each, in play
order). The types are in `src/levels/pack-format.ts`, which is the source of truth. `tools/convert-levels.ts` produced
them from the original iOS repo's verbose level files and is how they would be regenerated.

## index.json

```jsonc
{ "version": 1, "packSize": 100, "total": 2701,
  "levels": [["1-01", 4, 5, 0, 0], ...] }  // [id, cols, rows, difficultyIdx, milestone]
```

Level `i` (0-based) lives in pack `floor(i / packSize)` at position `i % packSize`.

## A level

| Key | Meaning |
|---|---|
| `id` | Stable id, e.g. `1-01` (hand-made) or `dtc-0159` (converted from Drop the Cat). |
| `o` | Position in the linear track, 1..N. Also the number shown to the player. |
| `w`, `h` | Columns and rows. Never more than 8 x 13: wider boards were rotated 90 degrees clockwise by the converter. |
| `d` | Difficulty index into `easy, medium, hard, brutal`. |
| `m` | 1 if a milestone level. |
| `par`, `min` | Move targets for stars (see stars-and-progression.md). |
| `p` | Pieces, one entry per grid cell (below). |
| `t` | Cats, as tuples (below). |

## Pieces (`p`)

Short keys; absent means default. `k` is an index into `KINDS`, `co` into `COLORS`, `door` and `conv` into `DIRS`.

`c`, `r` column and row | `id` piece id (cells sharing it form one shape) | `co` color | `cap` capacity | `door`, `alldoors`,
`q` elevator door side, all-sides flag, queue id | `star` | `lock` | `reveal` | `fuse` | `grp` slide group | `axis` (`c` or `r`) |
`clear` barrier charge, `anycat` | `conv`, `lane`, `tlane` conveyor heading, lane id, switch target lane.

A slidable piece without an `id` gets `cap_<col>_<row>`. A missing `cap` means 1.

Elevators (`queue_entrance`) and the cats queued inside them share one position. In converted levels that position is
on the ring just outside the grid (row -1 or row `h`, or col -1 or col `w`). In hand-made levels it can be a grid cell.

## Cats (`t`)

`[col, row, colorIdx, spawnIndex, flags?, barrierColorIdx?]`. Flags: 1 starred, 2 clears barriers, 4 hidden. For queued cats,
`spawnIndex` orders the queue (lowest is at the front).

## Rules the data must satisfy

Checked by `src/levels/verify.ts` (run by `npm test` and `npm run verify-levels`): unique ids, contiguous `o`, board within
8 x 13, every piece and cat inside the grid (or on an elevator), docks have a color and capacity, and no two solid pieces share
a cell.
