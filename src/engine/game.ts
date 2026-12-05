// One level attempt: current board, undo history, move count, stars. Pure state, no DOM or timers.
import { buildBoard } from './board';
import { applyAndResolve, applyAndResolveLegs } from './resolver';
import type { Board, Dir, Move, Outcome, ResolveResult } from './types';
import type { PackLevel } from '../levels/pack-format';

/** Moves-only stars (changelog v0.31): 1 for finishing, 2 within par, 3 at the optimal move count. */
export function starsFor(level: Pick<PackLevel, 'par' | 'min'>, moves: number): 1 | 2 | 3 {
  const best = level.min > 0 ? Math.min(level.min, level.par) : level.par;
  if (moves <= best) return 3;
  if (moves <= level.par) return 2;
  return 1;
}

export class Game {
  readonly level: PackLevel;
  board: Board;
  outcome: Outcome = { kind: 'ongoing' };
  private history: Board[] = [];

  constructor(level: PackLevel) {
    this.level = level;
    this.board = buildBoard(level);
  }

  /** Counted moves: legal slides made, minus undone ones. */
  get moves() {
    return this.history.length;
  }

  get finished() {
    return this.outcome.kind !== 'ongoing';
  }

  get stars() {
    return this.outcome.kind === 'won' ? starsFor(this.level, this.moves) : 0;
  }

  /** Returns the resolution (for animation) or null if the move did nothing, in which case it is not counted. */
  apply(move: Move): ResolveResult | null {
    if (this.finished) return null;
    const r = applyAndResolve(move, this.board);
    if (!r.legal) return null;
    this.history.push(this.board);
    this.board = r.board;
    this.outcome = r.outcome;
    return r;
  }

  /** A free drag: several single-axis legs from one piece, counted and undone as ONE move. */
  applyLegs(anchor: { col: number; row: number }, legs: { dir: Dir; mag: number }[]): ResolveResult | null {
    if (this.finished || legs.length === 0) return null;
    const r = applyAndResolveLegs(anchor, legs, this.board);
    if (!r.legal) return null;
    this.history.push(this.board);
    this.board = r.board;
    this.outcome = r.outcome;
    return r;
  }

  undo(): boolean {
    const prev = this.history.pop();
    if (!prev) return false;
    this.board = prev;
    this.outcome = { kind: 'ongoing' };
    return true;
  }

  restart() {
    this.board = buildBoard(this.level);
    this.history = [];
    this.outcome = { kind: 'ongoing' };
  }
}
