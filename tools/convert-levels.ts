// Usage: npm run convert-levels -- <path to old repo>/Resources/Levels
// Reads the iOS repo's verbose level JSON, enforces the board cap, and writes compact packs to public/levels/.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  COLORS, KINDS, DIRS, DIFFICULTIES, MAX_COLS, MAX_ROWS, PACK_SIZE, packFileName,
  CAT_STARRED, CAT_CLEARS_BARRIERS, CAT_HIDDEN,
  type PackLevel, type PackPiece, type PackCat, type PackIndex,
} from '../src/levels/pack-format';

const src = process.argv[2];
if (!src || !existsSync(src)) {
  console.error('usage: convert-levels <Resources/Levels dir>');
  process.exit(1);
}
const outDir = resolve('public/levels');

type Raw = Record<string, any>;
const idx = <T extends readonly string[]>(list: T, v: string, what: string) => {
  const i = list.indexOf(v);
  if (i < 0) throw new Error(`unknown ${what}: ${v}`);
  return i;
};
const fail = (id: string, msg: string): never => { throw new Error(`${id}: ${msg}`); };

// Fields we knowingly drop (timer, sector, theming, authoring metadata).
const DROP_LEVEL = new Set(['schema_version', 'version', 'display_number', 'par_time', 'theme_band', 'music_bed', 'metadata',
  'sector', 'index_in_sector', 'is_optional', 'anchor_species', 'intro_card']);
const DROP_CAT = new Set(['bonus_time_seconds']);
const KNOWN_LEVEL = new Set(['level_id', 'order', 'difficulty_tag', 'is_milestone', 'grid', 'pieces', 'cats', 'par_moves', 'min_solution_moves']);
const KNOWN_PIECE = new Set(['kind', 'pos', 'piece_id', 'color', 'capacity', 'elevator_door', 'queue_id', 'elevator_all_doors', 'starred',
  'lock_moves_remaining', 'reveal_after', 'slide_group', 'slide_axis', 'clear_after', 'fuse_moves_remaining', 'conveyor_direction',
  'clears_on_any_cat', 'lane_id', 'target_lane_id']);
const KNOWN_CAT = new Set(['color', 'pos', 'spawn_index', 'starred', 'clears_barriers', 'hidden', 'barrier_color']);

// Rotate 90° CW: (c, r) -> (oldRows - 1 - r, c); U->R, R->D, D->L, L->U; col/row axis swaps.
const ROT: Record<string, string> = { U: 'R', R: 'D', D: 'L', L: 'U' };

function convert(raw: Raw): PackLevel | null {
  const id: string = raw.level_id;
  for (const k of Object.keys(raw)) if (!KNOWN_LEVEL.has(k) && !DROP_LEVEL.has(k)) fail(id, `unknown level key ${k}`);
  let { cols, rows } = raw.grid as { cols: number; rows: number };
  const rotate = cols > MAX_COLS || rows > MAX_ROWS;
  if (rotate && (rows > MAX_COLS || cols > MAX_ROWS)) {
    console.warn(`  SKIP ${id}: ${cols}x${rows} cannot fit ${MAX_COLS}x${MAX_ROWS} even rotated`);
    return null;
  }
  const oldRows = rows;
  const oldCols = cols;
  // Elevators (queue_entrance) sit on the ring one cell outside the grid, and their queued cats share that position.
  const pos = (p: { col: number; row: number }, ring = false): [number, number] => {
    const lo = ring ? -1 : 0;
    const inCols = p.col >= lo && p.col < oldCols + (ring ? 1 : 0);
    const inRows = p.row >= lo && p.row < oldRows + (ring ? 1 : 0);
    if (!inCols || !inRows) fail(id, `cell out of bounds ${JSON.stringify(p)}`);
    return rotate ? [oldRows - 1 - p.row, p.col] : [p.col, p.row];
  };
  const dir = (d: string) => idx(DIRS, rotate ? ROT[d] ?? fail(id, `bad dir ${d}`) : d, 'dir');
  if (rotate) [cols, rows] = [rows, cols];

  const p: PackPiece[] = raw.pieces.map((rp: Raw) => {
    for (const k of Object.keys(rp)) if (!KNOWN_PIECE.has(k)) fail(id, `unknown piece key ${k}`);
    const [c, r] = pos(rp.pos, rp.kind === 'queue_entrance');
    const o: PackPiece = { k: idx(KINDS, rp.kind, 'kind'), c, r };
    if (rp.piece_id != null) o.id = rp.piece_id;
    if (rp.color != null) o.co = idx(COLORS, rp.color, 'color');
    if (rp.capacity != null) o.cap = rp.capacity;
    if (rp.elevator_door != null) o.door = dir(rp.elevator_door);
    if (rp.queue_id != null) o.q = rp.queue_id;
    if (rp.elevator_all_doors) o.alldoors = 1;
    if (rp.starred) o.star = 1;
    if (rp.lock_moves_remaining != null) o.lock = rp.lock_moves_remaining;
    if (rp.reveal_after != null) o.reveal = rp.reveal_after;
    if (rp.slide_group != null) o.grp = rp.slide_group;
    if (rp.slide_axis != null) {
      if (rp.slide_axis !== 'col' && rp.slide_axis !== 'row') fail(id, `bad axis ${rp.slide_axis}`);
      const c0 = rp.slide_axis === 'col';
      o.axis = c0 !== rotate ? 'c' : 'r';
    }
    if (rp.clear_after != null) o.clear = rp.clear_after;
    if (rp.fuse_moves_remaining != null) o.fuse = rp.fuse_moves_remaining;
    if (rp.conveyor_direction != null) o.conv = dir(rp.conveyor_direction);
    if (rp.clears_on_any_cat) o.anycat = 1;
    if (rp.lane_id != null) o.lane = rp.lane_id;
    if (rp.target_lane_id != null) o.tlane = rp.target_lane_id;
    return o;
  });

  const t: PackCat[] = raw.cats.map((rc: Raw) => {
    for (const k of Object.keys(rc)) if (!KNOWN_CAT.has(k) && !DROP_CAT.has(k)) fail(id, `unknown cat key ${k}`);
    const [c, r] = pos(rc.pos, true);
    const flags = (rc.starred ? CAT_STARRED : 0) | (rc.clears_barriers ? CAT_CLEARS_BARRIERS : 0) | (rc.hidden ? CAT_HIDDEN : 0);
    const cat: PackCat = [c, r, idx(COLORS, rc.color, 'color'), rc.spawn_index];
    if (rc.barrier_color != null) cat.push(flags, idx(COLORS, rc.barrier_color, 'color'));
    else if (flags) cat.push(flags);
    return cat;
  });

  const lv: PackLevel = {
    id, o: raw.order, w: cols, h: rows, d: idx(DIFFICULTIES, raw.difficulty_tag, 'difficulty'),
    par: raw.par_moves, min: raw.min_solution_moves, p, t,
  };
  if (raw.is_milestone) lv.m = 1;
  if (rotate) console.log(`  rotated ${id} ${oldCols}x${oldRows} -> ${cols}x${rows}`);
  return lv;
}

// ---- read ----
const levels: PackLevel[] = [];
let skipped = 0;
for (const dir of readdirSync(src, { withFileTypes: true }).filter(d => d.isDirectory())) {
  for (const f of readdirSync(join(src, dir.name)).filter(f => f.endsWith('.json') && !f.endsWith('.solver.json'))) {
    const lv = convert(JSON.parse(readFileSync(join(src, dir.name, f), 'utf8')));
    if (lv) levels.push(lv); else skipped++;
  }
}
levels.sort((a, b) => a.o - b.o);
const ids = new Set(levels.map(l => l.id));
if (ids.size !== levels.length) throw new Error('duplicate level ids');
// Renumber contiguously (skipped levels leave gaps in the source `o`).
levels.forEach((l, i) => { l.o = i + 1; });

// ---- write ----
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
const nPacks = Math.ceil(levels.length / PACK_SIZE);
for (let n = 0; n < nPacks; n++) {
  writeFileSync(join(outDir, packFileName(n)), JSON.stringify(levels.slice(n * PACK_SIZE, (n + 1) * PACK_SIZE)));
}
const index: PackIndex = {
  version: 1, packSize: PACK_SIZE, total: levels.length,
  levels: levels.map(l => [l.id, l.w, l.h, l.d, l.m ?? 0]),
};
writeFileSync(join(outDir, 'index.json'), JSON.stringify(index));

// Real solver solutions (173 of 2544 DTC levels have them) are kept out of the shipped packs; parity tests use them.
const sols: Record<string, unknown> = {};
for (const dir of readdirSync(src, { withFileTypes: true }).filter(d => d.isDirectory())) {
  for (const f of readdirSync(join(src, dir.name)).filter(f => f.endsWith('.solver.json'))) {
    const s = JSON.parse(readFileSync(join(src, dir.name, f), 'utf8'));
    if (ids.has(s.level_id) && s.optimal_moves > 0 && s.solution_path?.length) {
      sols[s.level_id] = s.solution_path.map((m: any) => [m.pieceAnchor.col, m.pieceAnchor.row, m.direction, m.magnitude]);
    }
  }
}
mkdirSync('data', { recursive: true });
writeFileSync('data/solutions.src.json', JSON.stringify(sols));
console.log(`wrote ${levels.length} levels in ${nPacks} packs (${skipped} skipped), ${Object.keys(sols).length} solutions (source orientation)`);
