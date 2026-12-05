# F-05 · Level Progression

## Design Goal

> Give players a clear sense of forward motion through a **single, continuous, linear sequence of levels** (1, 2, 3 … N). Always one obvious next step: finish a level, tap **Next**, play the next one. No map to navigate, no branches, no gates — the DropTheCat model.

---

## Macro structure

- **One linear track.** Levels are numbered `1 … N`. There is no "Sector" as a navigational, structural, gating, or unlock unit.
- **Launch content: ~400 levels**, extensible to thousands (the reference corpus runs to 4000).
- Weekly content drop: **5–10 new levels** appended to the end of the track post-launch.
- **Timer is reward-based.** There is no countdown-to-fail — an elapsed clock runs in the HUD, and a 5-star score blends moves and time. **ExtraTime** is supported: certain cats grant time credit when absorbed (see [Star Rating](04-star-rating-system.md)).

### Level unlock

- Level 1 is unlocked from start.
- Completing level `k` (any star count) unlocks level `k+1`. That is the entire gate.
- A player can revisit any completed level at any time.
- No soft gates, no completion-percentage thresholds, no boss tokens.

---

## The Level Screen & flow

There is no galaxy/sector map. The player-facing surfaces are:

1. **Home / Continue** — a single primary button that launches the player's current (next-unplayed) level. This is the default landing surface.
2. **Level Screen** — the puzzle itself. Shows the level number, move counter, an elapsed-time clock (reward, not a countdown), and the standard HUD.
3. **Level Complete** — on solve, shows stars earned and a prominent **Next Level** button that immediately starts `k+1`. Secondary: Replay, Home.
4. **Levels list** (optional, for replay) — a simple vertically-scrolling list of all completed/unlocked levels with their star counts, like DropTheCat's level list. It is a replay convenience, **not** a branching map.

See [UI Design](../art/ui-design.md) for layouts.

---

## Milestone levels (formerly "boss levels")

- Hand-crafted showcase puzzles may appear at round milestones (e.g., every ~50 levels) that combine the mechanics introduced so far.
- They are just levels in the sequence — visually flagged as a milestone, but **they do not gate progression** and require nothing special to attempt.
- First-clear reward: bonus coins + a Codex Cosmic Variant entry.

---

## Mechanic introduction (linear curriculum)

Mechanics are still introduced **progressively by level number** and tutorialized on first appearance (an intro card the first time a piece type is seen — see [Onboarding](13-onboarding-tutorial.md)). The schedule is a **flat per-level curriculum**, not grouped into sectors.

New mechanics are introduced "as they come in" — when a mechanic is added (including ports of DropTheCat mechanics, see [DropTheCat mechanics analysis](../dropthecat-mechanics-analysis.md)), it is slotted at the appropriate level number with a tutorial card. Indicative early curriculum:

| First appears around level | New concept | Notes |
|---|---|---|
| 1 | docks + polyomino basics | core loop |
| ~25 | `wall` / `block` (slidable obstacle) | obstacles |
| ~60 | `channel` — 90° redirect | routing |
| ~110 | `forcefield` — color-locked wall | color gating |
| ~160 | `wormhole` — paired teleport | |
| ~210 | `prism` — recolor on entry | |
| ~260 | `arrow` — one-way gate | |
| ~320 | `blackhole` — destructive | route around |

The exact thresholds are tuned against the [difficulty curve](../content/difficulty-curve.md); the principle is **one new concept at a time, spaced out**. Themed art/music shifts across these bands as ambient flavor only (see below).

---

## Ambient theme bands

The space/cat themes (Cradle Nebula, Census Office, Asteroid Belt, Hyperlane Crossroads, …) survive **only as ambient visual + audio flavor** mapped to ranges of level numbers ("theme bands"). They are backdrop, not structure:

- A theme band shifts the background art, palette, and [music bed](../audio/music-direction.md) across a level range (e.g., levels ~1–80 use the Cradle Nebula look).
- Theme bands carry **no gating, no unlock, no map, and are not called "Sectors."**
- Bands can be re-tuned freely; they do not affect level identity or order.

---

## Level data flow

1. Levels are produced by the **`LevelGenerator` Swift module** (procedural) and/or adapted from the reference corpus. The generator follows a **fill-the-board** algorithm: every generated grid starts essentially full — walls + pieces + cats cover every cell except a small empties budget reserved so pieces have room to slide. Difficulty comes from grid size, wall count, and color/shape variety. The generator runs the BFS solver to verify solvability and rejects candidates whose `min_solution_moves` falls outside the rule's target band.
2. The generator writes flat-numbered JSON levels to `Resources/Levels/` (see [Level Format](../content/level-format.md)).
3. JSON files are bundled in the app (offline-first) AND mirrored on a CDN for live updates.
4. On app launch, the client compares its bundled level manifest with the CDN manifest; if newer levels exist (appended to the end of the track), they're downloaded silently.

> **Imported levels & the timer.** When adapting reference levels, the source `TimeLimit` maps onto `par_time`, and the **ExtraTime** mechanic is preserved — converted cats carry `bonus_time_seconds` to grant time credit on absorption. See [DropTheCat mechanics analysis](../dropthecat-mechanics-analysis.md).

---

## Level numbering

- Display & internal order: a flat integer `order` = `1 … N`. `display_number` is just that integer (e.g., `"127"`).
- `level_id` is a stable identifier; never reuse if a level is retired.
- **No reordering after launch.** If a level is too hard, fix it in place; don't shuffle the sequence — players have invested star counts tied to level numbers. New levels are **appended** to the end.

---

## Replay & re-attempt

- Replay any level any number of times for **zero life cost**.
- Replaying a 3-starred level surfaces a "Pro Run" toggle (post-launch): no power-ups, no undo, no hint — leaderboard-eligible only.

---

## Census Sprint (rebranded event)

The source game's **Heaven Chase** event becomes **Census Sprint** in Galaxy Cats — 7 levels in a row, no fails allowed (failure means an unsolved puzzle; the timer is still reward-based, never a fail condition).

- Available once per day, 1 entry per day for free; additional entries 100 coins.
- Reward for completing all 7: a **Sovereign Cat card** (golden, rare).
- Sprint failure doesn't cost lives, but the day's free entry is used.

See [Cosmic Events & Seasons](11-cosmic-events-seasons.md) for full event calendar.

---

## Per-level metadata

Each level JSON includes (see [Level Format](../content/level-format.md) for the full schema):

```json
{
  "level_id": "lvl_0127_v3",
  "order": 127,
  "display_number": "127",
  "grid": { ... },
  "cats": [
    { "color": "pink", "pos": { "col": 0, "row": 0 } },
    { "color": "blue", "pos": { "col": 7, "row": 0 }, "bonus_time_seconds": 10 }  // ExtraTime cat
  ],
  "pieces": [ ... ],
  "par_moves": 4,
  "par_time": 30,             // seconds; feeds the time-based 4★/5★ tiers (reward, not fail)
  "min_solution_moves": 3,
  "intro_piece": null,        // if non-null, plays a tutorial card on first appearance
  "anchor_species": "nebular",// optional; tags this level for Codex unlock
  "difficulty_tag": "easy",   // easy | medium | hard | brutal
  "theme_band": "cradle",     // ambient flavor only
  "music_bed": "cradle_a",
  "version": 3
}
```

`par_time` is present (the timer is reward-based). There is no `sector` or `index_in_sector` field.

---

## Sharp edges

1. **Endless-feeling track.** A flat list of hundreds of levels can feel monotonous. Mitigation: milestone levels, theme-band shifts in art/music, and Codex unlocks provide texture without structural gates.
2. **New content drop placement.** New levels append to the end; a returning player simply finds more levels past their current position. No map to overwhelm them.
3. **Retiring a buggy level.** Replace, don't delete: keep the `level_id` and `order`, push a corrected JSON. Score history is preserved.

---

## LoQ

| Layer | Content | Status |
|---|---|---|
| Core | Linear unlock (k → k+1), Level Screen, Next Level flow | TODO |
| Expected | Levels list (replay), milestone levels, anchor-species tags, theme bands | TODO |
| Desired | Pro Run, Census Sprint | TODO |
| Aspirational | Player-created levels with curation | Future |

## Change log

| Version | Date | Change |
|---|---|---|
| 0.1 | 2026-05-25 | Initial draft |
| 0.2 | 2026-06-13 | Linear-flow pivot: removed Sector system (map, gates, unlock thresholds, sector bosses) in favor of a single linear level track; removed time limit / `par_time`; sectors demoted to ambient theme bands; flat level numbering. |
| 0.3 | 2026-06-13 | Restored timer/par_time + 5-star; adopted ExtraTime (bonus_time_seconds). |
