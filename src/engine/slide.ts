// Port of Swift `SlideApplier`. Pure: (move, board) -> new board. Never mutates its input.
import { cellAt, emptyCell, idx, inBounds, isSlidable, shallowClone } from './board';
import { ALL_DIRS, DELTA, FIXTURE_KINDS, OPPOSITE, type Absorbed, type Board, type Cat, type Cell, type Dir, type Move, type Shift, type SlideResult } from './types';

const key = (c: number, r: number) => (r + 16) * 64 + (c + 16);
const noop = (board: Board): SlideResult => ({
  board, steps: 0, absorbed: [], removed: [], asteroidShifts: [], wellsConsumed: [], conveyorShifts: [], switchesFlipped: [],
  destroyed: [], dx: 0, dy: 0,
});

interface Pos { col: number; row: number }

/** All cells of the slide unit containing `anchor`: same piece id, plus same slide group (binary galaxies). */
export function pieceCells(anchor: Cell, b: Board): Pos[] {
  const id = anchor.pieceId;
  const group = anchor.slideGroup;
  if (id === undefined && group === undefined) return [anchor];
  const out: Pos[] = [];
  for (const c of b.cells) {
    if ((id !== undefined && c.pieceId === id) || (group !== undefined && c.slideGroup === group)) out.push(c);
  }
  return out.length ? out : [anchor];
}

interface Galaxy { pieceId?: string; color?: number; starred: boolean; reveal: number }

function catMatches(g: Galaxy | undefined, cat: Cat) {
  if ((g?.reveal ?? 0) > 0) return false; // veiled galaxy slides but cannot absorb
  return g?.color === cat.color && (g?.starred ?? false) === cat.starred;
}

function floorUnder(b: Board, col: number, row: number): Cell {
  const i = idx(b, col, row);
  const fx = b.fixtures.get(i);
  if (fx) return fx;
  const conv = b.conveyors.get(i);
  if (conv) return { kind: 'conveyor', col, row, conv: conv.dir, lane: conv.lane };
  const target = b.switches.get(i);
  if (target !== undefined) return { kind: 'conveyor_switch', col, row, targetLane: target };
  return emptyCell(col, row);
}

function flipLane(b: Board, lane: string): { lane: string; dir: Dir } | undefined {
  let newDir: Dir | undefined;
  let copied = false;
  for (const [i, st] of b.conveyors) {
    if (st.lane !== lane) continue;
    if (!copied) { b.conveyors = new Map(b.conveyors); copied = true; }
    const flipped = OPPOSITE[st.dir];
    newDir ??= flipped;
    b.conveyors.set(i, { dir: flipped, lane: st.lane });
    const cell = b.cells[i]!;
    if (cell.kind === 'conveyor') b.cells[i] = { ...cell, conv: flipped };
  }
  return newDir ? { lane, dir: newDir } : undefined;
}

function tryPushChain(
  b: Board, start: Pos, dc: number, dr: number,
  asteroids: Set<number>, anchors: Set<number>, wells: Set<number>,
  cats: Cat[], current: Set<number>, next: Set<number>, absorbedIds: Set<number>,
): { shifts: Shift[]; well?: Pos } | null {
  const chain: Pos[] = [];
  let c = start.col, r = start.row;
  while (asteroids.has(key(c, r))) { chain.push({ col: c, row: r }); c += dc; r += dr; }
  if (!inBounds(b, c, r)) return null;
  const k = key(c, r);
  if (anchors.has(k)) return null;
  if (current.has(k) || next.has(k)) return null;
  if (cats.some(t => t.col === c && t.row === r && !absorbedIds.has(t.id))) return null;
  const kind = cellAt(b, c, r)?.kind ?? 'empty';
  const isWell = wells.has(k);
  if (kind === 'empty') { /* ok */ }
  else if (kind === 'drift_well' && isWell) { /* well consumes the trailing asteroid */ }
  else return null;
  return {
    shifts: chain.map(p => ({ fromCol: p.col, fromRow: p.row, toCol: p.col + dc, toRow: p.row + dr })),
    well: kind === 'drift_well' && isWell ? { col: c, row: r } : undefined,
  };
}

/** Cells a wormhole exit may land a galaxy on. */
const EXIT_OK = new Set(['empty', 'prism', 'wormhole', 'conveyor', 'conveyor_switch']);

/**
 * Apply one slide. `removePieces`: vacate galaxies at capacity 0 immediately. `cascade`: run the conveyor/channel auto-push.
 * `scratch`: a drag preview, where a black hole does not swallow the galaxy yet (that happens when the drag is released).
 */
export function applySlide(move: Move, board: Board, removePieces = true, cascade = true, scratch = false): SlideResult {
  if (!inBounds(board, move.col, move.row)) return noop(board);
  const anchorCell = board.cells[idx(board, move.col, move.row)]!;
  if (!isSlidable(anchorCell) || move.mag <= 0) return noop(board);

  const moving = pieceCells(anchorCell, board);
  if (moving.length === 0) return noop(board);
  for (const p of moving) {
    const ax = board.cells[idx(board, p.col, p.row)]!.slideAxis;
    if (ax && !(ax === 'row' ? move.dir === 'L' || move.dir === 'R' : move.dir === 'U' || move.dir === 'D')) return noop(board);
  }
  const [dc, dr] = DELTA[move.dir];

  let current: Pos[] = moving.map(p => ({ col: p.col, row: p.row }));
  let currentKeys = new Set(current.map(p => key(p.col, p.row)));
  let cats = board.cats;
  let caps = board.caps;
  const absorbedAll: Absorbed[] = [];
  const switchLanes: string[] = [];
  let steps = 0;
  let tdc = 0, tdr = 0; // total displacement (a wormhole jump adds to it)
  let swallowed = false;
  const movingPieceId = anchorCell.pieceId;

  const asteroids = new Set<number>(), anchors = new Set<number>(), wells = new Set<number>();
  for (const c of board.cells) {
    if (c.kind === 'drift_asteroid') asteroids.add(key(c.col, c.row));
    else if (c.kind === 'anchor_asteroid') anchors.add(key(c.col, c.row));
    else if (c.kind === 'drift_well') wells.add(key(c.col, c.row));
  }
  // Identity trace: one shift per asteroid (origin -> final), however many steps it took.
  const asteroidByCurrent = new Map<number, Pos>();
  for (const k of asteroids) asteroidByCurrent.set(k, { col: (k % 64) - 16, row: Math.floor(k / 64) - 16 });
  const finalAsteroid = new Map<number, { origin: Pos; to: Pos; consumed: boolean }>();

  let galaxyByKey = new Map<number, Galaxy>();
  for (const p of moving) {
    const c = board.cells[idx(board, p.col, p.row)]!;
    galaxyByKey.set(key(p.col, p.row), { pieceId: c.pieceId, color: c.color, starred: c.starred ?? false, reveal: c.reveal ?? 0 });
  }

  for (let s = 0; s < move.mag; s++) {
    const nextList: Pos[] = [];
    const nextKeys = new Set<number>();
    for (const p of current) {
      const np = { col: p.col + dc, row: p.row + dr };
      const k = key(np.col, np.row);
      if (!nextKeys.has(k)) { nextKeys.add(k); nextList.push(np); }
    }
    let legal = true;
    let stepCaps = caps;
    let capsCopied = false;
    const stepAbsorbed: Absorbed[] = [];
    const stepAbsorbedIds = new Set<number>();
    const stepShifts: Shift[] = [];
    const stepWells: Pos[] = [];
    const stepLanes: string[] = [];
    let jump: { dc: number; dr: number } | undefined;
    let hole = false;

    for (const np of nextList) {
      if (!inBounds(board, np.col, np.row)) { legal = false; break; }
      const nk = key(np.col, np.row);
      if (currentKeys.has(nk)) continue;
      const target = board.cells[idx(board, np.col, np.row)]!;
      const i = idx(board, np.col, np.row);

      if (target.kind === 'conveyor_switch') {
        const t = board.switches.get(i) ?? target.targetLane;
        if (t !== undefined) stepLanes.push(t);
        continue;
      }
      if (target.kind === 'conveyor') continue;
      if (FIXTURE_KINDS.has(target.kind)) {
        if (target.kind === 'arrow' && move.dir !== target.conv) { legal = false; break; }
        if (target.kind === 'channel' && move.dir !== target.ent) { legal = false; break; }
        if (target.kind === 'blackhole' && !scratch) hole = true;
        if (target.kind === 'wormhole' && target.pair !== undefined && !jump) {
          let partner: Cell | undefined;
          for (const f of board.fixtures.values()) if (f.kind === 'wormhole' && f.pair === target.pair && (f.col !== np.col || f.row !== np.row)) { partner = f; break; }
          if (!partner) { legal = false; break; }
          jump = { dc: partner.col - np.col, dr: partner.row - np.row };
        }
        continue;
      }
      if (target.kind === 'drift_well') legal = false; // only an asteroid pushed onto a well clears it
      else if (board.switches.has(i)) stepLanes.push(board.switches.get(i)!); // switch hidden under a galaxy
      if (!legal) break;

      if (asteroids.has(nk)) {
        const push = tryPushChain(board, np, dc, dr, asteroids, anchors, wells, cats, currentKeys, nextKeys, stepAbsorbedIds);
        if (!push) { legal = false; break; }
        stepShifts.push(...push.shifts);
        if (push.well) stepWells.push(push.well);
        continue;
      }
      if (target.kind === 'anchor_asteroid') { legal = false; break; }
      if (target.kind === 'queue_entrance') { legal = false; break; }

      const cat = cats.find(t => t.col === np.col && t.row === np.row && !stepAbsorbedIds.has(t.id));
      if (cat) {
        // The galaxy entering this cell is the moving cell one step back (a grouped move may mix galaxies).
        const g = galaxyByKey.get(key(np.col - dc, np.row - dr));
        if (!catMatches(g, cat)) { legal = false; break; }
        if (g?.pieceId !== undefined) {
          const cap = stepCaps[g.pieceId] ?? 0;
          if (cap <= 0) { legal = false; break; }
          if (!capsCopied) { stepCaps = { ...stepCaps }; capsCopied = true; }
          stepCaps[g.pieceId] = cap - 1;
        }
        stepAbsorbed.push({ catId: cat.id, color: cat.color, col: np.col, row: np.row });
        stepAbsorbedIds.add(cat.id);
        continue;
      }

      if (target.kind !== 'empty') {
        // An asteroid cell already pushed away earlier in this slide is passable.
        if (target.kind === 'drift_asteroid' && !asteroids.has(nk)) continue;
        legal = false; break;
      }
    }
    if (!legal) break;

    // A wormhole carries the whole galaxy to its twin: every cell must find room there.
    if (jump) {
      for (const np of nextList) {
        const qc = np.col + jump.dc, qr = np.row + jump.dr;
        const qk = key(qc, qr);
        if (!inBounds(board, qc, qr)) { legal = false; break; }
        if (currentKeys.has(qk) || nextKeys.has(qk)) continue;
        if (!EXIT_OK.has(board.cells[idx(board, qc, qr)]!.kind) || cats.some(t => t.col === qc && t.row === qr && !stepAbsorbedIds.has(t.id))) { legal = false; break; }
      }
      if (!legal) break;
    }

    // Commit the step.
    if (stepAbsorbed.length) cats = cats.filter(t => !stepAbsorbedIds.has(t.id));
    caps = stepCaps;
    const consumed = new Set(stepWells.map(w => key(w.col, w.row)));
    for (const sh of stepShifts) {
      const fromK = key(sh.fromCol, sh.fromRow), toK = key(sh.toCol, sh.toRow);
      asteroids.delete(fromK);
      const origin = asteroidByCurrent.get(fromK) ?? { col: sh.fromCol, row: sh.fromRow };
      asteroidByCurrent.delete(fromK);
      if (consumed.has(toK)) {
        anchors.add(toK); wells.delete(toK);
        finalAsteroid.set(key(origin.col, origin.row), { origin, to: { col: sh.toCol, row: sh.toRow }, consumed: true });
      } else {
        asteroids.add(toK);
        asteroidByCurrent.set(toK, origin);
        finalAsteroid.set(key(origin.col, origin.row), { origin, to: { col: sh.toCol, row: sh.toRow }, consumed: false });
      }
    }
    absorbedAll.push(...stepAbsorbed);
    switchLanes.push(...stepLanes);
    let sdc = dc, sdr = dr;
    if (jump) {
      sdc += jump.dc; sdr += jump.dr;
      current = nextList.map(p => ({ col: p.col + jump!.dc, row: p.row + jump!.dr }));
      currentKeys = new Set(current.map(p => key(p.col, p.row)));
    } else {
      current = nextList;
      currentKeys = nextKeys;
    }
    const shifted = new Map<number, Galaxy>();
    for (const [k, v] of galaxyByKey) shifted.set(k + sdr * 64 + sdc, v);
    galaxyByKey = shifted;
    tdc += sdc; tdr += sdr;
    steps++;
    if (hole) { swallowed = true; break; }
  }

  if (steps === 0) return noop(board);

  const asteroidShifts: Shift[] = [];
  const wellsConsumed: Pos[] = [];
  for (const st of finalAsteroid.values()) {
    asteroidShifts.push({ fromCol: st.origin.col, fromRow: st.origin.row, toCol: st.to.col, toRow: st.to.row });
    if (st.consumed) wellsConsumed.push(st.to);
  }

  let nb = shallowClone(board);
  nb.cats = cats;
  nb.caps = { ...caps }; // never share the parent's capacity table: pickups and removal mutate it

  const originals = moving.map(p => board.cells[idx(board, p.col, p.row)]!);
  for (const p of moving) nb.cells[idx(nb, p.col, p.row)] = floorUnder(nb, p.col, p.row);
  const sc = tdc, sr = tdr;
  if (!swallowed) for (const o of originals) {
    const col = o.col + sc, row = o.row + sr;
    nb.cells[idx(nb, col, row)] = { ...o, col, row };
  }
  const destroyed: string[] = [];
  if (swallowed) {
    for (const o of originals) if (o.pieceId !== undefined && !destroyed.includes(o.pieceId)) { destroyed.push(o.pieceId); delete nb.caps[o.pieceId]; }
  }

  if (asteroidShifts.length || wellsConsumed.length) {
    const finalGalaxy = new Set(moving.map(p => key(p.col + sc, p.row + sr)));
    for (const s of asteroidShifts) {
      if (finalGalaxy.has(key(s.fromCol, s.fromRow))) continue;
      nb.cells[idx(nb, s.fromCol, s.fromRow)] = emptyCell(s.fromCol, s.fromRow);
    }
    const wellSet = new Set(wellsConsumed.map(w => key(w.col, w.row)));
    for (const s of asteroidShifts) {
      nb.cells[idx(nb, s.toCol, s.toRow)] = { kind: wellSet.has(key(s.toCol, s.toRow)) ? 'anchor_asteroid' : 'drift_asteroid', col: s.toCol, row: s.toRow };
    }
  }

  nb.moveCount += 1;

  const conveyorShifts: (Shift & { dir: Dir })[] = [];
  const switchesFlipped: { lane: string; dir: Dir }[] = [];
  for (const lane of switchLanes) {
    const a = flipLane(nb, lane);
    if (a) switchesFlipped.push(a);
  }
  if (cascade) {
    const startMoves = nb.moveCount;
    let budget = nb.cols + nb.rows;
    while (budget-- > 0) {
      if (movingPieceId === undefined || swallowed) break;
      const galaxy = nb.cells.filter(c => c.pieceId === movingPieceId); // row-major already
      if (galaxy.length === 0) break;
      let pushDir: Dir | undefined;
      for (const c of galaxy) {
        const st = nb.conveyors.get(idx(nb, c.col, c.row));
        if (st) { pushDir = st.dir; break; }
        const fx = nb.fixtures.get(idx(nb, c.col, c.row));
        if (fx?.kind === 'channel' && fx.conv) { pushDir = fx.conv; break; }
      }
      if (!pushDir) break;
      const first = galaxy[0]!;
      const r = applySlide({ col: first.col, row: first.row, dir: pushDir, mag: Math.max(nb.cols, nb.rows) }, nb, false, false);
      if (r.steps === 0) break;
      destroyed.push(...r.destroyed);
      const [cdc, cdr] = DELTA[pushDir];
      for (const g of galaxy) {
        conveyorShifts.push({ fromCol: g.col, fromRow: g.row, toCol: g.col + cdc * r.steps, toRow: g.row + cdr * r.steps, dir: pushDir });
      }
      nb = r.board;
      absorbedAll.push(...r.absorbed);
      asteroidShifts.push(...r.asteroidShifts);
      wellsConsumed.push(...r.wellsConsumed);
      switchesFlipped.push(...r.switchesFlipped);
    }
    nb.moveCount = startMoves; // the whole composite slide is one move
  }

  const removed = removePieces ? removeCompleted(nb) : [];
  return { board: nb, steps, absorbed: absorbedAll, removed, asteroidShifts, wellsConsumed, conveyorShifts, switchesFlipped, destroyed, dx: tdc, dy: tdr };
}

/** Vacate every slidable piece whose capacity has hit 0. Mutates `b` (callers pass a fresh clone). */
export function removeCompleted(b: Board): string[] {
  const removed: string[] = [];
  const cellsByPiece = new Map<string, Cell[]>();
  for (const c of b.cells) {
    if (c.pieceId !== undefined && (c.kind === 'dock' || c.kind === 'comet_obstacle')) {
      let arr = cellsByPiece.get(c.pieceId);
      if (!arr) cellsByPiece.set(c.pieceId, (arr = []));
      arr.push(c);
    }
  }
  for (const [pid, cells] of cellsByPiece) {
    const cap = b.caps[pid];
    if (cap === undefined || cap > 0) continue;
    for (const c of cells) b.cells[idx(b, c.col, c.row)] = emptyCell(c.col, c.row);
    delete b.caps[pid];
    removed.push(pid);
  }
  return removed;
}

/**
 * Elevator pass: a galaxy parked on a door-adjacent cell pulls the front cat if colors (and star state) match.
 * Loops so a galaxy with capacity N can drain N cats in one move. Mutates `b` (callers pass a fresh clone).
 */
export function applyElevatorPickups(b: Board): Absorbed[] {
  const absorbed: Absorbed[] = [];
  let progressed = true;
  while (progressed) {
    progressed = false;
    const elevators = [...b.cells.filter(c => c.kind === 'queue_entrance'), ...b.edge];
    for (const e of elevators) {
      if (e.queueId === undefined) continue;
      const queue = b.queues[e.queueId];
      if (!queue || queue.length === 0) continue;
      const front = b.cats.find(t => t.id === queue[0]);
      if (!front) continue;
      const doors: readonly Dir[] = e.allDoors ? ALL_DIRS : e.door ? [e.door] : [];
      for (const d of doors) {
        const [dc, dr] = DELTA[d];
        const ac = e.col + dc, ar = e.row + dr;
        if (!inBounds(b, ac, ar)) continue;
        const adj = b.cells[idx(b, ac, ar)]!;
        if (!isSlidable(adj) || adj.pieceId === undefined) continue;
        const cap = b.caps[adj.pieceId];
        if (cap === undefined || cap <= 0) continue;
        if ((adj.reveal ?? 0) > 0) continue;
        if (adj.color !== front.color || (adj.starred ?? false) !== front.starred) continue;
        b.cats = b.cats.filter(t => t.id !== front.id);
        b.queues = { ...b.queues, [e.queueId]: queue.slice(1) };
        b.caps[adj.pieceId] = cap - 1;
        absorbed.push({ catId: front.id, color: front.color, col: e.col, row: e.row });
        progressed = true;
        break;
      }
    }
  }
  return absorbed;
}

/** One anchor per slidable piece (first cell in row-major order). */
function pieceAnchors(b: Board): Cell[] {
  const seen = new Set<string>();
  const out: Cell[] = [];
  for (const c of b.cells) {
    if (!isSlidable(c)) continue;
    if (c.pieceId !== undefined) {
      if (seen.has(c.pieceId)) continue;
      seen.add(c.pieceId);
    }
    out.push(c);
  }
  return out;
}

/** Every legal move: per piece, per direction, every magnitude from 1 to the max slide distance. */
export function enumerateLegalMoves(b: Board): Move[] {
  const moves: Move[] = [];
  const maxMag = Math.max(b.cols, b.rows);
  for (const a of pieceAnchors(b)) {
    for (const dir of ALL_DIRS) {
      const r = applySlide({ col: a.col, row: a.row, dir, mag: maxMag }, b);
      for (let m = 1; m <= r.steps; m++) moves.push({ col: a.col, row: a.row, dir, mag: m });
    }
  }
  return moves;
}
