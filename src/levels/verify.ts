import { COLORS, KINDS, MAX_COLS, MAX_ROWS, PACK_SIZE, type PackIndex, type PackLevel } from './pack-format';

/** Structural checks on decoded levels. Returns human-readable problems (empty = ok). Game rules are checked by the engine validator, not here. */
export function verifyLevels(levels: PackLevel[], index: PackIndex): string[] {
  const errs: string[] = [];
  const err = (id: string, m: string) => errs.push(`${id}: ${m}`);
  if (index.packSize !== PACK_SIZE) errs.push(`index packSize ${index.packSize} != ${PACK_SIZE}`);
  if (index.total !== levels.length || index.levels.length !== levels.length) errs.push('index total mismatch');
  const seen = new Set<string>();

  levels.forEach((l, i) => {
    const id = l.id;
    if (seen.has(id)) err(id, 'duplicate id');
    seen.add(id);
    if (l.o !== i + 1) err(id, `order ${l.o} not contiguous (expected ${i + 1})`);
    const ix = index.levels[i];
    if (!ix || ix[0] !== id || ix[1] !== l.w || ix[2] !== l.h) err(id, 'index entry mismatch');
    if (l.w < 1 || l.h < 1 || l.w > MAX_COLS || l.h > MAX_ROWS) err(id, `board ${l.w}x${l.h} exceeds ${MAX_COLS}x${MAX_ROWS}`);

    const inGrid = (c: number, r: number) => c >= 0 && c < l.w && r >= 0 && r < l.h;
    const onRing = (c: number, r: number) => c >= -1 && c <= l.w && r >= -1 && r <= l.h && !inGrid(c, r);
    const occupied = new Set<string>();
    const entrances = new Set<string>();

    for (const p of l.p) {
      if (p.k < 0 || p.k >= KINDS.length) err(id, `bad kind ${p.k}`);
      if (p.co !== undefined && (p.co < 0 || p.co >= COLORS.length)) err(id, `bad piece color ${p.co}`);
      if (KINDS[p.k] === 'queue_entrance') {
        // DTC elevators sit on the ring; hand-made levels place them on a grid cell.
        if (!inGrid(p.c, p.r) && !onRing(p.c, p.r)) err(id, `elevator at ${p.c},${p.r} out of bounds`);
        entrances.add(`${p.c},${p.r}`);
        continue;
      }
      if (!inGrid(p.c, p.r)) { err(id, `${KINDS[p.k]} at ${p.c},${p.r} outside grid`); continue; }
      if (KINDS[p.k] === 'dock' && (p.co === undefined || !p.cap)) err(id, `dock at ${p.c},${p.r} missing color/capacity`);
      const key = `${p.c},${p.r}`;
      // Barriers and cats may share a cell with other things; docks/walls/obstacles may not stack.
      if (KINDS[p.k] !== 'forcefield') {
        if (occupied.has(key)) err(id, `two solid pieces at ${key}`);
        occupied.add(key);
      }
    }

    const spawns = new Set<string>();
    for (const [c, r, co, spawn, , bc] of l.t) {
      if (co < 0 || co >= COLORS.length) err(id, `bad cat color ${co}`);
      if (bc !== undefined && (bc < 0 || bc >= COLORS.length)) err(id, `bad barrier color ${bc}`);
      const atElevator = entrances.has(`${c},${r}`);
      if (!inGrid(c, r) && !atElevator) err(id, `cat at ${c},${r} is outside the grid with no elevator`);
      if (!atElevator) continue;
      const sk = `${c},${r},${spawn}`;
      if (spawns.has(sk)) err(id, `duplicate spawn_index ${spawn} in queue ${c},${r}`);
      spawns.add(sk);
    }
    if (l.t.length === 0) err(id, 'no cats');
  });
  return errs;
}
