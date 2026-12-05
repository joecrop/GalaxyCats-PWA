# Content · Level Format Spec

## Design Goal

> A single canonical JSON schema for level data. The runtime, the solver, and the editor all read this format. Adding a field is backwards-compatible (default to safe value); removing a field requires a migration script.

---

## File location

- Levels live in a flat directory: `Resources/Levels/<order>.json` (e.g., `Resources/Levels/127.json`), where `order` is the level's position in the single linear track.
- Bundled in app, mirrored on CDN for live updates.
- File names match `order` for grep-ability; the stable `level_id` is carried inside the file.

---

## Schema (current: v4)

```jsonc
{
  "schema_version": 4,
  "level_id": "lvl_0127",        // stable, never reused
  "version": 4,                  // bumped on each edit
  "order": 127,                  // position in the single linear track (1 … N)
  "display_number": "127",       // shown to the player — just the level number
  "difficulty_tag": "medium",    // easy | medium | hard | brutal
  "is_milestone": false,         // hand-crafted showcase level; does NOT gate progression
  "is_optional": false,
  "anchor_species": null,        // or e.g. "verdant"

  "grid": {
    "cols": 8,
    "rows": 6
  },

  "theme_band": "cradle",        // ambient art/music flavor only — NOT a sector
  "music_bed": "cradle_a",
  "intro_card": null,            // or { piece_key: "wormhole" } — plays the first time a mechanic appears

  "pieces": [
    // pieces array — see Piece Schema below
  ],

  "cats": [
    // cats array — see Cat Schema below
  ],

  "par_moves": 6,
  "par_time": 45,                // seconds; drives the time-based 4★/5★ tiers (timer is reward, not fail)
  "min_solution_moves": 5,       // computed by solver, not human-authored

  "metadata": {
    "author": "designer@studio",
    "created_at": "2026-04-12T10:23:00Z",
    "last_edited_at": "2026-06-13T14:00:00Z",
    "review_notes": "Tuned par_moves down after 3 playtester runs."
  }
}
```

> **Timer is reward-based.** An elapsed clock shows in the HUD, but you never lose by being slow — time feeds the 5-star score. `par_time` drives the time-based 4★/5★ tiers (see [Star Rating](../features/04-star-rating-system.md)). When importing reference levels, the source `TimeLimit` maps onto `par_time`, and ExtraTime cats are preserved via `bonus_time_seconds` (see Cat Schema).
>
> **No sectors.** There is no `sector` or `index_in_sector` field. The single `order` integer defines sequence; `theme_band` is ambient flavor with no gating semantics.

---

## Piece Schema

```jsonc
{
  "kind": "dock",                // dock | multidock | block | wall (and inert: forcefield/channel/wormhole/prism/arrow/blackhole)
  "pos": { "col": 3, "row": 4 },
  "color": "yellow",             // for dock | block | multidock
  "piece_id": "Lpink",           // polyomino identifier — multiple cells sharing this id form one shape. Omit for a 1×1 piece without capacity.
  "capacity": 3,                 // optional — number of cats this piece can absorb before disappearing. A piece with `capacity` MUST also have a `piece_id` (or the loader synthesizes one from initial position).
  // The fields below are legacy / unused by the current polyomino resolver.
  "slide_axis": null,
  "slide_group": null,
  "wormhole_id": null,
  "wormhole_eject_dir": null,
  "channel_dir": null,
  "arrow_dir": null,
  "prism_out_color": null
}
```

### Polyomino examples

A 1×3 horizontal yellow bar at row 3:

```json
{ "kind": "dock", "pos": {"col": 3, "row": 3}, "color": "yellow", "piece_id": "bar" }
{ "kind": "dock", "pos": {"col": 4, "row": 3}, "color": "yellow", "piece_id": "bar" }
{ "kind": "dock", "pos": {"col": 5, "row": 3}, "color": "yellow", "piece_id": "bar" }
```

A pink L-piece (3 vertical + 1 right at the bottom):

```json
{ "kind": "dock", "pos": {"col": 3, "row": 0}, "color": "pink", "piece_id": "L1" }
{ "kind": "dock", "pos": {"col": 3, "row": 1}, "color": "pink", "piece_id": "L1" }
{ "kind": "dock", "pos": {"col": 3, "row": 2}, "color": "pink", "piece_id": "L1" }
{ "kind": "dock", "pos": {"col": 4, "row": 2}, "color": "pink", "piece_id": "L1" }
```

All cells of one piece must share the same `color` and `kind`. The engine reasons
about polyominoes only — there is no separate "shape" enum.

### DropTheCat import fields (optional dock modifiers)

These optional fields on a `dock` piece carry the imported DropTheCat mechanics. All are absent on
ordinary docks; each lives on the `Cell` so the BFS solver sees its state transitions automatically.

```jsonc
{
  "lock_moves_remaining": 3,      // Lock / CatGate — dock can't slide until this ticks to 0 (one per move)
  "clear_after": 2,               // forcefield barrier charge (Scratchers/Ropes/Barricades); clears to floor at 0
  "clears_on_any_cat": true,      // Barricade (Shield Bulkhead): clear_after ticks per ANY cat collected, not just a clearing cat
  "elevator_all_doors": true,     // queue_entrance (cat tower): releases to a matching galaxy on ANY of its 4 sides
  "starred": true,                // Disguised color: a "starred" galaxy — only a starred cat of the same color docks here (distinct matching group). Renders as base color + a star.
  "reveal_after": 4,              // Veiled galaxy: color/absorption hidden until this many cats collected (any color); ticks down per cat, reveals at 0. Renders as a grey "?" tile.
  "fuse_moves_remaining": 3       // Supernova Core: must be FILLED within this many moves or it detonates and the level is LOST. Ticks per move. Renders true color + pulsing fuse ring + countdown.
}
```

The matching cat-side fields live on the **Cat Schema**: `starred` (pairs with a starred galaxy),
`clears_barriers` (Sweeper/Cutter — chips `clear_after` barriers), `bonus_time_seconds` (ExtraTime).

### Examples

**An immobile yellow dock:**
```json
{ "kind": "dock", "pos": {"col": 3, "row": 4}, "color": "yellow", "slide_axis": null }
```

**A wormhole pair:**
```json
{ "kind": "wormhole", "pos": {"col": 1, "row": 1}, "wormhole_id": "wh1", "wormhole_eject_dir": "D" }
{ "kind": "wormhole", "pos": {"col": 5, "row": 4}, "wormhole_id": "wh1", "wormhole_eject_dir": "L" }
```

**A hyperlane channel that turns down-falling cats to the right:**
```json
{ "kind": "channel", "pos": {"col": 2, "row": 3}, "channel_dir": {"in": "D", "out": "R"} }
```

**A prism that recolors any falling cat to green:**
```json
{ "kind": "prism", "pos": {"col": 4, "row": 2}, "color": "green", "prism_out_color": "green" }
```

---

## Cat Schema

```jsonc
{
  "color": "pink",
  "pos": { "col": 0, "row": 0 },
  "spawn_index": 0,              // ordering hint for the level editor; ignored at runtime
  "bonus_time_seconds": 0,       // ExtraTime: when this cat is absorbed it grants time credit, reducing effective elapsed time (default 0)
  "clears_barriers": false,      // Sweeper/Cutter cat: on absorb, chips one charge off a matching forcefield barrier (default false)
  "starred": false               // Disguised color: a "starred" cat — docks ONLY in a starred galaxy of its color, never a plain one (default false)
}
```

Cats are **stationary** under the current resolver — they wait until a matching galaxy
slides into their cell. A cat can sit anywhere on the grid; there is no "spawn row."

> **Schema note.** Older levels (pre-2026-05) included `"drop_direction"` on each cat.
> The runtime now silently ignores it. New levels should omit the field.

---

## Validation rules (enforced by loader + runtime)

1. `cols` and `rows` ∈ [4, 12].
2. All `pos` values within grid bounds.
3. At least 1 cat.
4. For each cat color, at least 1 matching dock OR a `multidock`.
5. Each `wormhole_id` has exactly 2 wormholes.
6. `channel_dir.in` and `out` are perpendicular (no straight pass-through channels).
7. `par_moves` >= `min_solution_moves`.
8. `par_time` > 0 (seconds).
9. `order` is a unique positive integer; no two levels share an `order`.
10. Total pieces ≤ 50.
11. No two pieces on the same `(col, row, layer)`.
12. No cat on top of a piece — cats and pieces share the same cell grid.

---

## Solver contract

The solver computes:
- `min_solution_moves` (the optimal solution length).
- A solution path (list of moves) cached for hint generation.
- `branching_factor` (average legal slides per state) — used by the editor for difficulty suggestions.

The solver output for each level is stored in a sidecar file `<order>.solver.json` for fast hint serving.

**Loss states.** Most mechanics only gate progress, but a **Supernova Core** (`fuse_moves_remaining`)
can end the level in a *loss*: if its galaxy isn't filled before the fuse expires, resolution returns
`ResolutionResult.Outcome.detonated` and the run is lost (the UI shows a restart-only modal). The
solver treats a detonated state as a dead branch — it never routes a solution through one, so every
shipped witness wins without detonating. (Black-hole `catTrapped` is the other loss outcome.)

---

## Migration policy

Schema bumps:

- **v1 → v2:** added `anchor_species`. Default for missing field: `null`.
- **v2 → v3:** added `is_optional`. Default: `false`.
- **v3 → v4:** linear-flow pivot — replaced `sector` + `index_in_sector` + `display_number ("S-LL")` with a single `order` integer and a plain-number `display_number`; renamed `is_boss` → `is_milestone`; added `theme_band`; **kept `par_time`** (timer remains, as a reward). Forward-migration: derive `order` from the old sector/index ordering, set `display_number` to the new global index, default `theme_band` from the old sector, carry `par_time` through unchanged.

The runtime accepts any schema_version ≥ 1 and applies forward-migrations on load.

---

## Manifest

A top-level `manifest.json` is a single ordered list of every level:

```json
{
  "schema_version": 2,
  "levels": [1, 2, 3, "...", 400],
  "theme_bands": [
    { "name": "cradle",  "label": "Cradle Nebula",         "from": 1,   "to": 80  },
    { "name": "census",  "label": "The Census Office",      "from": 81,  "to": 160 },
    { "name": "belt",    "label": "The Asteroid Belt",      "from": 161, "to": 240 },
    { "name": "hyperlane","label": "Hyperlane Crossroads",  "from": 241, "to": 400 }
  ]
}
```

`levels` is the linear track (by `order`) — the player-facing model. Internally the manifest still carries a `sectors` array; on load the app concatenates those sector entries in order into the single linear track, so the `sectors` grouping never surfaces to the player. (A `"DropTheCat"` theme band holds levels converted from the reference corpus.) `theme_bands` map level ranges to ambient art/music flavor only — they are **not** sectors and carry no gating. The client compares the bundled manifest with the CDN manifest at app launch; newer levels (appended to the end of `levels`) are silently downloaded.

---

## Sharp edges

1. **JSON tolerance.** We reject malformed JSON (level fails to load → fallback to a "level unavailable" tile). We do not auto-correct.
2. **Color tokens.** Color names are strict enum strings. Typos like `"yelow"` fail validation.
3. **Sidecar drift.** If the level changes but the solver sidecar isn't regenerated, hints break. CI lints for this.
4. **Order gaps.** `order` must stay gapless and unique. Retiring a level keeps its `order` (replace in place); never renumber existing levels.

---

## LoQ

| Layer | Content | Status |
|---|---|---|
| Core | Schema v4 (flat `order`, reward timer + `par_time`), validation rules, linear manifest | TODO |
| Expected | Solver sidecars, forward-migration | TODO |
| Desired | Schema lint pre-commit, CI-validated levels | TODO |
| Aspirational | Live-loaded levels from CDN with rollback | Future |
