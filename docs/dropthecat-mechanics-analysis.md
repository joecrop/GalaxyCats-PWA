> **Status in this web version.** This is the reverse-engineering analysis of the source game and is kept as the
> reference for *why* each mechanic exists. The shipped behavior is whatever `src/engine/` does (see
> [ARCHITECTURE.md](ARCHITECTURE.md)). Differences from the text below: there is **no timer of any kind**, so
> ExtraTime/`TimeLimit` and `bonus_time_seconds`/`par_time` are dropped (levels that use ExtraTime were not carried
> over). Stars are moves-only ([stars-and-progression.md](stars-and-progression.md)). Mentions of Swift file names refer
> to the original iOS repo.

# DropTheCat — Mechanic Inventory & Mapping to Galaxy Cats

Source: `com.cat.hole.puzzle.aos` v1.11.52 (Unity/IL2CPP). All 4000 levels were extracted from
`data.unity3d` (gzip'd JSON TextAssets, numbered 1–4000) → `~/Downloads/dropthecat_levels_raw/`.
Enum member names recovered from `global-metadata.dat` (metadata v31); Type→meaning pinned by
correlating gimmick ids against the feature arrays across all 4000 levels.

## Core loop (identical to ours)
Cats have a `Color`; you slide colored **Boxes** (= our `dock`) onto matching cats. Each Box has a
`Color` + `Count` (capacity) and occupies a set of `Cells`. This is a 1:1 match for our
`cats[]` + `pieces[kind:"dock"]` model. **Only 33 of 4000 levels use core mechanics alone** — the
other 3967 layer on at least one of the systems below. So to use DropTheCat content meaningfully we
must reproduce these mechanics (or filter hard).

Confidence legend: ✅ confirmed from data/custom-fields · 🟡 strong inference · ⚪ best-guess id.

> The per-id tables below record the original mapping *analysis*. For what is actually wired up
> in the converter + engine today, see **[Implementation status](#implementation-status)** — the
> authoritative current state.

---

## Enum Type-ID → name (best evidence)

The in-game **`Guide_en` localization strings** (extracted from the APK) give each mechanic's real
behavior. The numeric `Type`-ID → name mapping is pinned by the strongest available evidence:

**Confirmed** (runtime fields / ≥98% data correlation / **in-game observation** / shipped-and-working):
- Cat: **3=ScratcherHand** (99% co-occur w/ Scratchers), **4=Scissors** (100% w/ Ropes), **8=Rocat** (98% w/ Rocats),
  **1=Disguised color** (in-game: starred cat; 1:1 paired w/ box 3 — verified zero orphans either way).
- Box: **6=CatGate** (carries `CatGates` map), **11=Carrier** (carries `Carriers` map),
  **3=Disguised color** (in-game: starred galaxy, paired w/ cat 1), **7=Veiled galaxy** (in-game: color hidden
  until `Count` cats collected), **8=Supernova Core/fuse** (in-game: fill within `Count` moves or it detonates),
  **0=Axis lock** (in-game: explicit horizontal/vertical lock via `Orientation`),
  **9=Cosmic Dust Cloud** (in-game: immobile non-absorbing blockage / sand patch).
- Block: **1=Wall** (empirical — the shipped `blockWall→wall` map renders correctly), 2/3=Lift/Tower.

**Inferred** (first-appearance order + `Count` signature + `Guide_en` behavior; medium confidence):
- Cat: 2=ExtraTime *or* Angry (Count 15–50 = seconds — both are time-based),
  5=Frozen, 6=Butterfly (Count 5–30 = move threshold), 0/7/9 ∈ {Key, Angry, Mice}.
- Box: 1=AxisLock, 2=Layer (Count=layers), 4=Lock, 5=Ice, 12=PermanentHole, 13=Mice; 9/10 tbd.

**IL2CPP enum decode — attempted, inconclusive.** Parsing the `global-metadata.dat` (v31) field
default-value blob yields a clean `byte/2` arithmetic sequence that matches the 5 confirmed gimmick
ids — *but* implies block `Wall=0`, contradicting the proven `Wall=1`. So the blob is not reliably
the enum constants (off-by-one at the low ids; likely overlapping metadata). A definitive pin would
need Il2CppDumper (requires .NET). For routing, the confirmed ids + the top-level arrays
(Groups/Scratchers/Ropes/Barricades) + the ScratcherHand/Scissors cats are solid; the box-gimmick
long-tail ids stay best-effort and are converter-solver-verified regardless of label.

> Caveat: the shipped converter's inferred ids (e.g. catExtraTime=2, boxAxisLock=1, boxLock=4,
> boxIce=5) are best-guess and may be mislabeled relative to the true enum; the levels still play
> (solver-verified), but the mechanic *name* attached may differ from DropTheCat's.

---

## Implementation status

The `Tools/DropTheCatConvert` converter emits a level only when every mechanic it uses is
supported, and the BFS solver proves the result winnable. Status of each mechanic:

**Faithfully implemented in the engine (GC-themed):** (`MechanicRegistry.registryVersion = 20`)
- **blockWall → `wall`** · **Block Tower/Lift → `queueEntrance`** (cat-stack census queue; all-doors)
- **AxisLock → `slideAxis`** (now enforced in `SlideApplier.apply` + `enumerateLegalMoves`; previously a dead field). Two DTC encodings: box gimmick **0** carries an explicit `Orientation` (0→`.row`/horizontal, 1→`.col`/vertical, v19); box gimmick **1** derives the axis from the box's bar shape.
- **Lock & CatGate → `lockMovesRemaining`** (per-cell counter: hole can't slide until it ticks to 0; lives on the `Cell` so the solver sees it)
- **ExtraTime → dropped** (the web version has no timer; levels using it were not carried over)
- **Layer → dock `capacity`** (Layered Galaxy: multi-fill, already carried by `box.Count`)
- **Groups → `slideGroup`** (v12, Binary Galaxies: linked holes slide as one unit; enforced in `SlideApplier`)
- **Scratchers → `forcefield` barrier + `clear_after`** (v13, Debris Field: nil-color barrier cells, chipped one charge per **Sweeper** cat — ScratcherHand=3, `clears_barriers` — collected; clears to floor at 0)
- **Ropes → colored `forcefield` barrier + `clear_after`** (v13, Tractor-Beam Tether: a colored barrier cut only by a matching-color **Cutter** cat — Scissors=4, `clears_barriers`; the resolver gates on `cell.color == cat.color`)
- **Barricades → `forcefield` barrier + `clear_after` + `clears_on_any_cat`** (v14, Shield Bulkhead: a breakable wall at CellPosition that shortens one charge per cat collected — ANY cat, not just a clearing one; clears to floor at 0)
- **Disguised color → `starred`** (v16, box gimmick 3 + cat gimmick 1, **paired 1:1**): a galaxy/cat rendered in its base color **+ a star**, forming a SEPARATE matching group — a starred cat docks only in a starred galaxy of its color, never a plain one. Threaded through the matching gates (`SlideApplier` mid-slide + elevator) and `BoardState.CatState` so the solver can't dedup across the disguise. (Corrects the old mis-mapping of cat-gimmick-1 as a no-op "Hidden" cat.) First intro: dtc-0110.
- **Veiled galaxy → `revealAfter`** (v17, box gimmick 7): a dock whose color + absorption are HIDDEN until `revealAfter` cats are collected (any color, anywhere). It slides but can't absorb while veiled; each cat collected ticks it down (mirrors the Barricade tick), and at 0 it reveals. Renders as a grey "?" tile + remaining-count badge. First intro: dtc-0400.
- **Supernova Core → `fuseMovesRemaining`** (v18, box gimmick 8): a fuse galaxy — a per-MOVE countdown. It must be fully filled before the fuse hits 0 or it **detonates and the level is LOST** (`ResolutionResult.Outcome.detonated`). The first loss-state mechanic: the solver prunes detonated branches in all `BFSSolver` switches + the rollout, and the UI shows a restart-only `DetonationModalView`. Renders the true color + a pulsing red/gold fuse ring + move countdown. First intro: dtc-0600.
- **Cosmic Dust Cloud → `PieceKind.cosmicDust`** (v20, box gimmick 9): an immobile, non-absorbing blockage (DTC "sand patch"). Mechanically a wall (`blocksFall`, never a sink, not slidable) so it inherits all the slide/dead-end handling; rendered as a granular stardust patch so it reads as soft debris, not a metal wall. First intro: dtc-0700.

**Solver-verified approximations** (exact DTC rule undocumented; the faithful version was high-risk
without playtest, so we map to the underlying piece and let the solver guarantee solvability):
- **Carrier → plain dock** · **Ice → plain dock** · **ColorPath → open floor** ·
  **Rocat → ordinary cat** · **Frozen → ordinary cat** · **box long-tail → plain dock**

**Not yet supported / undocumented (still flattened to a plain dock or skipped):** Dynamite, Mice,
Butterfly, Sand, PermanentHole, Star/Angry cats, and the remaining undocumented box id (10).
The deferred GC pieces `channel`/`wormhole`/`blackhole`/`arrow`/`prism` remain runtime
no-op walls. `forcefield` is live as a clearable barrier (Scratchers/Ropes) via `clear_after`.

**Throughput / shipping model:** the corpus ships via **trust-emit** — all mapped, color-feasible
conversions are emitted (the solver-verified subset carries hints; the rest are trusted faithful
conversions), and the DTC sector (id 90) is **non-gating** so a rare unsolvable trusted level can't
wall progression. Current shipped batch: **2549 levels** (orders 159–2707).

---

## A. Cat-attached gimmicks (`CatGimmickType`, lives on an individual cat)
Recovered name set (11): None, Key, Butterfly, Angry, ScratcherHand, Scissors, Frozen, ExtraTime,
Hidden, Rocat, Mice. The numeric ids below are pinned where we have a behavioral signature.

| id | Mechanic | Evidence | Maps to our engine? |
|----|----------|----------|---------------------|
| 3 ✅ | **ScratcherHand** | 99% co-occur with `Scratchers` array | NEW (see Scratchers) |
| 4 ✅ | **Scissors** | 100% co-occur with `Ropes` array | NEW (see Ropes) |
| 8 ✅ | **Rocat** | 98% co-occur with `Rocats` array | → `arrow`/`prism` (directional launch cat) |
| 2 🟡 | **ExtraTime** | gimmick `Count` = 15–50 (seconds) | ❌ DROPPED: there is no timer in the web version. |
| 5 🟡 | **Frozen** | `Count` 3–10 (taps to thaw) | → `forcefield` that clears after N hits |
| 1 ✅ | **Disguised color** (asterisk; most common, @110) | 1:1 paired with **box gimmick 3** (starred galaxy); confirmed in-game = a cat in a familiar color marked with a star, forming a distinct matching group | ✅ → cat `starred` flag (was wrongly guessed "Hidden") |
| 0 ⚪ | Key / Angry | earliest special (@70) | → locked cat needs key piece |
| 6 ⚪ | Butterfly (`Count` 5–30) | flies after N moves | NEW |
| 7 ⚪ | — | @800 | — |
| 9 ⚪ | Mice (rarest, @1000) | newest mechanic | NEW |

---

## B. Box-attached gimmicks (`BoxGimmickType`, lives on a dock)
Recovered name set (15): None, AxisLock, Layer, Lock, Butterfly, Ice, Sand, CatGate, Hidden,
Dynamite, SandLock, PermanentHole, Carrier, Mice, CountAxisLock.

| id | Mechanic | Evidence | Maps to our engine? |
|----|----------|----------|---------------------|
| 6 ✅ | **CatGate** | carries `CatGates` map `{cell: count}` | → `elevatorDoor` / gated dock |
| 11 ✅ | **Carrier** | carries `Carriers` map; box `Color` set | → `conveyor` (moves cats) |
| 0 ✅ | **Axis lock** (explicit; `Orientation` 0/1, no count) | confirmed in-game = a horizontal or vertical axis lock; Orientation picks the axis directly | ✅ → dock `slideAxis` (0→`.row`, 1→`.col`) |
| 1 🟡 | **AxisLock** (`Count` 1–5) | box slides on one axis only (axis derived from shape) | → `slideAxis` constraint on dock |
| 2 🟡 | **Layer** (`Count` 1–8) | multi-layer box, N fills to clear | → `Cell.layer` / layered `multidock` |
| 4 🟡 | Lock (`Count` 1–12) | opens after N | → `magneticLock` |
| 3 ✅ | **Disguised color** (starred galaxy, no count) | 1:1 paired with **cat gimmick 1**; confirmed in-game = a galaxy in a familiar color marked with a star = distinct matching group | ✅ → dock `starred` flag |
| 7 ✅ | **Veiled galaxy** (`Count` 1–15) | confirmed in-game = color/absorption hidden until `Count` cats collected, then reveals | ✅ → dock `reveal_after` (grey "?" until 0) |
| 8 ✅ | **Supernova Core** / fuse (`Count` 1–12) | confirmed in-game = bomb with a fuse; fill within `Count` moves or it explodes and you lose | ✅ → dock `fuse_moves_remaining` → `.detonated` loss |
| 9 ✅ | **Cosmic Dust Cloud** (bare flag) | confirmed in-game = an immobile patch of "sand" that blocks but never docks a cat | ✅ → `cosmicDust` piece (immobile, non-absorbing, wall-like) |
| 13 🟡 | Mice (`Count` 1–9) | — | NEW |
| 5,10,12 ⚪ | Ice / Dynamite / PermanentHole | no count | Ice → `forcefield` overlay that clears; Dynamite → NEW; PermanentHole → `blackhole`; rest flattened to plain dock |

Box gimmick struct: `{Type, Orientation, Color, Count, [CatGates], [Carriers]}`.

---

## C. Board-level structural systems (the big additions)

| System | First @ | Levels | Schema | Maps to our engine? |
|--------|---------|--------|--------|---------------------|
| **Groups** | 50 | 366 | `{Indexes:[boxId,…]}` — boxes linked, slide/fill together | ✅ → our `slideGroup` |
| **Block** cells | 7 | 11168 cells | `{Type: Wall\|Lift\|Tower, Direction, Cats:[…]}` | Wall → `wall`; **Tower/Lift (holds a cat stack) → `queueEntrance`** |
| **ColorPath** | 350 | 263 | per-cell color id 0–9; same-color cells form a route | ✅ → our `channel` |
| **Scratchers** | 200 | 504 | `{Cells:[…], Count}` — scratch-post region, Count scratches to clear; cleared by ScratcherHand cats | NEW |
| **Ropes** | 300 | 473 | `{Cells:[line], Color, Count}` — colored rope barrier; cut by Scissors cats | NEW (closest: `forcefield` line) |
| **Barricades** | 550 | 271 | `{CellPosition, Direction, Count}` — breakable wall on a cell edge, Count hits | NEW (breakable `wall`) |
| **Rocats** | 750 | 478 | `{Cell, Color}` — rocket-cat that launches in a direction | → `arrow`/`prism` |

`BlockType` enum = {None, Wall, Lift, Tower}. `Difficulty` enum = {Normal=0, Hard=1, SuperHard=2}.

---

## Board size
Grids run up to **11×14**. Most common: 7×11, 7×10, 8×9, 8×11. Per our board cap (≤8×13, rotate
wider 90° CW), **227 levels exceed 8×13 even after rotation** and would need redesign or dropping;
the rest fit with rotation.

## Bottom line for porting
(See [Implementation status](#implementation-status) for what's actually wired up — this section
is the original porting analysis.)
- **Implemented faithfully:** blockWall→`wall`, Block(Tower/Lift)→`queueEntrance`,
  AxisLock→`slideAxis`, Lock & CatGate→`lockMovesRemaining`,
  Groups→`slideGroup`, Layer→`capacity`, Scratchers/Ropes/Barricades→`forcefield`+`clear_after`,
  **Disguised color→`starred`**, **Veiled galaxy→`reveal_after`**, **Supernova Core→`fuse_moves_remaining`** (first loss state).
- **Shipped as solver-verified approximations:** Carrier & Ice → plain dock, ColorPath → open floor,
  Rocat & Frozen → ordinary cat. (Their faithful behaviors — channel-redirect, launch, thaw-after-N —
  remain future GC feature work atop the still-stubbed `channel`/`arrow`/`blackhole` pieces.)
- **Genuinely new mechanics still to add for full coverage:** faithful **Ice/Sand dissolving overlays**,
  **Dynamite**, **Mice**, **Butterfly**, and the remaining undocumented box id (10).
- **Timer & ExtraTime — dropped:** no timer, no time credit. Stars are moves-only.
