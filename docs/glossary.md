# Glossary

> Every term used in the GDD has one entry here. When two documents disagree about terminology, this glossary wins. Update before documenting; don't backfill.

---

## Game pieces (in-fiction / mechanical)

| In-fiction term | Mechanical kind | Definition |
|---|---|---|
| **Cosmic Kitten** | `cat` | A stationary, color-typed collectible. Absorbed when a same-color Galaxy slides into its cell; blocks wrong-color galaxies. |
| **Galaxy** | `dock` | Color-typed slidable piece. May be a polyomino (1×1, 1×2, 2×1, 1×3, L, T, etc.) — multiple cells share a `piece_id`. Moves in any of the 4 cardinal directions, absorbing same-color cats it passes through; stops at any wrong-color cat / wall / other piece. **Removed from the board once all cats of its color are collected.** |
| **Rainbow Galaxy** | `multidock` | A Galaxy that absorbs **only iridescent (rainbow) cats**. Blocked by any other color. Removed once all iridescent cats are absorbed. |
| **Asteroid Wall** | `wall` | Immovable obstacle that blocks all slides. |
| **Cargo Crate** | `block` | A slidable, non-absorbing piece. Useful as a movable obstacle. |
| **Force Field** | `forcefield` | (Deferred — acts as wall until redefined.) |
| **Hyperlane Channel** | `channel` | (Deferred — acts as wall until redefined.) |
| **Wormhole Pair** | `wormhole` | (Deferred — acts as wall until redefined.) |
| **Black Hole Anomaly** | `blackhole` | (Deferred — acts as wall until redefined.) |
| **Solar-Wind Tile** | `arrow` | (Deferred — acts as wall until redefined.) |
| **Prism Splitter** | `prism` | (Deferred — acts as wall until redefined.) |

> Deferred pieces are reserved for a future redesign where they will interact with
> the galaxy (not falling cats). See [F-01 Board & Pieces](features/01-board-and-pieces.md).

---

## Currencies & inventory

| Term | Definition |
|---|---|
| **Coins** | Primary soft currency. Earned in play, spent on hints/refills/cosmetics. |
| **Gems** | Premium currency. Earned slowly; primarily IAP or Cosmic Pass. |
| **Power-up** | Single-use consumable (Tractor Beam, Wormhole Pulse, etc.). |
| **Heart** | A "life." Costs 1 per unbeaten-level attempt. |
| **Sprint Token** | (Internal) the abstract entry to Census Sprint. |

---

## Progression

| Term | Definition |
|---|---|
| **Linear track** | The single, continuous sequence of all levels (`1 … N`). The only progression structure. Completing level `k` unlocks `k+1`. |
| **order** | A level's integer position in the linear track (`1 … N`). Defines play sequence and `display_number`. |
| **Theme band** | A range of level numbers sharing ambient visual + audio flavor (e.g., Cradle Nebula). Backdrop only — **no gating, no map, not a "Sector."** |
| **Milestone Level** | A hand-crafted showcase level at a round milestone (e.g., every ~50). Larger, harder, with a Cosmic Variant cat. **Does not gate progression.** (Formerly "Boss Level.") |
| **Anchor Level** | A specific level tied to one cat species. 3-star it to fully unlock that species' Codex card. |
| **Census Sprint** | Daily 7-level no-fail challenge. Replaces ACTIONFIT's "Heaven Chase." |
| **Cosmic Pass** | Monthly battle-pass-style progression track. Free + Premium ($4.99). |
| **Galactic Codex** | Cat species collection. |
| **Cozy Mode** | Settings toggle disabling heart system and leaderboard submission. |

---

## Stars & scoring

| Term | Definition |
|---|---|
| **★ (1 star)** | Solved, but moves > 1.5× `par_moves`. |
| **★★ (2 stars)** | Moves ≤ 1.5× `par_moves` (and > 1.2×). |
| **★★★ (3 stars)** | Moves ≤ 1.2× `par_moves`, OR (moves ≤ `par_moves` but over `par_time`). |
| **★★★★ (4 stars)** | Moves ≤ `par_moves` AND effective time ≤ `par_time`, but hints/power-ups were used. |
| **★★★★★ (5 stars)** | Moves ≤ `par_moves` AND effective time ≤ `par_time`, clean (no hints/power-ups). `maxStars = 5`. |
| **par_moves** | The move budget. Hand-tuned per level; its 1.2×/1.5× multiples set the lower star bars. |
| **par_time** | The effective-time budget (seconds) for the ★★★★/★★★★★ tiers. Maps from DropTheCat's `TimeLimit` on import. |
| **Timer** | An elapsed-time clock shown in the HUD. **Reward-based, never fail** — it only counts up and feeds the time-based stars; you cannot lose by being slow. |
| **ExtraTime** | A cat carrying `bonus_time_seconds`; when absorbed it grants time credit that lowers effective elapsed time, making the time-based star easier. No countdown — credit only helps. |
| **Move** | A single completed slide that changed board state. |
| **Pro Run** | (Post-launch) Replay mode with no power-ups / hints / undo. Leaderboard-eligible. |

---

## Characters

| Term | Definition |
|---|---|
| **The Pilot** | Player surrogate. Never named, never seen. |
| **Captain Lumen** | Mentor cat. Tutorial pop-ups. |
| **Dr. Mewton** | Codex curator cat. Lore narrator. |
| **The Anomaly** | Gentle antagonist. Milestone-level flavor only. |

---

## Cat species

See [Characters](narrative/characters.md). Launch set: Nebular, Solari, Igniter, Marbled, Verdant, Tidewalker, Hyperlane, Veilkin, Glaciar, Voidling, Sovereign, Prismer.

---

## Technical

| Term | Definition |
|---|---|
| **Logic layer** | The deterministic, headless game logic — pure Swift, no rendering. |
| **Renderer** | UI/animation/audio layer. Consumes logic state. |
| **Solver** | BFS-based engine that finds optimal solutions, computes `min_solution_moves`. |
| **Move log** | Stack of board snapshots enabling unlimited undo. |
| **Manifest** | `manifest.json` listing all shipping levels. |
| **Sidecar (solver)** | Per-level `<id>.solver.json` cache of optimal solutions for hints. |

---

## Business

| Term | Definition |
|---|---|
| **ARPDAU** | Average Revenue Per Daily Active User. |
| **D1/D7/D30 retention** | % of new installs still playing N days later. |
| **Cosmic Pass conversion** | % of DAU who purchase the monthly premium pass. |
| **F2P player** | Free-to-play; never spends. |
| **Rewarded video** | Optional ad players watch in exchange for a reward. |
| **Interstitial** | Full-screen ad between levels. |

---

## Anti-glossary (terms we deliberately don't use)

- ❌ "Block" alone — too generic. Use the specific in-fiction name.
- ❌ "Portal" — use "Wormhole."
- ❌ "Trap" — use "Black Hole Anomaly."
- ❌ "Hole" — use "Galaxy" (in-fiction) or `dock` (in code).
- ❌ "Gravity" / "Falling cat" — the current model is slide-time absorption; cats are stationary. Use "absorb" / "absorption."
- ❌ "Sector" — the sector system (map, gates, unlock) is removed. Use "linear track" for structure and "theme band" for ambient flavor.
- ❌ "Galaxy map" / "Sector map" / "level-select map" — there is no map. Use "Levels list" (a flat replay list) and "Next Level."
- ❌ "Game Over" — never used. The closest is "Out of hearts" or "Trapped — try again."
- ❌ "Energy" — use "Heart."
- ❌ "Level pack" — use "theme band."

---

## Acronyms

| Acronym | Full term |
|---|---|
| ATT | App Tracking Transparency |
| BFS | Breadth-First Search |
| GDD | Game Design Document |
| HUD | Heads-Up Display |
| KVS | Key-Value Store (NSUbiquitousKeyValueStore) |
| LoQ | Levels of Quality (the per-Feature-Doc maturity table) |
| USP | Unique Selling Point |
