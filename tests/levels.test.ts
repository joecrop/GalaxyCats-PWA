import { describe, expect, it } from 'vitest';
import { loadAllFromDisk } from './helpers';
import { verifyLevels } from '../src/levels/verify';
import { MAX_COLS, MAX_ROWS } from '../src/levels/pack-format';

const { levels, index } = loadAllFromDisk();

describe('converted level packs', () => {
  it('has the expected corpus size', () => {
    expect(levels.length).toBe(2850); // 2701 converted DTC + hand-made levels, plus 149 generated (gc-*) levels for arrow, prism, channel, wormhole and black hole
  });
  it('passes structural verification', () => {
    expect(verifyLevels(levels, index)).toEqual([]);
  });
  it('keeps every board within the cap', () => {
    for (const l of levels) {
      expect(l.w).toBeLessThanOrEqual(MAX_COLS);
      expect(l.h).toBeLessThanOrEqual(MAX_ROWS);
    }
  });
  it('rotated 4-15 (9x7 source) to 7x9', () => {
    const l = levels.find(x => x.id === '4-15')!;
    expect([l.w, l.h]).toEqual([7, 9]);
  });
});
