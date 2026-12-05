> Carried over from the iOS design docs. Where this disagrees with `src/engine/` or [ARCHITECTURE.md](ARCHITECTURE.md), the code wins. Swift file names refer to the original iOS repo.

# F-02 · Slide Input

## Design Goal

> The slide should feel like dragging a real drawer. The player's finger and the piece move 1:1 in screen space; release snaps to grid; an illegal slide rubber-bands back with a soft thump. Zero ambiguity about what's movable.

---

## Core mechanic

### Selecting a slide target

- **Touchdown anywhere on a slidable piece** begins a potential slide.
- **Touchdown on an empty cell or wall** begins no slide; finger drag pans nothing (no camera pan in standard levels).
- Pieces register a **hit area = cell size × 1.1** to forgive imprecise taps.

### Free 2D drag with corner-rounding ("float around blockages")

The drag has **no axis lock**. While the finger is down, the engine greedily walks the
piece toward the finger's target cell, one cell at a time:

1. Each frame, the finger position is converted to a target cell-offset (Δx, Δy) from the
   piece's start.
2. The piece is walked step-by-step toward that target. At each step it tries to advance
   along the axis with the greater remaining distance; **if that single-cell step is
   blocked, it tries the other axis instead.** This makes the piece "float" around the
   border of a diagonal blockage in the direction of the drag, rather than stopping dead.
3. The piece tracks the finger **continuously (sub-cell)**: it's positioned at the point
   on its reachable path closest to the finger, so dragging feels free and 1:1 while still
   hugging the border of any blockage. It does NOT snap to cells mid-drag.
4. On release, the piece **snaps** to the nearest waypoint (cell) along the path, and that
   prefix of single-cell steps is committed as ONE composite move (a single move-log entry).
5. A release that reaches zero cells animates the piece back to its starting position.

The galaxy outline is dropped for the duration of the slide and rebuilt cleanly at the
destination (animating the stroke produced a stray off-screen artifact). The cell fills
animate directly TO their final grid position (a single `move(to:)`), so the live-drag
offset and the committed slide never compound into a "shoot-off."

### Y-axis convention

The screen-down direction maps to **increasing row index** (the board's row 0 is at the
top). The renderer negates SpriteKit's y-up scene coordinate when computing the col-axis
gesture offset so a finger swipe down moves the galaxy down visually.

### Polyomino gestures

A "piece" is the set of cells sharing a `piece_id` (or the single touched cell for 1×1
pieces). On finger-down, the engine identifies the piece containing the touched cell.
During the drag, every cell of the piece glides together at 1:1 with the finger,
rubber-banded against the piece's furthest legal travel in each direction. On release,
the engine snaps to the nearest cell count and builds a `Move(pieceAnchor:direction:magnitude:)`.

### Moving the lane

- All pieces in the same `slideGroup` (or, by default, all slidable pieces in the same row/column with no wall between them) move together with the finger.
- Movement is **1:1 in screen pixels** up to the next collider (wall or non-slidable piece). Beyond a collider, the piece **rubber-bands** with a 0.35 stretch coefficient.
- The lane's **maximum legal travel** is computed once at gesture start.

### Releasing

- On finger up:
  - If the finger has traveled past the **snap threshold** (cell size × 0.5) toward a new cell, snap to that cell. Otherwise snap back.
  - The slide animates over 0.16 s with `easeOut`.
  - **Cat absorption runs in parallel with the slide.** Same-color cats the galaxy enters are absorbed (scale-down + spin); wrong-color cats stop the galaxy one cell short. See [F-03 Resolution](03-gravity-resolution.md).

---

## Edge cases & rules

| Case | Behavior |
|---|---|
| Two fingers down | Ignore second touch; first finger owns the gesture until release. |
| Touchdown drift before axis lock | Continue evaluating until 8 px is reached or finger lifts. Lift before lock = tap (no slide). |
| Tap (no drag) on a piece | Show a 1-second "lane highlight" pulse — purely visual; reveals which axis the piece can slide. |
| Slide while previous slide is mid-animation | Queue the input; apply after current animation completes. Max queue length = 1. |
| Soft-stuck (no legal slide exists) | Surface restart prompt after 15 s of no input. |

---

## Haptics & feedback

| Event | Haptic | Audio |
|---|---|---|
| Gesture starts on a slidable piece | Light selection tap | (none) |
| Lane snaps to new cell | Medium impact | "click" SFX |
| Rubber-band releases (illegal slide) | Soft buzz | "thunk" SFX |
| Cat absorbed during the slide | Light impact | meow + chime |
| Slide on a piece that isn't slidable | None | None — feels invisible |

Haptic intensities follow [iOS UIImpactFeedbackGenerator] defaults; on macOS/visionOS we fall back to subtle audio cues only.

---

## Accessibility (links to [F-15](15-settings-accessibility.md))

- **Slide assist** option: pressing a piece reveals arrow ghosts on legal target cells; tapping a ghost performs the slide. For motor-impairment users.
- **Reduce motion** setting flattens the 1:1 finger tracking; the piece snaps immediately on flick.

---

## Solver integration

The level solver ([F-05](stars-and-progression.md)) operates over **legal slides**, not pixels. It enumerates: for each slidable piece, every cell-distance it could reach in a single gesture. The shipped web version has no hint system.

---

## Sharp edges

1. **Axis confusion.** Diagonal-feeling drags can lock the wrong axis. Mitigation: the 8 px threshold + dominant-axis evaluation (`abs(dx) > abs(dy) * 1.2`).
2. **Stuck-finger pan.** If a player drags off the board, the gesture continues — *don't* cancel; players sometimes drag past the edge to indicate intent. Continue using the projection of the finger onto the lane axis.
3. **Apple Pencil hover.** On iPad with Pencil hover, we show a path preview *only* if Accessibility's "Slide assist" is on. Otherwise hover is purely a piece-info tooltip.

---

## LoQ

| Layer | Content | Status |
|---|---|---|
| Core | Single-finger drag with 1:1 tracking + snap | TODO |
| Expected | Rubber-band, haptics, lane highlight | TODO |
| Desired | Slide assist mode, Pencil hover preview | TODO |
| Aspirational | Voice control ("slide row 3 left"), Switch Control | Future |

## Change log

| Version | Date | Change |
|---|---|---|
| 0.7 | 2026-05-27 | Path-following drag. The gesture is now stateful: it remembers the piece's dragged position and steps it toward the finger each frame, sliding around blockages and accumulating the route — so a single drag can trace MULTI-LEG paths (left, down, then back under a blocker), not just one corner. Renders with a sub-cell residual toward the finger (smooth, no grid-snapping); commits the simplified route on release. |
| 0.6 | 2026-05-27 | (superseded by 0.7) Free 2D drag clamped per-axis with both-order routing — handled one corner but not paths that loop back under a blocker. |
| 0.5 | 2026-05-27 | (superseded by 0.6) Arc-length walk along the reachable corner-rounding path. |
| 0.4 | 2026-05-26 | Fixed mid-drag grid snapping: the reachable-path target now extends with `ceil` toward the finger (not `round`), so the piece tracks continuously sub-cell from the first pixel instead of pinning until the half-cell line. |
| 0.3 | 2026-05 | Polyomino model — pieces move in any of the 4 cardinal directions. Axis lock removed. Move struct redesigned to `(pieceAnchor, direction, magnitude)`. |
| 0.2 | 2026-05 | Updated for slide-time absorption: cat absorptions now happen in parallel with the slide animation, not as a follow-up gravity tick. |
| 0.1 | 2026-05-25 | Initial draft |
