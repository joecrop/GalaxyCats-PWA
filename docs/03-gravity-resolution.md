> Carried over from the iOS design docs. Where this disagrees with `src/engine/` or [ARCHITECTURE.md](ARCHITECTURE.md), the code wins. Swift file names refer to the original iOS repo.

# F-03 · Resolution (Polyomino Slide + Absorption + Piece Removal)

> **2026-05 redesign (v0.4).** Cats are stationary collectibles. Galaxies are
> **polyomino pieces** (1×1, 1×2, 2×1, 1×3, 3×1, L, T, etc.) that slide in **any of
> the four cardinal directions**. A piece absorbs same-color cats it passes through and
> is **removed from the board** once all cats of its color are collected. Wrong-color
> cats block the piece.

---

## When resolution runs

- After **every** slide gesture completes.
- The slide and its absorptions are computed atomically — there is no animation-dependent
  follow-up tick.

---

## The resolution algorithm

```
function applyAndResolve(board, move):
  anchorCell = board.cell(at: move.pieceAnchor)
  movingPieces = cells sharing anchorCell.piece_id (or {anchorCell} if no piece_id)
  cats = board.cats (mutable copy)
  absorbed = []
  stepsApplied = 0

  for step in 0..<move.magnitude:
    nextPositions = movingPieces each shifted by 1 in move.direction (any cardinal)
    stepLegal = true
    stepAbsorptions = []

    for newPos in nextPositions:
      if !inBounds(newPos): stepLegal = false; break
      if newPos is already occupied by another moving piece: continue
      cat = cats.firstWhere(pos == newPos)
      if cat exists:
        if galaxy.color == cat.color OR galaxy.kind == .multidock:
          stepAbsorptions.append(cat)
        else:
          stepLegal = false; break    // wrong-color cat blocks
      else:
        if board.cell(at: newPos) != empty: stepLegal = false; break  // wall/block/piece/etc.

    if !stepLegal: break
    cats.removeAll(in: stepAbsorptions)
    absorbed.append(stepAbsorptions...)
    movingPieces = nextPositions
    stepsApplied += 1

  # Piece-removal pass: any piece whose color had cats pre-slide but has none post-slide
  # is removed (cells cleared). Multidocks are removed when no cats remain anywhere.
  removedPieceIds = removePiecesWithNoRemainingCats(board, preSlideCats)

  outcome = updatedBoard.cats.isEmpty ? .won : .ongoing
  events = [.catDocked(...) for absorbed cats, sorted by entered pos]
         + [.pieceCompleted(pieceId, color) for each removed piece]
  return ResolutionResult(board: updatedBoard, events, outcome)
```

---

## Determinism contract

`Resolver.applyAndResolve(move:to:)` is a **pure function**. Same `(Board, Move)` →
identical `(board, events, outcome)` every time.

1. **Step order is fixed.** The galaxy advances one cell at a time in the slide direction.
2. **Absorption events are sorted** by entered position (row ASC, col ASC) before being
   emitted, so the renderer always plays them in the same order.
3. **No RNG, no I/O.** The BFS solver and the gameplay engine see the same outputs.
4. **The board is the source of truth.** After the function returns, `board.cells`
   reflects the new piece positions and `board.cats` reflects the surviving cats.
5. **Integer-only math.** Positions are integer cell coords; sub-cell motion is
   animation-only.

This determinism enables replay sharing and headless solver certification.

---

## Outcomes

| Outcome | When |
|---|---|
| `.won` | After the slide, `board.cats.isEmpty == true` |
| `.ongoing` | Cats remain on the board |

The old `.catTrapped` outcome is gone — black-hole-style trap mechanics will be
redefined for the galaxy (not the cat) when reintroduced; see
[Board & Pieces](01-board-and-pieces.md) for the deferred-piece status.

**Soft-stuck:** `Resolver.hasAnyLegalSlide(board:)` returns `false` when no legal
slide remains and cats are still on the board. The HUD surfaces a Restart prompt; there
is no automatic fail.

---

## Events emitted

| Event | Meaning |
|---|---|
| `.catDocked(catId, color, at)` | A cat at `at` was absorbed during the slide. |
| `.pieceCompleted(pieceId, color)` | A piece was removed because all cats of its color have been collected. |

Other `ResolutionEvent` cases (`catMoved`, `catTeleported`, `catBouncedOnDock`,
`catRedirectedByChannel`, `catRecoloredByPrism`, `catTrapped`, `wormholeLoopHalted`)
remain in the enum for ABI stability but are not emitted under the current resolver.

---

## Renderer contract

| Logical event | Animation |
|---|---|
| Galaxy slides (per cell) | 0.16 s glide along the lane, `easeOut` |
| Cat absorbed | scale → 0 + π-rotation + alpha → 0, 0.16 s, `easeIn`, parallel with the slide so the cat is "pulled into" the galaxy on the z-axis |

After both animations finish, `BoardScene.resyncFromLogic()` snaps sprite positions to
the logical board state and removes absorbed cat nodes.

z-order: empty cells = 0, walls = 1, exotic terrain (forcefield/wormhole/etc., currently
inert) = 2, galaxies (dock / multidock / block) = 5, cats = 10 (cat sprite bumped to 6
mid-absorb so it visually descends *behind* the galaxy outline).

---

## Animation queue

Animations are scheduled in `BoardScene.playSlideThenEvents(...)`. There is a single
sequence: a `wait` of `slideAnimDuration + 0.04 s` (so the parallel piece/cat
animations finish), then a completion block that re-syncs and triggers level-complete
callbacks if `outcome == .won`.

The queue cap (30) and `+N` overflow toast remain in place but are essentially
unreachable under this model since at most `lane-length` cats can be absorbed per slide.

---

## Performance

- 60 FPS target during slides.
- `Resolver.applyAndResolve` runs in microseconds for boards up to 12×12 with 20 cats.
- BFS solver enumerates legal slides via `SlideApplier.enumerateLegalMoves` — same per-step
  cost as before; no gravity loop overhead.

---

## Sharp edges

1. **Slide group cohesion.** Pieces sharing a `slide_group` move as one unit. The
   absorption check runs against the union of cells the group enters.
2. **Multidock.** Treated as `dock` but absorbs any color. Star scoring rules still
   apply (heavy multidock use can trip 2★-cap heuristics — TBD when scoring revisits).
3. **Same-cell absorption order within one step.** Two pieces in the same step can each
   absorb a cat. Events are sorted by absorbed-cat position after the slide so the
   renderer plays them deterministically.

---

## LoQ

| Layer | Content | Status |
|---|---|---|
| Core | Slide-time absorption with same-color match + wrong-color block | DONE (2026-05) |
| Expected | Multidock universal absorption, slide groups | DONE (2026-05) |
| Desired | Redefined exotic pieces (channel, wormhole, prism, arrow, blackhole) for galaxy interactions | DEFERRED |
| Aspirational | Replay recording / sharing | TODO |

## Change log

| Version | Date | Change |
|---|---|---|
| 0.4 | 2026-05 | Polyomino model. Pieces are multi-cell shapes sharing `piece_id`. Pieces move in any cardinal direction. After a slide, a piece whose color has no remaining cats is removed (puff animation, `.pieceCompleted` event). Move struct redesigned to `(pieceAnchor, direction, magnitude)`. |
| 0.2 | 2026-05 | Replaced gravity loop with slide-time absorption. Cats are stationary. `Cat.dropDirection` removed. Only `.catDocked` events emitted. Exotic piece types act as walls until redefined. |
| 0.1 | 2026-05-25 | Initial draft (gravity-based, superseded) |
