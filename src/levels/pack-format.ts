// Compact level pack format. Shared by tools/convert-levels.ts (writer) and the runtime loader (reader).
// Source of truth for rules is docs/level-format.md; this file only defines the on-disk encoding.

export const MAX_COLS = 8;
export const MAX_ROWS = 13;
export const PACK_SIZE = 100;

export const COLORS = ['pink', 'blue', 'cyan', 'yellow', 'white', 'red', 'green', 'orange', 'black', 'purple', 'gold'] as const;
export type Color = (typeof COLORS)[number];

export const KINDS = ['dock', 'queue_entrance', 'forcefield', 'comet_obstacle', 'conveyor', 'cosmic_dust', 'wall', 'drift_asteroid', 'anchor_asteroid', 'drift_well', 'conveyor_switch', 'arrow', 'prism', 'wormhole', 'channel', 'blackhole'] as const;
export type Kind = (typeof KINDS)[number];

export const DIRS = ['U', 'R', 'D', 'L'] as const;
export type Dir = (typeof DIRS)[number];

export const DIFFICULTIES = ['easy', 'medium', 'hard', 'brutal'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

/** Cat flag bits. */
export const CAT_STARRED = 1;
export const CAT_CLEARS_BARRIERS = 2;
export const CAT_HIDDEN = 4;

/** Piece, short keys. Absent = default (null/false). One entry per grid cell; cells sharing `id` form one shape. */
export interface PackPiece {
  k: number; // KINDS index
  c: number; // col
  r: number; // row
  id?: string; // piece_id
  co?: number; // COLORS index
  cap?: number; // capacity
  door?: number; // DIRS index (elevator_door)
  q?: string; // queue_id
  alldoors?: 1; // elevator_all_doors
  star?: 1; // starred
  lock?: number; // lock_moves_remaining
  reveal?: number; // reveal_after
  grp?: string; // slide_group
  axis?: 'c' | 'r'; // slide_axis ('c' = col, 'r' = row)
  clear?: number; // clear_after
  fuse?: number; // fuse_moves_remaining
  conv?: number; // DIRS index (conveyor_direction)
  anycat?: 1; // clears_on_any_cat
  lane?: string; // lane_id
  tlane?: string; // target_lane_id
  ent?: number; // DIRS index: channel entry move direction (its exit is `conv`; an arrow gate's pass direction is `conv`)
  wh?: string; // wormhole pair id
}

/** Cat tuple: [col, row, colorIdx, spawnIndex, flagBits?, barrierColorIdx?] (trailing defaults omitted). */
export type PackCat = [number, number, number, number, number?, number?];

export interface PackLevel {
  id: string;
  o: number; // order, 1..N, the linear track position (also the display number)
  w: number; // cols
  h: number; // rows
  d: number; // DIFFICULTIES index
  m?: 1; // milestone
  par: number;
  min: number;
  p: PackPiece[];
  t: PackCat[];
}

export interface PackIndex {
  version: 1;
  packSize: number;
  total: number;
  /** Per level, in play order: [id, cols, rows, difficultyIdx, milestone(0|1)]. Pack n holds levels [n*packSize, (n+1)*packSize). */
  levels: [string, number, number, number, number][];
}

export const packFileName = (n: number) => `pack-${String(n).padStart(2, '0')}.json`;
