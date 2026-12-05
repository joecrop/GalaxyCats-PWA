import { describe, expect, it } from 'vitest';
import { applyAndResolve } from '../src/engine/resolver';
import { applySlide, enumerateLegalMoves } from '../src/engine/slide';
import { solve } from '../src/engine/solver';
import { cellAt2, dock, mk, wall } from './mk';

describe('basic slide + absorb', () => {
  it('absorbs a matching cat, spends capacity, removes the galaxy at 0, and wins', () => {
    const b = mk(5, 1, [dock(0, 0, 'pink', { cap: 1 })], [{ c: 3, r: 0, color: 'pink' }]);
    const r = applyAndResolve({ col: 0, row: 0, dir: 'R', mag: 3 }, b);
    expect(r.legal).toBe(true);
    expect(r.absorbed.length).toBe(1);
    expect(r.removed).toEqual(['g0_0']);
    expect(r.outcome.kind).toBe('won');
    expect(r.board.cats.length).toBe(0);
    expect(cellAt2(r.board, 3, 0).kind).toBe('empty');
  });
  it('stops at a wrong-color cat (illegal when it blocks the first step)', () => {
    const b = mk(5, 1, [dock(0, 0, 'pink')], [{ c: 1, r: 0, color: 'blue' }]);
    expect(applySlide({ col: 0, row: 0, dir: 'R', mag: 3 }, b).steps).toBe(0);
  });
  it('stops one cell before a wall', () => {
    const b = mk(5, 1, [dock(0, 0, 'pink'), wall(3, 0)], [{ c: 4, r: 0, color: 'pink' }]);
    const r = applySlide({ col: 0, row: 0, dir: 'R', mag: 4 }, b);
    expect(r.steps).toBe(2);
    expect(cellAt2(r.board, 2, 0).kind).toBe('dock');
  });
  it('cannot slide off the grid', () => {
    const b = mk(3, 1, [dock(0, 0, 'pink')], [{ c: 2, r: 0, color: 'blue' }]);
    expect(applySlide({ col: 0, row: 0, dir: 'L', mag: 1 }, b).steps).toBe(0);
  });
  it('multi-cell piece moves as a unit and absorbs with its own capacity', () => {
    const L = (c: number, r: number) => dock(c, r, 'pink', { id: 'L', cap: 2 });
    const b = mk(5, 3, [L(0, 0), L(1, 0), L(0, 1)], [{ c: 2, r: 0, color: 'pink' }, { c: 0, r: 2, color: 'pink' }]);
    const r = applyAndResolve({ col: 0, row: 0, dir: 'R', mag: 1 }, b);
    expect(r.absorbed.length).toBe(1);
    expect(r.board.caps.L).toBe(1);
    expect(cellAt2(r.board, 2, 0).pieceId).toBe('L');
  });
  it('a galaxy at capacity 0 cannot absorb (blocked)', () => {
    const b = mk(4, 1, [dock(0, 0, 'pink', { cap: 1 })], [{ c: 1, r: 0, color: 'pink' }, { c: 2, r: 0, color: 'pink' }]);
    const r = applyAndResolve({ col: 0, row: 0, dir: 'R', mag: 2 }, b);
    // First cat absorbed -> capacity 0 -> galaxy removed at the end of the slide (no second cat).
    expect(r.absorbed.length).toBe(1);
    expect(r.board.cats.length).toBe(1);
  });
});

describe('axis lock and slide groups', () => {
  it('axis-locked piece refuses the other axis', () => {
    const b = mk(4, 4, [dock(1, 1, 'pink', { axis: 'r' })]);
    expect(applySlide({ col: 1, row: 1, dir: 'U', mag: 1 }, b).steps).toBe(0);
    expect(applySlide({ col: 1, row: 1, dir: 'R', mag: 1 }, b).steps).toBe(1);
  });
  it('slide group members move together and each absorbs by its own color', () => {
    const b = mk(
      5, 2,
      [dock(0, 0, 'pink', { id: 'A', grp: 'x' }), dock(1, 0, 'blue', { id: 'B', grp: 'x' })],
      [{ c: 2, r: 0, color: 'blue' }],
    );
    const r = applyAndResolve({ col: 0, row: 0, dir: 'R', mag: 1 }, b);
    expect(r.legal).toBe(true);
    expect(r.board.caps.B).toBeUndefined(); // B (cap 1) absorbed the cat -> vacated, entry deleted
    expect(r.board.caps.A).toBe(1); // A did not absorb
  });
});

describe('starred (disguised) matching', () => {
  it('a plain cat does not dock in a starred galaxy, a starred cat does', () => {
    const plain = mk(3, 1, [dock(0, 0, 'pink', { star: true })], [{ c: 1, r: 0, color: 'pink' }]);
    expect(applySlide({ col: 0, row: 0, dir: 'R', mag: 1 }, plain).steps).toBe(0);
    const starred = mk(3, 1, [dock(0, 0, 'pink', { star: true })], [{ c: 1, r: 0, color: 'pink', star: true }]);
    expect(applySlide({ col: 0, row: 0, dir: 'R', mag: 1 }, starred).steps).toBe(1);
  });
});

describe('locks and veils count down per galaxy cleared', () => {
  const setup = () =>
    mk(6, 3,
      [dock(0, 0, 'pink', { cap: 1 }), dock(0, 2, 'blue', { cap: 1, lock: 1 }), dock(5, 2, 'green', { cap: 1, reveal: 1 })],
      [{ c: 3, r: 0, color: 'pink' }, { c: 3, r: 2, color: 'blue' }, { c: 4, r: 2, color: 'green' }]);
  it('locked galaxy cannot slide until a galaxy is cleared', () => {
    const b = setup();
    expect(applySlide({ col: 0, row: 2, dir: 'R', mag: 1 }, b).steps).toBe(0);
    const r = applyAndResolve({ col: 0, row: 0, dir: 'R', mag: 3 }, b);
    expect(cellAt2(r.board, 0, 2).lock).toBeUndefined();
    expect(applySlide({ col: 0, row: 2, dir: 'R', mag: 1 }, r.board).steps).toBe(1);
  });
  it('veiled galaxy slides but cannot absorb until revealed', () => {
    const b = setup();
    expect(applySlide({ col: 5, row: 2, dir: 'L', mag: 1 }, b).steps).toBe(0); // cat directly ahead is blocked
    const r = applyAndResolve({ col: 0, row: 0, dir: 'R', mag: 3 }, b);
    expect(cellAt2(r.board, 5, 2).reveal).toBeUndefined();
    expect(applySlide({ col: 5, row: 2, dir: 'L', mag: 1 }, r.board).steps).toBe(1);
  });
});

describe('barriers (Laser Kitten / light barrier)', () => {
  it('a matching Cutter chips a colored tether; a Sweeper chips colorless debris', () => {
    const b = mk(6, 3,
      [dock(0, 0, 'pink', { cap: 1 }), { kind: 'forcefield', c: 5, r: 2, color: 'red', clear: 1 }, { kind: 'forcefield', c: 4, r: 2, clear: 1 }],
      [{ c: 2, r: 0, color: 'pink', cutter: true, bcolor: 'red' }, { c: 0, r: 2, color: 'blue' }]);
    const r = applyAndResolve({ col: 0, row: 0, dir: 'R', mag: 2 }, b);
    expect(cellAt2(r.board, 5, 2).kind).toBe('empty'); // red tether cut by red scissors
    expect(cellAt2(r.board, 4, 2).kind).toBe('empty'); // debris chipped by any clearing cat
  });
  it('wrong-color scissors do not cut a colored tether (but still chip debris)', () => {
    const b = mk(6, 3,
      [dock(0, 0, 'pink', { cap: 1 }), { kind: 'forcefield', c: 5, r: 2, color: 'red', clear: 1 }, { kind: 'forcefield', c: 4, r: 2, clear: 1 }],
      [{ c: 2, r: 0, color: 'pink', cutter: true, bcolor: 'blue' }, { c: 0, r: 2, color: 'blue' }]);
    const r = applyAndResolve({ col: 0, row: 0, dir: 'R', mag: 2 }, b);
    expect(cellAt2(r.board, 5, 2).kind).toBe('forcefield');
    expect(cellAt2(r.board, 4, 2).kind).toBe('empty');
  });
  it('a barrier blocks slides', () => {
    const b = mk(4, 1, [dock(0, 0, 'pink'), { kind: 'forcefield', c: 1, r: 0, clear: 2 }]);
    expect(applySlide({ col: 0, row: 0, dir: 'R', mag: 2 }, b).steps).toBe(0);
  });
  it('shield bulkhead ticks down once per cat collected', () => {
    const b = mk(6, 2,
      [dock(0, 0, 'pink', { cap: 2 }), { kind: 'forcefield', c: 5, r: 1, clear: 2, anycat: true }],
      [{ c: 1, r: 0, color: 'pink' }, { c: 2, r: 0, color: 'pink' }, { c: 0, r: 1, color: 'blue' }]);
    const r = applyAndResolve({ col: 0, row: 0, dir: 'R', mag: 2 }, b);
    expect(cellAt2(r.board, 5, 1).kind).toBe('empty');
  });
});

describe('supernova fuse', () => {
  it('detonates (loss) when the fuse expires with the galaxy unfilled; filling it defuses', () => {
    const mkb = () => mk(6, 3,
      [dock(0, 0, 'pink', { cap: 1 }), dock(0, 2, 'blue', { cap: 2, fuse: 1 })],
      [{ c: 3, r: 0, color: 'pink' }, { c: 1, r: 2, color: 'blue' }, { c: 2, r: 2, color: 'blue' }]);
    const r = applyAndResolve({ col: 0, row: 0, dir: 'R', mag: 3 }, mkb());
    expect(r.outcome).toEqual({ kind: 'detonated', pieceId: 'g0_2' });
    // Fill the fuse galaxy first (win-priority/defuse path): it is removed before the tick.
    const b2 = mk(6, 3, [dock(0, 2, 'blue', { cap: 1, fuse: 1 }), dock(0, 0, 'pink', { cap: 1 })], [{ c: 1, r: 2, color: 'blue' }, { c: 3, r: 0, color: 'pink' }]);
    const r2 = applyAndResolve({ col: 0, row: 2, dir: 'R', mag: 1 }, b2);
    expect(r2.outcome.kind).toBe('ongoing');
  });
});

describe('elevators', () => {
  const elev = (alldoors: boolean) => mk(4, 3,
    [{ kind: 'queue_entrance', c: 1, r: -1, q: 'q', door: 'D', alldoors }, dock(3, 0, 'pink', { cap: 2 })],
    [{ c: 1, r: -1, color: 'pink', spawn: 0 }, { c: 1, r: -1, color: 'blue', spawn: 1 }, { c: 0, r: 2, color: 'blue' }]);
  it('a matching galaxy parked at the door pulls the front cat; non-matching front blocks the queue', () => {
    const b = elev(false);
    const r = applyAndResolve({ col: 3, row: 0, dir: 'L', mag: 2 }, b); // parks at (1,0), the door-adjacent cell
    expect(r.absorbed.length).toBe(1);
    expect(r.board.queues.q).toEqual([1]);
    expect(r.board.caps.g3_0).toBe(1);
  });
  it('all-doors elevator releases to a galaxy on any side', () => {
    const b = mk(3, 3,
      [{ kind: 'queue_entrance', c: 1, r: 1, q: 'q', alldoors: true }, dock(0, 0, 'pink', { cap: 1 })],
      [{ c: 1, r: 1, color: 'pink' }]);
    const r = applyAndResolve({ col: 0, row: 0, dir: 'D', mag: 1 }, b); // lands on (0,1): left of the elevator
    expect(r.absorbed.length).toBe(1);
    expect(r.outcome.kind).toBe('won');
  });
  it('a galaxy cannot slide onto an elevator', () => {
    const b = mk(3, 1, [{ kind: 'queue_entrance', c: 1, r: 0, q: 'q', door: 'L' }, dock(0, 0, 'pink')], [{ c: 1, r: 0, color: 'blue' }]);
    expect(applySlide({ col: 0, row: 0, dir: 'R', mag: 1 }, b).steps).toBe(0);
  });
});

describe('comet obstacle and cosmic dust', () => {
  it('comet slides like a galaxy but never absorbs; dust is a wall', () => {
    const b = mk(4, 1, [{ kind: 'comet_obstacle', c: 0, r: 0 }], [{ c: 2, r: 0, color: 'pink' }]);
    expect(applySlide({ col: 0, row: 0, dir: 'R', mag: 3 }, b).steps).toBe(1); // blocked by the cat
    const d = mk(3, 1, [dock(0, 0, 'pink'), { kind: 'cosmic_dust', c: 1, r: 0 }]);
    expect(applySlide({ col: 0, row: 0, dir: 'R', mag: 1 }, d).steps).toBe(0);
    expect(applySlide({ col: 1, row: 0, dir: 'R', mag: 1 }, d).steps).toBe(0); // dust cannot be grabbed
  });
});

// Ported from Tests/ResolveTests/ConveyorTests.swift
describe('conveyors (Sector 4)', () => {
  const lane = (cs: number[], r: number, dir: 'L' | 'R' | 'U' | 'D') => cs.map(c => ({ kind: 'conveyor' as const, c, r, conv: dir, lane: 'L1' }));
  it('landing on a lane carries the galaxy to the end of the board', () => {
    const b = mk(6, 3, [...lane([1, 2, 3], 1, 'R'), dock(1, 0, 'pink', { id: 'g1' }), wall(1, 2)]);
    const r = applySlide({ col: 1, row: 0, dir: 'D', mag: 1 }, b);
    expect(cellAt2(r.board, 5, 1).pieceId).toBe('g1');
    expect(r.conveyorShifts.length).toBeGreaterThan(0);
  });
  it('auto-push stops at a blocker', () => {
    const b = mk(6, 3, [...lane([1, 2, 3], 1, 'R'), dock(1, 0, 'pink', { id: 'g1' }), wall(1, 2), wall(4, 1)]);
    const r = applySlide({ col: 1, row: 0, dir: 'D', mag: 1 }, b);
    expect(cellAt2(r.board, 3, 1).pieceId).toBe('g1');
  });
  it('passing over a lane without stopping on it does not trigger the push', () => {
    const b = mk(6, 1, [dock(0, 0, 'pink', { id: 'g1' }), ...lane([2], 0, 'R')]);
    const r = applySlide({ col: 0, row: 0, dir: 'R', mag: 5 }, b);
    expect(cellAt2(r.board, 5, 0).pieceId).toBe('g1');
    expect(r.conveyorShifts.length).toBe(0);
  });
  it('a lane pointing L pushes left', () => {
    const b = mk(6, 3, [...lane([1, 2, 3, 4], 1, 'L'), dock(4, 0, 'pink', { id: 'g1' }), wall(4, 2)]);
    const r = applySlide({ col: 4, row: 0, dir: 'D', mag: 1 }, b);
    expect(cellAt2(r.board, 0, 1).pieceId).toBe('g1');
  });
  it('sliding over a switch flips its lane, and the lane is restored visually when vacated', () => {
    const b = mk(6, 4, [...lane([1, 2, 3], 1, 'R'), { kind: 'conveyor_switch', c: 2, r: 3, tlane: 'L1' }, dock(2, 2, 'pink', { id: 'g1' })]);
    const r = applySlide({ col: 2, row: 2, dir: 'D', mag: 1 }, b);
    expect(r.switchesFlipped).toEqual([{ lane: 'L1', dir: 'L' }]);
    expect(cellAt2(r.board, 1, 1).conv).toBe('L');
    expect(r.board.conveyors.get(1 * 6 + 1)?.dir).toBe('L');
  });
  it('the whole slide plus cascade counts as one move', () => {
    const b = mk(6, 3, [...lane([1, 2, 3], 1, 'R'), dock(1, 0, 'pink', { id: 'g1' }), wall(1, 2)]);
    expect(applySlide({ col: 1, row: 0, dir: 'D', mag: 1 }, b).board.moveCount).toBe(1);
  });
});

describe('asteroids (Sector 3)', () => {
  it('pushes a drift asteroid one cell and moves into its cell', () => {
    const b = mk(5, 1, [dock(0, 0, 'pink'), { kind: 'drift_asteroid', c: 1, r: 0 }]);
    const r = applySlide({ col: 0, row: 0, dir: 'R', mag: 1 }, b);
    expect(r.steps).toBe(1);
    expect(cellAt2(r.board, 1, 0).kind).toBe('dock');
    expect(cellAt2(r.board, 2, 0).kind).toBe('drift_asteroid');
    expect(r.asteroidShifts.length).toBe(1);
  });
  it('multi-step push produces ONE shift for the asteroid', () => {
    const b = mk(6, 1, [dock(0, 0, 'pink'), { kind: 'drift_asteroid', c: 1, r: 0 }]);
    const r = applySlide({ col: 0, row: 0, dir: 'R', mag: 3 }, b);
    expect(r.asteroidShifts).toEqual([{ fromCol: 1, fromRow: 0, toCol: 4, toRow: 0 }]);
  });
  it('is blocked when the chain end hits a wall, an anchor, a cat, or the edge', () => {
    for (const blocker of [wall(2, 0), { kind: 'anchor_asteroid' as const, c: 2, r: 0 }]) {
      expect(applySlide({ col: 0, row: 0, dir: 'R', mag: 1 }, mk(5, 1, [dock(0, 0, 'pink'), { kind: 'drift_asteroid', c: 1, r: 0 }, blocker])).steps).toBe(0);
    }
    expect(applySlide({ col: 0, row: 0, dir: 'R', mag: 1 }, mk(5, 1, [dock(0, 0, 'pink'), { kind: 'drift_asteroid', c: 1, r: 0 }], [{ c: 2, r: 0, color: 'blue' }])).steps).toBe(0);
    expect(applySlide({ col: 0, row: 0, dir: 'R', mag: 1 }, mk(2, 1, [dock(0, 0, 'pink'), { kind: 'drift_asteroid', c: 1, r: 0 }])).steps).toBe(0);
  });
  it('a chain of two asteroids pushes together', () => {
    const b = mk(5, 1, [dock(0, 0, 'pink'), { kind: 'drift_asteroid', c: 1, r: 0 }, { kind: 'drift_asteroid', c: 2, r: 0 }]);
    const r = applySlide({ col: 0, row: 0, dir: 'R', mag: 1 }, b);
    expect(r.steps).toBe(1);
    expect(cellAt2(r.board, 2, 0).kind).toBe('drift_asteroid');
    expect(cellAt2(r.board, 3, 0).kind).toBe('drift_asteroid');
  });
  it('a well consumes the asteroid and becomes an anchor', () => {
    const b = mk(4, 1, [dock(0, 0, 'pink'), { kind: 'drift_asteroid', c: 1, r: 0 }, { kind: 'drift_well', c: 2, r: 0 }]);
    const r = applySlide({ col: 0, row: 0, dir: 'R', mag: 1 }, b);
    expect(r.steps).toBe(1);
    expect(cellAt2(r.board, 2, 0).kind).toBe('anchor_asteroid');
    expect(r.wellsConsumed).toEqual([{ col: 2, row: 0 }]);
  });
  it('a galaxy cannot slide into a well directly', () => {
    expect(applySlide({ col: 0, row: 0, dir: 'R', mag: 1 }, mk(3, 1, [dock(0, 0, 'pink'), { kind: 'drift_well', c: 1, r: 0 }])).steps).toBe(0);
  });
});

describe('move enumeration and solver', () => {
  it('enumerates every magnitude up to the max slide', () => {
    const b = mk(4, 1, [dock(0, 0, 'pink')]);
    expect(enumerateLegalMoves(b).map(m => `${m.dir}${m.mag}`)).toEqual(['R1', 'R2', 'R3']);
  });
  it('BFS finds the shortest solution', () => {
    // Needs 2 moves: absorb the pink on row 0, then drop down to the pink on row 2.
    const b = mk(4, 3, [dock(0, 0, 'pink', { cap: 2 })], [{ c: 3, r: 0, color: 'pink' }, { c: 3, r: 2, color: 'pink' }]);
    const r = solve(b);
    expect(r.outcome).toBe('solved');
    expect(r.path.length).toBe(2);
  });
  it('BFS reports an unwinnable level', () => {
    const b = mk(3, 1, [dock(0, 0, 'pink')], [{ c: 2, r: 0, color: 'blue' }]);
    expect(solve(b).outcome).toBe('unsolvable');
  });
});

describe('purity', () => {
  const snap = (b: ReturnType<typeof mk>) =>
    JSON.stringify({ ...b, conveyors: [...b.conveyors], switches: [...b.switches] });
  it('no move ever mutates its input board (every legal move of several real levels)', async () => {
    const { loadAllFromDisk } = await import('./helpers');
    const { buildBoard } = await import('../src/engine/board');
    const { levels } = loadAllFromDisk();
    for (const id of ['4-11', '2-01', '3-05', 'dtc-0103', 'dtc-0159']) {
      const b = buildBoard(levels.find(l => l.id === id)!);
      const before = snap(b);
      for (const m of enumerateLegalMoves(b)) applyAndResolve(m, b);
      expect(snap(b), id).toBe(before);
    }
  });
});
