import { describe, expect, it } from 'vitest';
import {
  SAVE_KEY, exportSave, firstOpenIndex, freshSave, importSave, loadSave, markSeen, parseSave, recordSkip, recordWin, totalStars, writeSave, type KV,
} from '../src/systems/save';
import { detectMechanics } from '../src/levels/mechanics';
import { loadAllFromDisk } from './helpers';

const memory = (): KV & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: k => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};

describe('save data', () => {
  it('round-trips through storage and through export/import', () => {
    const kv = memory();
    let s = recordWin(freshSave(), 'a', 2);
    s = markSeen(s, 'censusSpire');
    writeSave(kv, s);
    expect(loadSave(kv)).toEqual(s);
    expect(importSave(exportSave(s))).toEqual(s);
  });
  it('keeps the best star count and clears a skip on finishing', () => {
    let s = recordSkip(freshSave(), 'a');
    expect(s.skipped.a).toBe(1);
    s = recordWin(s, 'a', 1);
    expect(s.skipped.a).toBeUndefined();
    s = recordWin(s, 'a', 3);
    s = recordWin(s, 'a', 2);
    expect(s.stars.a).toBe(3);
    expect(totalStars(s)).toBe(3);
  });
  it('a skip never overwrites earned stars', () => {
    const s = recordSkip(recordWin(freshSave(), 'a', 2), 'a');
    expect(s.skipped.a).toBeUndefined();
  });
  it('falls back to the backup when the main entry is corrupt, and to a fresh save when both are', () => {
    const kv = memory();
    writeSave(kv, recordWin(freshSave(), 'a', 3));
    writeSave(kv, recordWin(freshSave(), 'b', 1)); // 'a' save is now the backup
    kv.data.set(SAVE_KEY, '{not json');
    expect(loadSave(kv).stars).toEqual({ a: 3 });
    kv.data.set(`${SAVE_KEY}.prev`, 'also broken');
    expect(loadSave(kv)).toEqual(freshSave());
  });
  it('rejects bad imports and sanitises odd values', () => {
    expect(importSave('nope')).toBeNull();
    expect(parseSave({ v: 2 })).toBeNull();
    expect(parseSave({ v: 1, stars: { a: 9, b: 2, c: 'x' } })!.stars).toEqual({ b: 2 });
  });
  it('linear flow: the player is at the first level not finished or skipped', () => {
    const ids = ['l1', 'l2', 'l3', 'l4'];
    expect(firstOpenIndex(ids, freshSave())).toBe(0);
    let s = recordWin(freshSave(), 'l1', 1);
    s = recordSkip(s, 'l2');
    expect(firstOpenIndex(ids, s)).toBe(2);
    expect(firstOpenIndex(ids, recordWin(recordWin(s, 'l3', 1), 'l4', 1))).toBe(3);
  });
});

describe('mechanic detection', () => {
  const { levels } = loadAllFromDisk();
  it('every level can be scanned and the first level has a gentle intro', () => {
    for (const l of levels) detectMechanics(l);
    expect(detectMechanics(levels[0]!).length).toBeLessThanOrEqual(1);
  });
  it('finds the mechanics the corpus is known to use', () => {
    const seen = new Set(levels.flatMap(detectMechanics));
    for (const k of ['censusSpire', 'disguisedColor', 'binaryGalaxies', 'lockedDock', 'veiledGalaxy', 'supernovaCore', 'debrisField', 'tractorTether', 'cosmicDust', 'frozenComet', 'conveyor', 'asteroid'] as const) {
      expect(seen.has(k), k).toBe(true);
    }
  });
});
