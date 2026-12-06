import { CAT_CLEARS_BARRIERS, CAT_STARRED, COLORS, DIRS, KINDS, type PackLevel, type PackPiece } from '../src/levels/pack-format';
import { buildBoard } from '../src/engine/board';
import type { Board, Dir } from '../src/engine/types';

export type P = {
  kind: (typeof KINDS)[number]; c: number; r: number;
  color?: (typeof COLORS)[number]; id?: string; cap?: number; door?: Dir; alldoors?: boolean; q?: string;
  conv?: Dir; lane?: string; tlane?: string; lock?: number; clear?: number; anycat?: boolean; star?: boolean;
  reveal?: number; fuse?: number; grp?: string; axis?: 'c' | 'r'; ent?: Dir; wh?: string;
};
export type T = { c: number; r: number; color: (typeof COLORS)[number]; spawn?: number; star?: boolean; cutter?: boolean; bcolor?: (typeof COLORS)[number] };

const dirIdx = (d: Dir) => DIRS.indexOf(d);

export function mk(cols: number, rows: number, pieces: P[], cats: T[] = []): Board {
  const p: PackPiece[] = pieces.map(x => {
    const o: PackPiece = { k: KINDS.indexOf(x.kind), c: x.c, r: x.r };
    if (x.color) o.co = COLORS.indexOf(x.color);
    if (x.id) o.id = x.id;
    if (x.cap !== undefined) o.cap = x.cap;
    if (x.door) o.door = dirIdx(x.door);
    if (x.alldoors) o.alldoors = 1;
    if (x.q) o.q = x.q;
    if (x.conv) o.conv = dirIdx(x.conv);
    if (x.lane) o.lane = x.lane;
    if (x.tlane) o.tlane = x.tlane;
    if (x.lock !== undefined) o.lock = x.lock;
    if (x.clear !== undefined) o.clear = x.clear;
    if (x.anycat) o.anycat = 1;
    if (x.star) o.star = 1;
    if (x.reveal !== undefined) o.reveal = x.reveal;
    if (x.fuse !== undefined) o.fuse = x.fuse;
    if (x.grp) o.grp = x.grp;
    if (x.axis) o.axis = x.axis;
    if (x.ent) o.ent = dirIdx(x.ent);
    if (x.wh) o.wh = x.wh;
    return o;
  });
  const level: PackLevel = {
    id: 'test', o: 1, w: cols, h: rows, d: 0, par: 1, min: 1, p,
    t: cats.map((t, i) => {
      const flags = (t.star ? CAT_STARRED : 0) | (t.cutter ? CAT_CLEARS_BARRIERS : 0);
      const tuple: [number, number, number, number, number?, number?] = [t.c, t.r, COLORS.indexOf(t.color), t.spawn ?? i];
      if (t.bcolor) tuple.push(flags, COLORS.indexOf(t.bcolor));
      else if (flags) tuple.push(flags);
      return tuple;
    }),
  };
  return buildBoard(level);
}

export const dock = (c: number, r: number, color: P['color'], extra: Partial<P> = {}): P => ({ kind: 'dock', c, r, color, id: `g${c}_${r}`, ...extra });
export const wall = (c: number, r: number): P => ({ kind: 'wall', c, r });
export const cellAt2 = (b: Board, c: number, r: number) => b.cells[r * b.cols + c]!;
