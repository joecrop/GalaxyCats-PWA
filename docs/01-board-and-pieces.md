> Carried over from the iOS design docs. Where this disagrees with `src/engine/` or [ARCHITECTURE.md](ARCHITECTURE.md), the code wins. Swift file names refer to the original iOS repo.

# F-01 · Board & Pieces

## Design Goal

> Define every entity that can sit on the level grid, what it's called in-fiction, what it does mechanically, and what data fields it needs. This is the single authoritative reference — if a feature is named differently elsewhere, this doc wins.

---

## Core mechanic

### The board

- Rectangular grid, integer cell coordinates `(col, row)` with `(0,0)` at top-left.
- Grid sizes range from **4×4** (tutorial) up to **6×8** (milestone levels).
- Cells may be empty or contain a piece. Cats are stationary collectibles tracked
  separately from the cell grid (`Board.cats`).

### Pieces are polyominoes

A piece is a connected group of cells that share a `piece_id`. The cells in one piece
slide together as a single unit in any direction. Single-cell (1×1) pieces are
implicit — a slidable cell with no `piece_id` is its own piece.

The early levels (around level 1 onward) introduce these shapes progressively:

| Shape | Cells | Examples |
|---|---|---|
| Singleton | 1 | `dock`, `multidock`, `block` at one cell |
| 1×2 / 2×1 | 2 | Two cells sharing a `piece_id` in a row or column |
| 1×3 / 3×1 | 3 | Three-cell bar |
| L / J | 4 | Three vertical + one horizontal at the end |
| T | 4 | Three horizontal + one perpendicular |

All cells in a piece share the same `color` (or `multidock` kind). A piece can rotate
only through level authoring — there's no in-game rotation gesture.

### Piece taxonomy — current (2026-05)

Each piece has: in-fiction name · player-facing tooltip · mechanical role.

| ID | In-fiction name | Tooltip | Mechanical role |
|---|---|---|---|
| `cat` | **Cosmic Kitten** | "Slide a matching galaxy over me" | Stationary collectible; absorbed when a same-color galaxy enters its cell |
| `dock` | **Galaxy** | "Absorbs matching-color cats" | Color-typed slidable galaxy; sweeps along its slide axis and absorbs same-color cats it passes through |
| `multidock` | **Rainbow Galaxy** | "Absorbs any color" | Slidable galaxy that absorbs cats of every color |
| `wall` | **Asteroid Wall** | "Immovable" | Blocks any slide |
| `block` | **Cargo Crate** | "Slidable obstacle" | Slidable non-absorbing piece; can clear paths or be moved out of the way |

### Piece taxonomy — deferred for redesign

The following piece kinds were defined for the original gravity model. They remain in
the `PieceKind` enum and JSON schema for ABI stability, but the current resolver treats
them as **walls** (any galaxy that tries to enter one is blocked). They will be
redefined for galaxy-relative interactions and slotted into the linear curriculum at
later level bands (see [Level Progression](stars-and-progression.md) for the indicative
introduction schedule):

| ID | Tentative redefinition (not implemented) |
|---|---|
| `forcefield` | Color-locked wall — only a matching-color galaxy can pass through. |
| `channel` | L-bend tunnel — galaxy enters from one side, exits in a 90° direction. |
| `wormhole` | Paired teleporters for galaxies (enter one, exit the other). |
| `prism` | Recolors a galaxy passing through. |
| `arrow` | One-way gate — galaxy can only enter from one direction. |
| `blackhole` | Destroys a galaxy that touches it (level fails). |

Until these are redefined and reimplemented, levels MUST NOT depend on them for
solvability. The opening levels ship with only the current pieces; per the linear
curriculum, `wall`/`block` arrive around level 25, then `channel` (~60), `forcefield`
(~110), `wormhole` (~160), `prism` (~210), `arrow` (~260), and `blackhole` (~320).

---

## Data model

### Cell

```ts
type Cell = {
  pos: { col: number; row: number };
  layer: 'floor' | 'main' | 'overlay';
  kind: PieceKind;       // one of the IDs above
  color?: ColorId;       // for dock / block / multidock (and inert: prism)
  slideAxis?: 'row' | 'col' | null; // null = fixed; non-null = axis-locked (enforced)
  slideGroup?: string;   // pieces locked to slide together as a unit
  // DropTheCat imports. lockMovesRemaining > 0 = a locked hole (Lock/CatGate) that can't slide
  // until it ticks to 0 (decremented once per move). clearAfter > 0 = a frozen/iced cell that
  // clears after N pushes (reserved — current Frozen/Ice imports map to a plain cat/dock).
  lockMovesRemaining?: number;
  clearAfter?: number;
  // The following are retained in the schema for ABI stability but unused under
  // the current resolver. See "deferred for redesign" above.
  wormholeId?: string;
  channelDir?: { in: Direction; out: Direction };
  arrowDir?: Direction;
};

type Cat = {
  id: UUID;              // generated at level load
  pos: { col: number; row: number };
  color: ColorId;
  spawnIndex?: number;   // ordering hint for level editor; ignored at runtime
};

type ColorId = 'pink' | 'yellow' | 'red' | 'orange' | 'green' | 'blue'
             | 'cyan' | 'purple' | 'white' | 'black' | 'gold' | 'iridescent';
type Direction = 'L' | 'R' | 'U' | 'D';
type PieceKind = 'cat' | 'dock' | 'wall' | 'block' | 'forcefield'
               | 'channel' | 'wormhole' | 'blackhole' | 'multidock'
               | 'arrow' | 'prism' | 'empty';
```

> **Note.** `Cat.dropDirection` was removed in 2026-05 with the resolution redesign.
> Existing level JSON that includes `drop_direction` is parsed leniently (the field is
> ignored).

### Slide direction

Pieces move **in any of the four cardinal directions** (L / R / U / D). A single drag
gesture resolves to a dominant axis (by SlideGestureMath.resolveAxis) and the sign of
the offset picks the direction. A piece with a `slideAxis` is **axis-locked** — it only
moves along that axis (enforced in `SlideApplier.apply`, so the solver's legal-move
enumeration honors it too). This backs the DropTheCat *AxisLock* import.

### Piece removal

When a piece has absorbed all the cats of its color, the piece itself is removed from
the board. This means:
- Cats absorbed → removed from `Board.cats`.
- After the slide, the resolver counts remaining cats by color. If a non-multidock
  piece has `color: X` and zero cats of color X remain (and there WAS at least one
  before the slide), its cells are cleared and a `.pieceCompleted` event is emitted.
- A `multidock` piece is removed when the board has zero cats remaining.

### Slide group semantics (legacy)

Pre-polyomino model used `slide_group` to link single-cell pieces. New levels use
`piece_id` directly. `slide_group` is retained for backward compat but is not used by
the new resolver.

A `slideGroup` ties pieces together so they slide as one unit (e.g., a row of three docks fused into a single sliding bar). All members must share a `slideAxis`. The group's effective collision is the union of its bounding cells.

---

## Per-piece behavior contracts

### `cat`

- Stationary collectible — never moves on its own.
- Absorbed when a galaxy of matching color (or a `multidock`) enters its cell during a
  slide.
- Acts as an **obstacle** to mismatched-color galaxies — a galaxy attempting to enter
  the cat's cell is blocked one cell short.

### `dock` (Galaxy)

- Color-typed.
- Slidable along `slideAxis`.
- During a slide, advances cell-by-cell. Each step that enters:
  - a cell with a same-color cat → absorbs the cat, continues.
  - a cell with a different-color cat → stops the galaxy.
  - an empty cell → enters.
  - any other piece → stops the galaxy.

### `multidock` (Rainbow Galaxy)

- Absorbs **only iridescent** ("rainbow") cats — wrong-color cats block it just like a
  regular dock. Pair a multidock with iridescent cats for sweep puzzles.
- Removed from the board once all iridescent cats are absorbed.

### Per-piece capacity (optional)

Each galaxy may declare an absorption **`capacity`** — a positive integer N meaning
"this galaxy can absorb at most N cats before it's removed." When set:

- Every absorbed cat decrements the piece's remaining capacity by 1.
- When capacity reaches 0, the piece is removed from the board (a `.pieceCompleted`
  event fires), even if other cats of its color remain.
- A piece at 0 capacity is **full** — even matching-color cats block it (they sit one
  cell short, like a wrong-color cat would).

Use capacities to distribute cats across multiple same-color galaxies. Example: 5 pink
cats with two pink galaxies (capacities 2 and 3) — each galaxy must end the level
with all of its quota absorbed.

If a piece omits `capacity`, the legacy "remove all galaxies of color X when no
matching cats remain" rule applies (good for single-galaxy-per-color levels).

### Cat placement rule

Cats and pieces never share a cell. The level loader and validator reject any level
where a `cats[]` entry sits at the same `(col, row)` as a `pieces[]` entry.

### `block`

- Slidable, non-absorbing. Useful as a movable obstacle or as part of a `slide_group`
  that ties a galaxy to a non-absorbing partner.

### `wall`

- Fixed terrain. Blocks all slides.

### Deferred pieces

`forcefield`, `channel`, `wormhole`, `blackhole`, `arrow`, `prism` — behave as walls
under the current resolver. See "Piece taxonomy — deferred for redesign" above.

---

## Visual rules (linked to [Art Direction](../art/visual-direction.md))

| Piece | Silhouette identifier (must be unique at 64px) |
|---|---|
| `cat` | Round head with two ears, idle bob |
| `dock` | Concave half-moon glow, color tinted |
| `wall` | Jagged rock outline |
| `block` | Square crate with bolts |
| `forcefield` | Hex pattern, semi-transparent |
| `channel` | Curved arrow inset |
| `wormhole` | Swirling spiral |
| `blackhole` | Concentric rings with lensing |
| `multidock` | Rainbow-edge dock |
| `arrow` | Triangle inset, directional |
| `prism` | Faceted gem |

---

## Sharp edges

- **Don't introduce more piece types than necessary.** Each new type doubles QA load. Launch caps at the 11 listed; new types require a vote in the design pillar review.
- **Color contrast for accessibility.** All 12 colors must be distinguishable with deuteranopia simulation; we add a **shape token** in the corner of each colored piece in the Accessibility mode (see [Accessibility](15-settings-accessibility.md)).
- **Slidable wormholes** create non-deterministic puzzles — designers must verify a unique solution with the solver before shipping a level using them.

---

## LoQ

| Layer | Content | Status |
|---|---|---|
| Core | `cat`, `dock`, `wall`, `block` (4 pieces) — solve any tutorial level | TODO |
| Expected | + `forcefield`, `channel`, `wormhole`, `blackhole` | TODO |
| Desired | + `multidock`, `arrow`, `prism` | TODO |
| Aspirational | Slidable channels & wormholes; multi-cat-color cats | Future |

## Change log

| Version | Date | Change |
|---|---|---|
| 0.4 | 2026-06-14 | DropTheCat mechanic compatibility: `slideAxis` is now **enforced** (axis-locked pieces); added `lockMovesRemaining` (locked-hole counter, Lock/CatGate) and reserved `clearAfter` (frozen-clears-after-N). Deferred pieces (channel/wormhole/blackhole/arrow/prism/forcefield) remain walls. |
| 0.3 | 2026-06-13 | Linear-flow pivot: reframed "Sector N introduces …" language as level-number bands per the linear curriculum (see F-05). Piece taxonomy unchanged. |
| 0.2 | 2026-05 | Replaced gravity model with slide-time absorption. Cats are stationary. Removed `Cat.dropDirection`. Marked `forcefield`/`channel`/`wormhole`/`prism`/`arrow`/`blackhole` as deferred (treated as walls until redefined). |
| 0.1 | 2026-05-25 | Initial draft |
