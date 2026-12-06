# Architecture

A static site: TypeScript, Vite, Preact for menus, one `<canvas>` for the board. No backend, no accounts, no analytics,
no ads, no purchases. It is hosted on GitHub Pages and installs as a PWA.

```
src/
  engine/    pure rules, no DOM. types, board (build + helpers), slide (apply/enumerate/pickups), resolver
             (per-move counters + outcome), solver (BFS), game (one attempt: undo, moves, stars)
  levels/    pack-format (encoding shared with the converter), loader (fetch packs), verify, mechanics (intro cards)
  render/    palette, draw (every piece, procedural), board-view (layout, drag input, animations)
  systems/   save (localStorage + export/import), audio (Web Audio synth), haptics (vibrate)
  ui/        App (routing, save state, update toast), Home (level select, settings), LevelScreen (HUD + overlays)
tools/       convert-levels.ts (old repo -> packs), verify-levels.ts, make-icons.py
tests/       vitest: engine mechanics, Swift parity, level data, save, mechanics
e2e/         one Playwright smoke test (system Chrome): play, persist, offline
```

## The engine

`applySlide(move, board)` is a port of the Swift `SlideApplier`. It never mutates its input, and boards share immutable
cell objects, so undo is just a stack of boards. `applyAndResolve` adds the per-move bookkeeping (barrier cuts,
lock/veil/fuse countdowns) and the outcome (`ongoing`, `won`, or `detonated`, the only loss).

Only the piece kinds that occur in the shipped levels are ported. Swift-only kinds that no level uses (rotators,
auditors, magnetic locks, multidocks, (the old Swift-only ones) are not in the web engine.

### Two resolvers

The Swift app had two slightly different move paths, and so does this port:

- `applyAndResolve` is the **gameplay** path. Order: slide, elevator pickups, remove filled galaxies, then count
  cats collected from the whole move. A galaxy filled by an elevator disappears immediately. The game and the solver
  both use it.
- `applyAndResolveLegacy` is the Swift **solver** path, where removal ran before pickups so a galaxy filled by an
  elevator lingered until the next slide. Kept only so the Swift solver's recorded solutions can be replayed exactly.

## How it is verified

- **Swift parity** (`tests/parity.test.ts`): 173 levels ship with solutions produced by the Swift BFS solver. Each is
  replayed move for move under the legacy rules and must win. They are replayed again under gameplay rules, re-aiming
  moves whose galaxy has vanished, and must still win. These levels cover elevators, barriers, locks, veils, fuses,
  starred groups, slide groups, axis locks, comets and dust.
- **Mechanic tests** (`tests/engine.test.ts`): every mechanic, including conveyors (ported from the Swift suite),
  asteroids and wells, which the recorded solutions do not cover. A purity test checks no move mutates its input.
- **Level data** (`tests/levels.test.ts`, `tests/corpus.test.ts`): structure, board cap, rotated level, and a necessary
  solvability condition (enough galaxy capacity per color group) for all 2,701 levels.
- **Hand-made levels** (`tests/handmade.test.ts`): wherever BFS finishes in a small budget it must match the generator's
  move bound.
- **Not proven:** 2,284 of the converted Drop the Cat levels were imported without a full solver proof. Skip Level exists
  for that reason.

## Level data

54 MB of verbose JSON became about 6 MB of packs (about 0.7 MB gzipped) fetched 100 levels at a time. See
[level-format.md](level-format.md). One source level (`4-32`, 11 x 11) cannot fit the 8 x 13 board cap even rotated and
was left out; `4-15` (9 x 7) was rotated to 7 x 9.

## PWA and hosting

`vite-plugin-pwa` generates the manifest and a Workbox service worker. The app shell and `levels/index.json` are
precached. Level packs are cached the first time they are fetched, or all at once with Settings > Save all levels
for offline. A new deployment shows an "update available" toast. `.github/workflows/deploy.yml` runs the tests and the build,
then publishes `dist/` to Pages with `BASE=/<repo-name>/`.

iOS notes: no vibration (the call is a silent no-op), audio starts on the first touch, and Safari can clear site data
for a web app that has not been opened for a long time, so Settings has Export/Import progress.

## Free drag

`BoardView` lets the piece follow the finger in any direction. On a scratch board it walks toward the finger one cell at a time, taking a step only if `applySlide` allows it (it tries the dominant axis first, then the other, so it rounds corners). If the finger comes back past the last step, that step is undone. On release the route is merged into legs (`{dir, mag}`) and committed with `Game.applyLegs` / `applyAndResolveLegs`. Legs run without the removal pass, then pickups, removal and counters run once, so the whole drag is one counted move and one undo step, as on iOS.

## Cat sprites

Cats are painted helmet-kitten sprites, not vector shapes. `public/cats/helm-atlas.webp` holds one row per `COLORS` index, 24 idle frames per row (120 x 138 px each). `tools/make-cat-atlas.py` builds it from the painted-rig bake sheets; every colour is a whole-cat recolor (main fur in the colour, patches a lighter tint), baked from the painted-rig sheets. `src/render/cat-sprites.ts` loads the atlas and `draw.cat` blits the frame for the current time (offset per cat id so they do not move in sync). Hidden-colour cats and any load failure fall back to the old vector cat. The board redraws at about 12 fps while idle, and `prefers-reduced-motion` freezes the cats on frame 0.

## Galaxy look

`draw.galaxyCell` paints a black body with a glittering colored edge: inner rim light, five drifting nebula clouds (hue-shifted around the piece colour), three lanes of stardust streaming around the rim (inner lanes faster), one travelling glint, and a thin edge line. Sides that join another cell of the same piece fade to black with no edge, so a multi-cell piece reads as one body. Concave corners (joined on two sides, diagonal cell missing) get a filler fillet with the same radius as the outer corners, and the two open edges that meet there stop short so the outline bends smoothly. All randomness is hashed from the piece id, so the pattern does not reshuffle when a piece moves. The board redraws at about 20 fps while idle.

## Absorb animation

When a galaxy takes a cat, the cat stays at full size and drawn above the galaxy while the galaxy slides in, then falls into the nearest matching galaxy cell: it drifts toward it with an accelerating ease, shrinks, spins slightly, fades in the last 30 %, and a spark burst fires at that moment (`addAbsorb` in `board-view.ts`).

## Board pieces (art.ts)
Animated procedural art for walls (hull plating), frozen comets (ice), asteroids (shaded rock), gravity wells (inflow spiral), cosmic dust (drifting motes), supernova fuse (countdown ring), locks (force bubble), hidden cats (cloaked orb) and the star badge (glossy star) lives in `src/render/art.ts`. `BoardView.draw` calls `setClock(now)` once per frame so the piece functions animate without a time argument; `draw.ts` wraps them with the old signatures. HUD, result and level-list stars use the SVG `src/ui/Star.tsx`.

## Floor fixtures (arrow, prism, wormhole, channel, black hole)
Five mechanics that exist only in the web game (the old docs left them undefined). They live in `Board.fixtures` (cell index -> cell) so they survive a galaxy sitting on them, like conveyors. Rules, all in `applySlide`/`applyAndResolveLegs`:
- **Arrow gate** (`conv`): can only be entered moving in that direction.
- **Prism** (`co`): a galaxy that *ends its move* on it takes its color (`applyPrisms`); sliding over does nothing.
- **Wormhole** (`wh` pair id): entering one cell moves the whole galaxy to the twin and the slide continues; illegal if any cell has no room at the exit. `SlideResult.dx/dy` is the real displacement.
- **Channel** (`ent` entry move direction, `conv` exit): enter only with `ent`; a galaxy on it is carried out `conv` like a conveyor.
- **Black hole**: a galaxy that touches it is destroyed (capacity lost). If the remaining galaxies cannot take every cat, the outcome is `stranded` (a loss; the solver prunes it). Drag previews pass `scratch = true`, so the galaxy only dies on release.
The 149 levels for them are generated by `tools/gen-fixture-levels.ts` (random build + BFS, fixture must matter) into `data/gen/`, and merged into the packs by `tools/insert-levels.ts` (ids `gc-*`, idempotent), which also regenerates `SECTION_STARTS`.
