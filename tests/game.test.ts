import { describe, expect, it } from 'vitest';
import { Game, starsFor } from '../src/engine/game';
import { enumerateLegalMoves } from '../src/engine/slide';
import { loadAllFromDisk } from './helpers';

const { levels } = loadAllFromDisk();

describe('stars', () => {
  it('1 for finishing, 2 within par, 3 at the optimum', () => {
    const lv = { par: 6, min: 4 };
    expect(starsFor(lv, 9)).toBe(1);
    expect(starsFor(lv, 6)).toBe(2);
    expect(starsFor(lv, 5)).toBe(2);
    expect(starsFor(lv, 4)).toBe(3);
  });
  it('falls back to par when the optimum is unknown', () => {
    expect(starsFor({ par: 5, min: 0 }, 5)).toBe(3);
  });
});

describe('Game session', () => {
  const lv = levels.find(l => l.id === '1-01')!;
  it('illegal moves are not counted; undo and restart work', () => {
    const g = new Game(lv);
    expect(g.apply({ col: -5, row: 0, dir: 'L', mag: 1 })).toBeNull();
    expect(g.moves).toBe(0);
    const move = enumerateLegalMoves(g.board)[0]!;
    expect(g.apply(move)).not.toBeNull();
    expect(g.moves).toBe(1);
    expect(g.undo()).toBe(true);
    expect(g.moves).toBe(0);
    expect(g.undo()).toBe(false);
    g.restart();
    expect(g.stars).toBe(0);
  });
  it('a solved level reports stars and refuses further moves', () => {
    const lvl = levels.find(l => l.id === 'dtc-0159')!;
    // Use the recorded Swift solution re-aimed is overkill here: just check a trivially won board.
    const g = new Game({ ...lvl, t: [] });
    g.outcome = { kind: 'won' };
    expect(g.stars).toBeGreaterThanOrEqual(1);
    expect(g.apply({ col: 0, row: 0, dir: 'R', mag: 1 })).toBeNull();
  });
});

describe('free drag (multi-leg move)', () => {
  it('an L-shaped route is one counted move, one undo, and respects walls', async () => {
    const { mk } = await import('./mk');
    const { applyAndResolveLegs } = await import('../src/engine/resolver');
    // 4x4: blue galaxy at (0,0); blue cat at (2,2). Route right 2, down 2 collects it.
    const board = mk(4, 4, [{ kind: 'dock', c: 0, r: 0, color: 'blue', id: 'g', cap: 1 }], [{ c: 2, r: 2, color: 'blue' }]);
    const r = applyAndResolveLegs({ col: 0, row: 0 }, [{ dir: 'R', mag: 2 }, { dir: 'D', mag: 2 }], board);
    expect(r.legal).toBe(true);
    expect(r.outcome.kind).toBe('won');
    // A second leg into a wall stops the route but the first leg still counts.
    const walled = mk(4, 4, [{ kind: 'dock', c: 0, r: 0, color: 'blue', id: 'g', cap: 1 }, { kind: 'wall', c: 2, r: 1 }], [{ c: 3, r: 3, color: 'blue' }]);
    const r2 = applyAndResolveLegs({ col: 0, row: 0 }, [{ dir: 'R', mag: 2 }, { dir: 'D', mag: 2 }], walled);
    expect(r2.legal).toBe(true);
    expect(r2.board.cells[2]!.kind).toBe('dock');
    const none = applyAndResolveLegs({ col: 0, row: 0 }, [{ dir: 'U', mag: 1 }], walled);
    expect(none.legal).toBe(false);
  });
  it('Game.applyLegs counts one move and undoes in one step', async () => {
    const { mk } = await import('./mk');
    const { buildBoard } = await import('../src/engine/board');
    void buildBoard;
    const g = new Game(levels.find(l => l.id === '1-01')!);
    const first = enumerateLegalMoves(g.board)[0]!;
    expect(g.applyLegs({ col: first.col, row: first.row }, [{ dir: first.dir, mag: 1 }])).not.toBeNull();
    expect(g.moves).toBe(1);
    g.undo();
    expect(g.moves).toBe(0);
    void mk;
  });
});
