# F-04 · Star Rating System (Angry Birds-style)

## Design Goal

> Replace the timer-**fail**-state of the original Drop the Cat with a **timer-reward** model. A clock is shown in the HUD, but it counts elapsed time only — the player can **never lose by being slow** (there is no countdown-to-fail). Time *helps*: it feeds the top star tiers. Players earn 1–5 stars based on how few moves they take and how quickly they solve. This is the central design change from the source game (see [Pillar 1](../02-design-pillars.md#pillar-1-calm-by-default-intense-by-choice)).

---

## Core mechanic

Every level finish triggers the **Star Result**. Stars are awarded by **moves and time** (`maxStars = 5`). The exact logic mirrors `Core/Session/LevelRunner.swift` `currentStars()`:

| Stars | Condition |
|---|---|
| ★ | Solved, but **moves > 1.5× `par_moves`**. |
| ★★ | **moves ≤ 1.5× `par_moves`** (and > 1.2×). |
| ★★★ | **moves ≤ 1.2× `par_moves`**, **OR** (moves ≤ `par_moves` but over `par_time`). |
| ★★★★ | **moves ≤ `par_moves` AND effective time ≤ `par_time`**, but hints/power-ups were used. |
| ★★★★★ | **moves ≤ `par_moves` AND effective time ≤ `par_time`**, clean (no hints/power-ups). |

`par_moves` and `par_time` are stored in the level JSON ([Level Format Spec](../content/level-format.md)). Both are hand-tuned (DropTheCat's per-level `TimeLimit` maps to `par_time` on import; see [mechanics analysis](../dropthecat-mechanics-analysis.md)). **Effective time** is the elapsed clock minus any ExtraTime credit (see below).

> **Timer is reward, not fail.** The clock never counts down and never ends a level. A player can think for as long as they like and still earn ★ through ★★★ purely on moves. Time only governs whether they reach the ★★★★/★★★★★ tiers.

### Why moves + time, 5 stars?

A combined ladder gives both calm players and optimizers something to chase:

- **Casual** players clear levels and collect ★–★★★ at their own pace; time never blocks them.
- **Optimizers** chase ★★★★ (beat both par bars) and ★★★★★ (do it clean, no helpers), a satisfying puzzle in itself.
- Nothing is gated; nobody is rushed into a fail state.

We considered an opaque composite score formula and rejected it: the explicit move/time thresholds keep it legible to designers and players alike.

---

## Move counting

- A "move" = one **completed slide** that changed board state. A rubber-banded illegal slide doesn't count.
- An **undo** subtracts 1 from the move count (returning to pre-slide state). This is intentional — undoing is part of the puzzle.
- Hints used do *not* affect the move count (but see Penalties below).

---

## Par tuning

For each level, the designer authors:

```json
{
  "par_moves": 6,
  "par_time": 45
}
```

Guidelines:

| Field | Guideline |
|---|---|
| `par_moves` | The core move bar. Solving at `≤ par_moves` is required for the ★★★★/★★★★★ tiers; the 1.2× and 1.5× multiples define the ★★★/★★ bars. Hand-tuned per level. |
| `par_time` | The effective-time budget (seconds) for the ★★★★/★★★★★ tiers. DropTheCat's `TimeLimit` maps here on import. Hand-tuned. |

The editor refuses to publish a level whose `par_moves` is below the solver's optimal (unwinnable top tier).

---

## ExtraTime (time credit)

A cat may carry a `bonus_time_seconds` value (the **ExtraTime** mechanic, adopted from DropTheCat). When that cat is **absorbed**, it grants **time credit** that *lowers the effective elapsed time* used in the star check:

```
effective_time = elapsed_time − Σ bonus_time_seconds (of absorbed ExtraTime cats)
```

- Credit **only helps** — it can pull a slow-but-clever solve under `par_time`, making the time-based ★★★★/★★★★★ tiers reachable.
- There is **no countdown**, so ExtraTime can never penalize: missing the cat simply means no credit.
- See the [mechanics analysis](../dropthecat-mechanics-analysis.md) for the source mapping (`CatGimmickType.ExtraTime` → `bonus_time_seconds`).

---

## Penalties

- **Hints used** in a level cap that attempt at **★★★★ maximum** — ★★★★★ requires a clean solve with **no hints**. The 5-star pop-up is grayed with a tooltip: *"5 stars requires no hints or power-ups. Replay clean."*
- **Power-ups used** ([F-09](09-power-ups.md)) likewise cap the attempt at ★★★★. Same tooltip.
- **Undo is free** — using undo does not penalize stars.

---

## Star Result screen

After the last cat docks:

```
┌─────────────────────────────────┐
│         ⭐ ⭐ ⭐ ⭐ ⭐            │   ← stars bloom sequentially
│                                 │
│   You unlocked: Verdant Cat!    │   ← Codex unlock callout (if applicable)
│                                 │
│   Moves: 5  /  par 6  ✓         │
│   Time: 0:38  /  par 0:45  ✓    │
│   Clean · ★★★★★ Perfect!        │
│                                 │
│   [Next Level]   [Replay]       │
│                                 │
│   Best: 5★                      │
└─────────────────────────────────┘
```

- **Stars bloom** with 250 ms each (haptic light tap on each one earned).
- The effective time shown reflects any ExtraTime credit already subtracted.
- **Next Level** is the primary CTA and immediately starts the next level in the linear track. **Replay** is secondary.
- A first-time 5-star plays a special chime and triggers confetti.

---

## Player-facing feedback during play

- **Move counter** is visible in the HUD (small, top-right), shown against par (e.g., `5 / par 6`).
- An **elapsed-time clock** is shown in the HUD. It counts up only and never threatens the player — it exists so optimizers can gauge progress toward the time-based tiers.
- The **par values** (`par_moves`, `par_time`) are visible on the level tile in the Levels list, so players can plan.

---

## Replay incentives

- Re-playing a beaten level **never costs a life** (see [F-06](06-lives-and-energy.md)).
- Improving a star count awards the **delta** in coins (e.g., 3★ → 5★ awards the 5★ reward minus the 3★ reward).
- Hitting the level's Codex threshold unlocks the entry for that level's species ([F-10](10-cat-collection-codex.md)).

---

## Sharp edges

1. **Top tiers feel harsh on big boards.** On large grids both the optimal line and `par_time` can be hard to hit. Mitigation: keep `par_moves` and `par_time` generous on big levels so most players still feel rewarded, and reserve ★★★★/★★★★★ as the optimizer's prize.
2. **Solver cheating.** Move counts and the clock are local and can be modified. Leaderboard submissions ([F-12](12-leaderboards-profile.md)) require a **server-replayed solution** (the recorded input list re-resolves on a trusted backend) for any high-star result posted to a leaderboard.
3. **First-attempt high star.** Some players reflexively hit Replay after a 1★. We surface a "Continue to next? You can come back." prompt only on **first 1★ completion of the run** so it doesn't become nag.

---

## LoQ

| Layer | Content | Status |
|---|---|---|
| Core | 5-star logic (moves + time) per `currentStars()`, `par_moves`/`par_time` in level JSON, Result screen | TODO |
| Expected | ExtraTime time-credit (`bonus_time_seconds`), penalties (hints/power-ups cap at ★★★★), replay reward delta | TODO |
| Desired | Server-side replay validation for leaderboard | TODO |
| Aspirational | "Pro pars" — tier visible only to top 10% | Future |

## Change log

| Version | Date | Change |
|---|---|---|
| 0.1 | 2026-05-25 | Initial draft — replaces timer-fail with timer-reward (key delta from source game) |
| 0.2 | 2026-06-13 | Removed the timer entirely: stars are now move-only (★★ ≤ par_moves, ★★★ ≤ optimal). Dropped `par_time`, the clock, and the timer setting. Removed "Sector progress" from the Result screen. |
| 0.3 | 2026-06-13 | Restored timer-reward 5-star (moves+time) and par_time; adopted ExtraTime time-credit. (Supersedes the brief moves-only revision.) |
