// Generates the levels for the five post-launch mechanics by random construction + BFS verification.
// Usage: npx tsx tools/gen-fixture-levels.ts <arrow|prism|wormhole|channel|blackhole> [count] [seed]
// Output: data/gen/<mechanic>.json  (merged into the packs by tools/insert-levels.ts)
import { mkdirSync, writeFileSync } from 'node:fs';
import { buildBoard } from '../src/engine/board';
import { applyAndResolve } from '../src/engine/resolver';
import { enumerateLegalMoves } from '../src/engine/slide';
import { solve } from '../src/engine/solver';
import type { Board } from '../src/engine/types';
import { COLORS, DIRS, KINDS, type PackCat, type PackLevel, type PackPiece } from '../src/levels/pack-format';

type Mech = 'arrow' | 'prism' | 'wormhole' | 'channel' | 'blackhole';
const mech = process.argv[2] as Mech;
const want = Number(process.argv[3] ?? 30);
const seed0 = Number(process.argv[4] ?? 1);
if (!['arrow', 'prism', 'wormhole', 'channel', 'blackhole'].includes(mech)) { console.error('mechanic?'); process.exit(1); }

function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const K = (n: (typeof KINDS)[number]) => KINDS.indexOf(n);
const D = (d: string) => DIRS.indexOf(d as never);
const VEC: Record<string, [number, number]> = { U: [0, -1], R: [1, 0], D: [0, 1], L: [-1, 0] };
const OPP: Record<string, string> = { U: 'D', D: 'U', L: 'R', R: 'L' };
const PAL = [0, 1, 2, 3, 5, 6]; // pink blue cyan yellow red green

interface Spec { cols: number; rows: number; galaxies: number; extra: number }

/** Difficulty ramp: bigger boards and more galaxies later in the block. */
function specFor(t: number): Spec {
  const cols = 4 + Math.min(2, Math.floor(t * 3));
  const rows = 5 + Math.min(4, Math.floor(t * 5));
  return { cols, rows, galaxies: 2 + Math.min(2, Math.floor(t * 3)), extra: Math.floor(t * 3) };
}

function build(rand: () => number, spec: Spec, t: number): PackLevel | null {
  const { cols, rows } = spec;
  const grid = new Set<string>();
  const free = () => {
    for (let i = 0; i < 60; i++) {
      const c = Math.floor(rand() * cols), r = Math.floor(rand() * rows);
      if (!grid.has(`${c},${r}`)) return [c, r] as [number, number];
    }
    return null;
  };
  const take = (c: number, r: number) => grid.add(`${c},${r}`);
  const pieces: PackPiece[] = [];
  const cats: PackCat[] = [];

  // fixtures first so nothing else lands on them
  const prismColors: number[] = [];
  const addFixture = (kind: (typeof KINDS)[number], extra: Partial<PackPiece> = {}) => {
    const p = free(); if (!p) return false;
    take(p[0], p[1]);
    pieces.push({ k: K(kind), c: p[0], r: p[1], ...extra });
    return true;
  };
  const nFix = mech === 'wormhole' ? 1 : 1 + Math.floor(rand() * (1 + t * 2));
  for (let i = 0; i < nFix; i++) {
    if (mech === 'arrow') addFixture('arrow', { conv: D('URDL'[Math.floor(rand() * 4)]!) });
    else if (mech === 'blackhole') addFixture('blackhole');
    else if (mech === 'prism') { const co = PAL[Math.floor(rand() * PAL.length)]!; prismColors.push(co); addFixture('prism', { co }); }
    else if (mech === 'channel') {
      const ent = 'URDL'[Math.floor(rand() * 4)]!;
      const turn = rand() < 0.5 ? 'URDL'[('URDL'.indexOf(ent) + 1) % 4]! : 'URDL'[('URDL'.indexOf(ent) + 3) % 4]!;
      addFixture('channel', { ent: D(ent), conv: D(turn) });
    } else {
      const a = free(); if (!a) return null;
      take(a[0], a[1]);
      const b = free(); if (!b) return null;
      take(b[0], b[1]);
      const id = `w${i}`;
      pieces.push({ k: K('wormhole'), c: a[0], r: a[1], wh: id }, { k: K('wormhole'), c: b[0], r: b[1], wh: id });
    }
  }
  // a few walls for structure
  for (let i = 0; i < spec.extra; i++) { const p = free(); if (p) { take(p[0], p[1]); pieces.push({ k: K('wall'), c: p[0], r: p[1] }); } }

  // galaxies (1 or 2 cells)
  const colorsUsed: number[] = [];
  const capByColor = new Map<number, number>();
  for (let g = 0; g < spec.galaxies; g++) {
    const p = free(); if (!p) return null;
    let co = PAL[Math.floor(rand() * PAL.length)]!;
    if (mech === 'prism' && g === 0 && prismColors.length) { // this galaxy needs the prism to match its cats
      co = PAL[Math.floor(rand() * PAL.length)]!;
    }
    const cap = 1 + Math.floor(rand() * 2);
    const id = `g${g}`;
    take(p[0], p[1]);
    const cells: [number, number][] = [[p[0], p[1]]];
    if (rand() < 0.35) {
      const d = VEC['URDL'[Math.floor(rand() * 4)]!]!;
      const c2: [number, number] = [p[0] + d[0], p[1] + d[1]];
      if (c2[0] >= 0 && c2[0] < cols && c2[1] >= 0 && c2[1] < rows && !grid.has(`${c2[0]},${c2[1]}`)) { take(c2[0], c2[1]); cells.push(c2); }
    }
    for (const [c, r] of cells) pieces.push({ k: K('dock'), c, r, id, co, cap });
    colorsUsed.push(co);
    capByColor.set(co, (capByColor.get(co) ?? 0) + cap);
  }
  // cats: one per capacity slot. For prism levels some cats carry a prism color so the galaxy must be retinted.
  let spawn = 0;
  for (const [co, cap] of capByColor) {
    for (let i = 0; i < cap; i++) {
      const p = free(); if (!p) return null;
      take(p[0], p[1]);
      let color = co;
      if (mech === 'prism' && i === 0 && rand() < 0.8) color = prismColors[Math.floor(rand() * prismColors.length)]!;
      cats.push([p[0], p[1], color, spawn++]);
    }
  }
  if (mech === 'prism') {
    // supply/demand must still balance per color: recount demand and resize one galaxy capacity as needed (the BFS decides)
  }
  return { id: '', o: 0, w: cols, h: rows, d: 0, par: 0, min: 0, p: pieces, t: cats };
}

const strip = (l: PackLevel, kind: (typeof KINDS)[number]): PackLevel => ({ ...l, p: l.p.filter(p => p.k !== K(kind)) });

function optimum(l: PackLevel, cap = 5000, depth = 12) {
  const r = solve(buildBoard(l), { stateCap: cap, maxDepth: depth });
  return r;
}

function trapStates(l: PackLevel, path: { col: number; row: number; dir: any; mag: number }[]) {
  let b: Board = buildBoard(l);
  let traps = 0;
  for (const m of path) {
    if (enumerateLegalMoves(b).some(mv => applyAndResolve(mv, b).destroyed.length > 0)) traps++;
    b = applyAndResolve(m, b).board;
  }
  return traps;
}

const fixKind: Record<Mech, (typeof KINDS)[number]> = { arrow: 'arrow', prism: 'prism', wormhole: 'wormhole', channel: 'channel', blackhole: 'blackhole' };

function accept(l: PackLevel): { min: number } | null {
  const r = optimum(l);
  if (r.outcome !== 'solved') return null;
  const min = r.path.length;
  if (min < 2) return null;
  const without = optimum(strip(l, fixKind[mech]));
  if (mech === 'prism' || mech === 'wormhole') {
    if (without.outcome === 'solved' && without.path.length <= min) return null; // fixture must matter
  } else if (mech === 'arrow' || mech === 'channel') {
    if (without.outcome === 'solved' && without.path.length === min) return null;
  } else {
    if (trapStates(l, r.path) < 2) return null;
  }
  return { min };
}

const out: PackLevel[] = [];
const found: { lvl: PackLevel; min: number }[] = [];
let tries = 0;
const t0 = Date.now();
const target = want * 3; // oversample, then keep a spread of difficulty
while (found.length < target && Date.now() - t0 < 25 * 60_000) {
  tries++;
  const rand = rng(seed0 * 1_000_003 + tries);
  const t = Math.min(1, found.length / target + rand() * 0.25);
  const lvl = build(rand, specFor(t), t);
  if (!lvl) continue;
  const ok = accept(lvl);
  if (ok) found.push({ lvl, min: ok.min });
  if (tries % 25 === 0) console.error(`${mech}: ${found.length}/${target} after ${tries} tries (${Math.round((Date.now() - t0) / 1000)} s)`);
}
// Order by (optimal moves, board area, galaxies) and take an even spread.
found.sort((a, b) => a.min - b.min || a.lvl.w * a.lvl.h - b.lvl.w * b.lvl.h);
const step = found.length / want;
const picked = Array.from({ length: Math.min(want, found.length) }, (_, i) => found[Math.floor(i * step)]!);
picked.forEach(({ lvl, min }, i) => {
  const n = String(i + 1).padStart(2, '0');
  const frac = picked.length > 1 ? i / (picked.length - 1) : 0;
  out.push({
    ...lvl, id: `gc-${mech}-${n}`, d: frac < 0.3 ? 0 : frac < 0.65 ? 1 : frac < 0.9 ? 2 : 3,
    min, par: min + 2 + Math.floor(min / 3),
  });
});
mkdirSync('data/gen', { recursive: true });
writeFileSync(`data/gen/${mech}.json`, JSON.stringify(out));
console.error(`${mech}: wrote ${out.length} levels (${tries} tries, ${found.length} accepted)`);
