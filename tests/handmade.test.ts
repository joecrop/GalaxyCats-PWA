// Hand-made levels (ids like "1-05") carry a `min_solution_moves` from the generator that built them, which is an
// UPPER bound on the optimum (the generator scrambles a solved board in N moves). So whenever our BFS finishes within
// a small budget, it must solve the level in at most that many moves. Levels too big for the budget are skipped here.
import { describe, expect, it } from 'vitest';
import { buildBoard } from '../src/engine/board';
import { solve } from '../src/engine/solver';
import { loadAllFromDisk } from './helpers';

const { levels } = loadAllFromDisk();
const hand = levels.filter(l => /^\d-\d+$/.test(l.id));

describe('hand-made levels', () => {
  it('found the hand-made levels', () => expect(hand.length).toBeGreaterThan(150));
  let solvedCount = 0;
  for (const l of hand.filter(x => x.min <= 14)) {
    it(`${l.id} solves within the generator's bound (<= ${l.min})`, () => {
      const r = solve(buildBoard(l), { stateCap: 4000, maxDepth: l.min });
      if (r.outcome === 'capped') return;
      expect(r.outcome).toBe('solved');
      expect(r.path.length).toBeLessThanOrEqual(l.min);
      solvedCount++;
    }, 30_000);
  }
  it('actually proved a meaningful number of them', () => expect(solvedCount).toBeGreaterThan(5));
});
