import { describe, expect, it } from 'vitest';
import { buildBoard } from '../src/engine/board';
import { loadAllFromDisk } from './helpers';

const { levels } = loadAllFromDisk();

describe('every level builds a sane board', () => {
  it('builds all levels with every cat inside the grid or on an elevator', () => {
    const bad: string[] = [];
    for (const l of levels) {
      const b = buildBoard(l);
      if (b.cats.length !== l.t.length) bad.push(`${l.id}: ${l.t.length - b.cats.length} cat(s) dropped`);
      for (const c of b.cats) {
        const inGrid = c.col >= 0 && c.col < b.cols && c.row >= 0 && c.row < b.rows;
        const onElevator = [...b.cells.filter(x => x.kind === 'queue_entrance'), ...b.edge].some(e => e.col === c.col && e.row === c.row);
        if (!inGrid && !onElevator) bad.push(`${l.id}: cat at ${c.col},${c.row}`);
      }
    }
    expect(bad).toEqual([]);
  });
  it('each cat color/star group has galaxies with enough total capacity (necessary for solvability)', () => {
    const bad: string[] = [];
    for (const l of levels) {
      if (l.id.startsWith('gc-prism')) continue; // a prism recolors galaxies, so static capacity per color is not a bound
      const b = buildBoard(l);
      const cap = new Map<string, number>(); // "color:starred" -> total capacity
      const seen = new Set<string>();
      for (const c of b.cells) {
        if (c.kind !== 'dock' || c.pieceId === undefined || seen.has(c.pieceId)) continue;
        seen.add(c.pieceId);
        const k = `${c.color}:${c.starred ? 1 : 0}`;
        cap.set(k, (cap.get(k) ?? 0) + (b.caps[c.pieceId] ?? 0));
      }
      const need = new Map<string, number>();
      for (const t of b.cats) need.set(`${t.color}:${t.starred ? 1 : 0}`, (need.get(`${t.color}:${t.starred ? 1 : 0}`) ?? 0) + 1);
      for (const [k, n] of need) if ((cap.get(k) ?? 0) < n) bad.push(`${l.id}: group ${k} needs ${n}, capacity ${cap.get(k) ?? 0}`);
    }
    // Report rather than hide: a failure here means a data or engine-port problem worth looking at.
    expect(bad.slice(0, 20)).toEqual([]);
  });
});
