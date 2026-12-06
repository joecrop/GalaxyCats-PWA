// Engine data model. A faithful port of the Swift `Core/Models` for the piece kinds that occur in the shipped corpus
// (dock, wall, queue_entrance/elevator, forcefield/barrier, comet_obstacle, cosmic_dust, drift/anchor asteroid,
// drift_well, conveyor, conveyor_switch). Swift-only kinds that no level uses (rotator, auditor, magnetic lock,
// multidock, block, wormhole, ...) are intentionally not ported.

export type Dir = 'L' | 'R' | 'U' | 'D';
/** Same order as Swift's `Direction.allCases`. Move enumeration order depends on it. */
export const ALL_DIRS: readonly Dir[] = ['L', 'R', 'U', 'D'];
export const DELTA: Record<Dir, readonly [number, number]> = { L: [-1, 0], R: [1, 0], U: [0, -1], D: [0, 1] };
export const OPPOSITE: Record<Dir, Dir> = { L: 'R', R: 'L', U: 'D', D: 'U' };

export type CellKind =
  | 'empty' | 'dock' | 'wall' | 'forcefield' | 'queue_entrance' | 'comet_obstacle' | 'cosmic_dust'
  | 'drift_asteroid' | 'anchor_asteroid' | 'drift_well' | 'conveyor' | 'conveyor_switch'
  | 'arrow' | 'prism' | 'wormhole' | 'channel' | 'blackhole';

/** Floor fixtures: galaxies glide over them (see `Board.fixtures`). Each has its own rule in `applySlide`. */
export const FIXTURE_KINDS: ReadonlySet<CellKind> = new Set<CellKind>(['arrow', 'prism', 'wormhole', 'channel', 'blackhole']);

/** Immutable once placed on a board: copy-on-write via `{ ...cell, field }`. */
export interface Cell {
  kind: CellKind;
  col: number;
  row: number;
  color?: number; // COLORS index
  pieceId?: string;
  slideAxis?: 'row' | 'col';
  slideGroup?: string;
  queueId?: string;
  door?: Dir; // elevator door side
  allDoors?: boolean; // elevator releases to a galaxy on any side
  conv?: Dir; // conveyor heading; for an arrow gate the only direction it can be entered; for a channel the exit direction
  ent?: Dir; // channel: the move direction it can be entered with
  pair?: string; // wormhole pair id
  lane?: string;
  targetLane?: string; // conveyor_switch target
  lock?: number; // lock_moves_remaining (>0 = cannot slide)
  clear?: number; // forcefield charge
  anyCat?: boolean; // forcefield ticks on any cat collected (Shield Bulkhead)
  starred?: boolean;
  reveal?: number; // veiled galaxy countdown
  fuse?: number; // supernova fuse countdown
}

export interface Cat {
  id: number;
  col: number;
  row: number;
  color: number;
  starred: boolean;
  clearsBarriers: boolean;
  barrierColor?: number;
  hidden: boolean;
  spawn: number;
}

export interface ConveyorState {
  dir: Dir;
  lane?: string;
}

export interface Board {
  cols: number;
  rows: number;
  /** Row-major, length cols*rows. Cell objects are shared between boards; never mutate them. */
  cells: Cell[];
  cats: Cat[];
  /** Remaining absorption capacity per piece id. A galaxy at 0 is removed. */
  caps: Record<string, number>;
  /** Elevator queues: queueId -> cat ids, front first. */
  queues: Record<string, number[]>;
  /** Elevators on the ring just outside the grid. */
  edge: Cell[];
  /** Side tables survive a galaxy sliding on top of a lane/switch cell. Copy-on-write. */
  conveyors: Map<number, ConveyorState>;
  switches: Map<number, string>;
  /** Arrow gates, prisms, wormholes, channels and black holes by cell index. Stays put while a galaxy sits on one. */
  fixtures: Map<number, Cell>;
  moveCount: number;
}

/** A slide: grab the piece containing the cell (col,row) and slide it `mag` cells in `dir`. */
export interface Move {
  col: number;
  row: number;
  dir: Dir;
  mag: number;
}

export type Outcome = { kind: 'ongoing' } | { kind: 'won' } | { kind: 'detonated'; pieceId: string } | { kind: 'stranded' };

export interface Absorbed {
  catId: number;
  color: number;
  col: number;
  row: number;
}

export interface Shift {
  fromCol: number;
  fromRow: number;
  toCol: number;
  toRow: number;
}

export interface SlideResult {
  board: Board;
  steps: number;
  absorbed: Absorbed[];
  removed: string[];
  asteroidShifts: Shift[];
  wellsConsumed: { col: number; row: number }[];
  conveyorShifts: (Shift & { dir: Dir })[];
  switchesFlipped: { lane: string; dir: Dir }[];
  /** Galaxies (piece ids) swallowed by a black hole. */
  destroyed: string[];
  /** Where the moving unit ended up relative to where it started (a wormhole makes this differ from steps * direction). */
  dx: number;
  dy: number;
}

export interface ResolveResult {
  board: Board;
  /** False when the move did nothing (illegal / blocked): nothing changed and it must not count as a move. */
  legal: boolean;
  outcome: Outcome;
  absorbed: Absorbed[];
  removed: string[];
  asteroidShifts: Shift[];
  conveyorShifts: (Shift & { dir: Dir })[];
  switchesFlipped: { lane: string; dir: Dir }[];
  destroyed: string[];
}
