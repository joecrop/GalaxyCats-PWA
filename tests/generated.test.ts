// The generated levels (gc-*) were accepted only if the solver finished them; re-prove that, and that `min` is optimal.
import { describe, expect, it } from 'vitest';
import { buildBoard } from '../src/engine/board';
import { solve } from '../src/engine/solver';
import { loadAllFromDisk } from './helpers';

const gen = loadAllFromDisk().levels.filter(l => l.id.startsWith('gc-'));
describe('generated mechanic levels', () => {
  it('has levels for all five mechanics', () => {
    for (const m of ['arrow', 'prism', 'wormhole', 'channel', 'blackhole']) expect(gen.filter(l => l.id.startsWith(`gc-${m}-`)).length).toBeGreaterThanOrEqual(29);
  });
  for (const l of gen) {
    it(`${l.id} is solvable in exactly ${l.min} moves`, () => {
      const r = solve(buildBoard(l), { stateCap: 20_000, maxDepth: l.min });
      expect(r.outcome).toBe('solved');
      expect(r.path.length).toBe(l.min);
    }, 30_000);
  }
});
