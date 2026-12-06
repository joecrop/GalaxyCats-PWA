// Port of Swift `Resolver.applyAndResolve`: slide + per-move counters + outcome.
import { idx } from './board';
import { applyElevatorPickups, applySlide, removeCompleted } from './slide';
import type { Absorbed, Board, Cat, Dir, Move, ResolveResult, Shift } from './types';
import { emptyCell } from './board';

/** Barricade / Shield Bulkhead: forcefield with `anyCat` loses charge per cat collected. */
export function tickClearsOnAnyCat(b: Board, collected: number) {
  if (collected <= 0) return;
  for (const c of b.cells) {
    if (c.kind !== 'forcefield' || !c.anyCat || !c.clear || c.clear <= 0) continue;
    b.cells[idx(b, c.col, c.row)] = c.clear - collected <= 0 ? emptyCell(c.col, c.row) : { ...c, clear: c.clear - collected };
  }
}

/** Cutter/Sweeper cats chip barriers: colorless debris by any clearing cat, colored tethers only by matching scissors. */
export function cutTethers(b: Board, cutters: Cat[]) {
  for (const cat of cutters) {
    if (!cat.clearsBarriers) continue;
    for (const c0 of b.cells.slice()) {
      const c = b.cells[idx(b, c0.col, c0.row)]!;
      if (c.kind !== 'forcefield' || c.anyCat || !c.clear || c.clear <= 0) continue;
      if (!(c.color === undefined || c.color === cat.barrierColor)) continue;
      b.cells[idx(b, c.col, c.row)] = c.clear - 1 <= 0 ? emptyCell(c.col, c.row) : { ...c, clear: c.clear - 1 };
    }
  }
}

/** Locked docks count down per GALAXY cleared; at 0 they can slide. */
export function tickLocks(b: Board, galaxies: number) {
  if (galaxies <= 0) return;
  for (const c of b.cells) {
    if (c.lock === undefined || c.lock <= 0) continue;
    const left = Math.max(0, c.lock - galaxies);
    const { lock: _drop, ...rest } = c;
    b.cells[idx(b, c.col, c.row)] = left === 0 ? rest : { ...c, lock: left };
  }
}

/** Veiled galaxies reveal after N galaxies are cleared. */
export function tickVeils(b: Board, galaxies: number) {
  if (galaxies <= 0) return;
  for (const c of b.cells) {
    if (c.reveal === undefined || c.reveal <= 0) continue;
    const left = Math.max(0, c.reveal - galaxies);
    const { reveal: _drop, ...rest } = c;
    b.cells[idx(b, c.col, c.row)] = left === 0 ? rest : { ...c, reveal: left };
  }
}

/** Supernova fuses: count down per galaxy cleared; at 0 with its galaxy still unfilled -> detonation (loss). */
export function tickFuses(b: Board, galaxies: number): string | undefined {
  if (galaxies <= 0) return undefined;
  let detonated: string | undefined;
  for (const c of b.cells) {
    if (c.fuse === undefined || c.fuse <= 0) continue;
    const left = c.fuse - galaxies;
    const { fuse: _drop, ...rest } = c;
    b.cells[idx(b, c.col, c.row)] = left <= 0 ? rest : { ...c, fuse: left };
    if (left <= 0 && c.pieceId !== undefined && (b.caps[c.pieceId] ?? 0) > 0) detonated ??= c.pieceId;
  }
  return detonated;
}

/** A galaxy that ends its move on a prism takes the prism's color. */
export function applyPrisms(b: Board, pieceId: string | undefined) {
  if (pieceId === undefined || b.fixtures.size === 0) return;
  for (const c of b.cells) {
    if (c.pieceId !== pieceId || c.kind !== 'dock') continue;
    const fx = b.fixtures.get(idx(b, c.col, c.row));
    if (fx?.kind !== 'prism' || fx.color === undefined) continue;
    for (const g of b.cells) if (g.pieceId === pieceId) b.cells[idx(b, g.col, g.row)] = { ...g, color: fx.color };
    return;
  }
}

/** True when some remaining cat can never be collected: fewer galaxy slots of its color (and star) are left than cats. */
export function isStranded(b: Board): boolean {
  const supply = new Map<string, number>();
  const seen = new Set<string>();
  for (const c of b.cells) {
    if (c.kind !== 'dock' || c.pieceId === undefined || seen.has(c.pieceId)) continue;
    seen.add(c.pieceId);
    const k = `${c.color}|${c.starred ? 1 : 0}`;
    supply.set(k, (supply.get(k) ?? 0) + (b.caps[c.pieceId] ?? 0));
  }
  const need = new Map<string, number>();
  for (const t of b.cats) { const k = `${t.color}|${t.starred ? 1 : 0}`; need.set(k, (need.get(k) ?? 0) + 1); }
  for (const [k, n] of need) if (n > (supply.get(k) ?? 0)) return true;
  return false;
}

/**
 * One player move. Order matches the Swift gameplay path (`LevelRunner.applyCompositeMove`), not the single-move
 * solver path: slide (no removal) -> elevator pickups -> vacate finished galaxies -> counters from the whole move's
 * totals. This way a galaxy that is filled by an elevator pickup disappears immediately instead of lingering as a
 * blocker until the next slide.
 */
export function applyAndResolve(move: Move, board: Board): ResolveResult {
  return applyAndResolveLegs({ col: move.col, row: move.row }, [{ dir: move.dir, mag: move.mag }], board);
}

/**
 * One player action made of several single-axis legs (a free drag, e.g. left, down, left). The piece is tracked by id
 * between legs; a leg that cannot move at all ends the route. Legs run without the removal pass, so a galaxy that
 * fills mid-route keeps sliding to the release point; then pickups, removal and counters run once for the whole move.
 */
export function applyAndResolveLegs(anchor: { col: number; row: number }, legs: { dir: Dir; mag: number }[], board: Board): ResolveResult {
  const pieceId = board.cells[idx(board, anchor.col, anchor.row)]?.pieceId;
  let cur = board;
  let at = { ...anchor };
  const absorbed0: Absorbed[] = [];
  const asteroidShifts: Shift[] = [];
  const conveyorShifts: (Shift & { dir: Dir })[] = [];
  const switchesFlipped: { lane: string; dir: Dir }[] = [];
  const destroyed: string[] = [];
  let moved = false;
  for (const leg of legs) {
    const slide = applySlide({ col: at.col, row: at.row, dir: leg.dir, mag: leg.mag }, cur, false);
    if (slide.steps === 0) break;
    moved = true;
    cur = slide.board;
    absorbed0.push(...slide.absorbed);
    asteroidShifts.push(...slide.asteroidShifts);
    conveyorShifts.push(...slide.conveyorShifts);
    switchesFlipped.push(...slide.switchesFlipped);
    destroyed.push(...slide.destroyed);
    const here = pieceId === undefined ? undefined : cur.cells.find(c => c.pieceId === pieceId);
    if (!here) break;
    at = { col: here.col, row: here.row };
  }
  if (!moved) {
    return { board, legal: false, outcome: board.cats.length === 0 ? { kind: 'won' } : { kind: 'ongoing' }, absorbed: [], removed: [], asteroidShifts: [], conveyorShifts: [], switchesFlipped: [], destroyed: [] };
  }
  const nb = cur;
  applyPrisms(nb, pieceId);
  const absorbed: Absorbed[] = [...absorbed0, ...applyElevatorPickups(nb)];
  const removed = removeCompleted(nb);

  // Counters use the whole move's totals: cats before vs after (slide, cascade and pickups all count).
  const surviving = new Set(nb.cats.map(c => c.id));
  const collected = board.cats.length - nb.cats.length;
  cutTethers(nb, board.cats.filter(c => c.clearsBarriers && !surviving.has(c.id)));
  tickClearsOnAnyCat(nb, collected);
  let detonated: string | undefined;
  if (removed.length > 0) {
    tickVeils(nb, removed.length);
    tickLocks(nb, removed.length);
    if (nb.cats.length > 0) detonated = tickFuses(nb, removed.length);
  }

  const base = { board: nb, legal: true, absorbed, removed, asteroidShifts, conveyorShifts, switchesFlipped, destroyed };
  if (nb.cats.length === 0) return { ...base, outcome: { kind: 'won' } };
  if (detonated !== undefined) return { ...base, outcome: { kind: 'detonated', pieceId: detonated } };
  if (destroyed.length > 0 && isStranded(nb)) return { ...base, outcome: { kind: 'stranded' } };
  return { ...base, outcome: { kind: 'ongoing' } };
}

/**
 * Swift's single-move SOLVER path (`Resolver.applyAndResolve`): the removal pass runs BEFORE elevator pickups, so a
 * galaxy filled by a pickup lingers (capacity 0, still slidable) until the next slide. Real play does not behave like
 * this (see `applyAndResolve`). Kept only so the Swift solver's recorded solutions can be replayed exactly as a
 * fidelity test of the port; do not use it for gameplay.
 */
export function applyAndResolveLegacy(move: Move, board: Board): ResolveResult {
  const slide = applySlide(move, board, true);
  if (slide.steps === 0) {
    return { board, legal: false, outcome: board.cats.length === 0 ? { kind: 'won' } : { kind: 'ongoing' }, absorbed: [], removed: [], asteroidShifts: [], conveyorShifts: [], switchesFlipped: [], destroyed: [] };
  }
  const nb = slide.board;
  const absorbed: Absorbed[] = [...slide.absorbed, ...applyElevatorPickups(nb)];
  // Only cats absorbed by the slide itself drive the counters (pickup cats do not), matching Swift.
  const clearing = slide.absorbed
    .map(a => board.cats.find(c => c.id === a.catId && c.clearsBarriers))
    .filter((c): c is Cat => c !== undefined);
  cutTethers(nb, clearing);
  if (slide.absorbed.length > 0) tickClearsOnAnyCat(nb, slide.absorbed.length);
  if (slide.removed.length > 0) {
    tickVeils(nb, slide.removed.length);
    tickLocks(nb, slide.removed.length);
  }
  const base = {
    board: nb, legal: true, absorbed, removed: slide.removed, asteroidShifts: slide.asteroidShifts,
    conveyorShifts: slide.conveyorShifts, switchesFlipped: slide.switchesFlipped, destroyed: slide.destroyed,
  };
  if (nb.cats.length === 0) return { ...base, outcome: { kind: 'won' } };
  const pid = tickFuses(nb, slide.removed.length);
  if (pid !== undefined) return { ...base, outcome: { kind: 'detonated', pieceId: pid } };
  return { ...base, outcome: { kind: 'ongoing' } };
}
