import { describe, expect, it } from 'vitest';
import { Game, starsFor } from '../src/engine/game';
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
    const first = g.board.cells.find(c => c.kind === 'dock')!;
    let moved = false;
    for (const dir of ['L', 'R', 'U', 'D'] as const) {
      if (g.apply({ col: first.col, row: first.row, dir, mag: 1 })) { moved = true; break; }
    }
    expect(moved).toBe(true);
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
