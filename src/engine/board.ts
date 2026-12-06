import { COLORS, DIRS, KINDS, CAT_STARRED, CAT_CLEARS_BARRIERS, CAT_HIDDEN, type PackLevel } from '../levels/pack-format';
import { FIXTURE_KINDS, type Board, type Cat, type Cell, type CellKind, type Dir } from './types';

export const idx = (b: Board, col: number, row: number) => row * b.cols + col;
export const inBounds = (b: Board, col: number, row: number) => col >= 0 && col < b.cols && row >= 0 && row < b.rows;

/** Cell at (col,row); falls back to ring elevators outside the grid. */
export function cellAt(b: Board, col: number, row: number): Cell | undefined {
  if (inBounds(b, col, row)) return b.cells[row * b.cols + col];
  return b.edge.find(e => e.col === col && e.row === row);
}

export const emptyCell = (col: number, row: number): Cell => ({ kind: 'empty', col, row });

export function isSlidableKind(k: CellKind) {
  return k === 'dock' || k === 'comet_obstacle';
}
/** Slidable and not currently locked. */
export function isSlidable(c: Cell) {
  return isSlidableKind(c.kind) && !(c.lock !== undefined && c.lock > 0);
}

export function shallowClone(b: Board): Board {
  return { ...b, cells: b.cells.slice(), cats: b.cats, caps: { ...b.caps }, queues: b.queues };
}

const DIR_OF = (i: number): Dir => DIRS[i] as Dir;

/** Port of `LevelLoader.buildBoard`. */
export function buildBoard(level: PackLevel): Board {
  const { w: cols, h: rows } = level;
  const cells: Cell[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push(emptyCell(c, r));
  const board: Board = {
    cols, rows, cells, cats: [], caps: {}, queues: {}, edge: [],
    conveyors: new Map(), switches: new Map(), fixtures: new Map(), moveCount: 0,
  };

  for (const p of level.p) {
    const kind = KINDS[p.k] as CellKind;
    const slidable = isSlidableKind(kind);
    // Every slidable piece gets a stable id so capacity can be tracked across slides.
    const pieceId = slidable ? (p.id ?? `cap_${p.c}_${p.r}`) : p.id;
    const cell: Cell = { kind, col: p.c, row: p.r };
    if (pieceId !== undefined) cell.pieceId = pieceId;
    if (p.co !== undefined) cell.color = p.co;
    if (p.axis) cell.slideAxis = p.axis === 'c' ? 'col' : 'row';
    if (p.grp !== undefined) cell.slideGroup = p.grp;
    if (p.q !== undefined) cell.queueId = p.q;
    if (p.door !== undefined) cell.door = DIR_OF(p.door);
    if (p.alldoors) cell.allDoors = true;
    if (p.conv !== undefined) cell.conv = DIR_OF(p.conv);
    if (p.lane !== undefined) cell.lane = p.lane;
    if (p.tlane !== undefined) cell.targetLane = p.tlane;
    if (p.ent !== undefined) cell.ent = DIR_OF(p.ent);
    if (p.wh !== undefined) cell.pair = p.wh;
    if (p.lock !== undefined) cell.lock = p.lock;
    if (p.clear !== undefined) cell.clear = p.clear;
    if (p.anycat) cell.anyCat = true;
    if (p.star) cell.starred = true;
    if (p.reveal !== undefined) cell.reveal = p.reveal;
    if (p.fuse !== undefined) cell.fuse = p.fuse;

    if (inBounds(board, p.c, p.r)) {
      board.cells[idx(board, p.c, p.r)] = cell;
    } else if (kind === 'queue_entrance') {
      board.edge.push(cell);
    } else {
      continue;
    }
    if (slidable && pieceId !== undefined) board.caps[pieceId] = p.cap ?? 1;
    const i = idx(board, p.c, p.r);
    if (FIXTURE_KINDS.has(kind) && inBounds(board, p.c, p.r)) board.fixtures.set(i, cell);
    if (kind === 'conveyor' && cell.conv && inBounds(board, p.c, p.r)) board.conveyors.set(i, { dir: cell.conv, lane: cell.lane });
    if (kind === 'conveyor_switch' && cell.targetLane !== undefined && inBounds(board, p.c, p.r)) board.switches.set(i, cell.targetLane);
  }

  const edgeKeys = new Set(board.edge.map(e => `${e.col},${e.row}`));
  let nextId = 0;
  const cats: Cat[] = [];
  for (const [c, r, color, spawn, flags = 0, bc] of level.t) {
    if (!inBounds(board, c, r) && !edgeKeys.has(`${c},${r}`)) continue;
    cats.push({
      id: nextId++, col: c, row: r, color, spawn,
      starred: (flags & CAT_STARRED) !== 0,
      clearsBarriers: (flags & CAT_CLEARS_BARRIERS) !== 0,
      hidden: (flags & CAT_HIDDEN) !== 0,
      ...(bc !== undefined ? { barrierColor: bc } : {}),
    });
  }
  board.cats = cats;

  // Elevator queues: cats sharing an elevator's position, ordered by spawn index (lowest = front).
  const elevators = [...board.cells.filter(c => c.kind === 'queue_entrance'), ...board.edge];
  for (const e of elevators) {
    if (e.queueId === undefined) continue;
    board.queues[e.queueId] = cats
      .filter(c => c.col === e.col && c.row === e.row)
      .sort((a, b) => a.spawn - b.spawn)
      .map(c => c.id);
  }
  return board;
}

export { COLORS };
