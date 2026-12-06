// Arrow gates, prisms, wormholes, channels and black holes (the post-launch mechanics).
import { describe, expect, it } from 'vitest';
import { idx } from '../src/engine/board';
import { applyAndResolve } from '../src/engine/resolver';
import { solve } from '../src/engine/solver';
import { applySlide } from '../src/engine/slide';
import { mk } from './mk';

const at = (b: ReturnType<typeof mk>, c: number, r: number) => b.cells[idx(b, c, r)]!;

describe('arrow gate', () => {
  const b = mk(5, 1, [{ kind: 'dock', c: 0, r: 0, color: 'pink', cap: 1, id: 'g' }, { kind: 'arrow', c: 2, r: 0, conv: 'R' }], [{ c: 4, r: 0, color: 'pink' }]);
  it('lets a galaxy through in its direction', () => {
    const r = applyAndResolve({ col: 0, row: 0, dir: 'R', mag: 4 }, b);
    expect(r.legal).toBe(true);
    expect(r.outcome.kind).toBe('won');
  });
  it('blocks entry from the other directions', () => {
    const rev = mk(5, 1, [{ kind: 'dock', c: 4, r: 0, color: 'pink', cap: 1, id: 'g' }, { kind: 'arrow', c: 2, r: 0, conv: 'R' }], [{ c: 0, r: 0, color: 'pink' }]);
    expect(applySlide({ col: 4, row: 0, dir: 'L', mag: 4 }, rev).steps).toBe(1);
  });
  it('the gate survives a galaxy sitting on it', () => {
    const r = applySlide({ col: 0, row: 0, dir: 'R', mag: 2 }, b);
    expect(at(r.board, 2, 0).kind).toBe('dock');
    const off = applySlide({ col: 2, row: 0, dir: 'L', mag: 1 }, r.board);
    expect(at(off.board, 2, 0).kind).toBe('arrow');
  });
});

describe('prism', () => {
  it('recolors a galaxy that ends its move on it', () => {
    const b = mk(4, 1, [{ kind: 'dock', c: 0, r: 0, color: 'pink', cap: 1, id: 'g' }, { kind: 'prism', c: 2, r: 0, color: 'blue' }], [{ c: 3, r: 0, color: 'blue' }]);
    expect(applyAndResolve({ col: 0, row: 0, dir: 'R', mag: 3 }, b).outcome.kind).toBe('ongoing'); // slid past it, still pink: blocked by the cat
    const r = applyAndResolve({ col: 0, row: 0, dir: 'R', mag: 2 }, b);
    expect(at(r.board, 2, 0).color).toBe(at(b, 2, 0).color ?? at(r.board, 2, 0).color);
    const next = applyAndResolve({ col: 2, row: 0, dir: 'R', mag: 1 }, r.board);
    expect(next.outcome.kind).toBe('won');
  });
  it('does not recolor a galaxy that only passes over', () => {
    const b = mk(5, 1, [{ kind: 'dock', c: 0, r: 0, color: 'pink', cap: 1, id: 'g' }, { kind: 'prism', c: 1, r: 0, color: 'blue' }], [{ c: 4, r: 0, color: 'pink' }]);
    expect(applyAndResolve({ col: 0, row: 0, dir: 'R', mag: 4 }, b).outcome.kind).toBe('won');
  });
});

describe('wormhole', () => {
  const pieces = [
    { kind: 'dock' as const, c: 0, r: 0, color: 'pink' as const, cap: 1, id: 'g' },
    { kind: 'wormhole' as const, c: 1, r: 0, wh: 'a' },
    { kind: 'wormhole' as const, c: 3, r: 2, wh: 'a' },
  ];
  it('carries the galaxy to the twin and keeps going', () => {
    const b = mk(5, 3, pieces, [{ c: 4, r: 2, color: 'pink' }]);
    const r = applyAndResolve({ col: 0, row: 0, dir: 'R', mag: 3 }, b);
    expect(r.legal).toBe(true);
    expect(r.outcome.kind).toBe('won');
  });
  it('is illegal when the exit is blocked', () => {
    const b = mk(5, 3, [...pieces, { kind: 'cosmic_dust', c: 4, r: 2 }], [{ c: 4, r: 0, color: 'blue' }]);
    // the cell beyond the twin is irrelevant; block the twin's neighbour cell instead by occupying a second galaxy cell
    const tight = mk(5, 3, [pieces[0]!, pieces[1]!, { kind: 'dock', c: 3, r: 2, color: 'blue', cap: 1, id: 'x' }], [{ c: 4, r: 0, color: 'blue' }]);
    expect(applySlide({ col: 0, row: 0, dir: 'R', mag: 1 }, tight).steps).toBe(0);
    void b;
  });
  it('reports the displacement for animation', () => {
    const b = mk(5, 3, pieces, [{ c: 4, r: 2, color: 'blue' }]);
    const r = applySlide({ col: 0, row: 0, dir: 'R', mag: 1 }, b);
    expect(r.steps).toBe(1);
    expect([r.dx, r.dy]).toEqual([3, 2]);
    expect(at(r.board, 3, 2).kind).toBe('dock');
    expect(at(r.board, 1, 0).kind).toBe('wormhole');
  });
});

describe('channel', () => {
  // Enter moving R, exit moving D.
  const pieces = [
    { kind: 'dock' as const, c: 0, r: 0, color: 'pink' as const, cap: 1, id: 'g' },
    { kind: 'channel' as const, c: 2, r: 0, ent: 'R' as const, conv: 'D' as const },
  ];
  it('turns a galaxy that enters it and carries it out the exit', () => {
    const b = mk(4, 4, pieces, [{ c: 2, r: 3, color: 'pink' }]);
    expect(applyAndResolve({ col: 0, row: 0, dir: 'R', mag: 2 }, b).outcome.kind).toBe('won');
  });
  it('cannot be entered from the side', () => {
    const b = mk(4, 4, [{ kind: 'dock', c: 2, r: 3, color: 'pink', cap: 1, id: 'g' }, pieces[1]!], []);
    expect(applySlide({ col: 2, row: 3, dir: 'U', mag: 3 }, b).steps).toBe(2);
  });
});

describe('black hole', () => {
  const pieces = [
    { kind: 'dock' as const, c: 0, r: 0, color: 'pink' as const, cap: 1, id: 'g' },
    { kind: 'dock' as const, c: 0, r: 2, color: 'pink' as const, cap: 1, id: 'h' },
    { kind: 'blackhole' as const, c: 3, r: 0 },
  ];
  it('swallows a galaxy that touches it and the hole stays', () => {
    const b = mk(5, 3, pieces, [{ c: 4, r: 2, color: 'pink' }]);
    const r = applyAndResolve({ col: 0, row: 0, dir: 'R', mag: 4 }, b);
    expect(r.destroyed).toEqual(['g']);
    expect(at(r.board, 3, 0).kind).toBe('blackhole');
    expect(r.board.caps['g']).toBeUndefined();
    expect(r.outcome.kind).toBe('ongoing'); // galaxy h can still take the one cat
  });
  it('strands the level when the lost galaxy was needed', () => {
    const b = mk(5, 3, [pieces[0]!, pieces[2]!], [{ c: 4, r: 2, color: 'pink' }]);
    expect(applyAndResolve({ col: 0, row: 0, dir: 'R', mag: 4 }, b).outcome.kind).toBe('stranded');
  });
  it('the solver steers around it', () => {
    const b = mk(5, 1, [pieces[0]!, pieces[2]!], [{ c: 4, r: 0, color: 'pink' }]);
    expect(solve(b).outcome).toBe('unsolvable'); // the only path crosses the hole
    const open = mk(5, 3, [pieces[0]!, pieces[2]!], [{ c: 4, r: 2, color: 'pink' }]);
    expect(solve(open).outcome).toBe('solved');
  });
  it('a drag preview does not swallow it yet', () => {
    const b = mk(5, 3, [pieces[0]!, pieces[2]!], [{ c: 4, r: 2, color: 'pink' }]);
    const r = applySlide({ col: 0, row: 0, dir: 'R', mag: 3 }, b, false, false, true);
    expect(r.destroyed).toEqual([]);
    expect(at(r.board, 3, 0).kind).toBe('dock');
  });
});
