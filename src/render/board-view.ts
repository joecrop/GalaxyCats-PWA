// Canvas board: layout, drawing, drag-to-slide input, and move animations. Owns no game rules; it asks the engine.
import { arrowGate, blackHole, channelPipe, prismCrystal, setClock, wormholeMouth } from './art';
import { catSpritesReady, loadCatSprites, onCatSpritesReady } from './cat-sprites';
import { idx, isSlidable } from '../engine/board';
import type { Game } from '../engine/game';
import { applySlide, pieceCells } from '../engine/slide';
import { DELTA, FIXTURE_KINDS, type Absorbed, type Board, type Cat, type Cell, type Dir, type ResolveResult } from '../engine/types';
import * as D from './draw';
import { colorCss, rgbOf } from './palette';

const STEP_AT = 0.7; // finger must be this far (in cells) past the piece to take the next step: a galaxy 70% over a cat takes it
const RUBBER = 0.35;
const SLIDE_MS = 130;
const ABSORB_MS = 340;

export interface BoardEvents {
  /** A legal move was committed (already applied to the game). */
  onMove(result: ResolveResult): void;
  /** The player tried a slide the rules refuse (blocked, axis-locked, locked dock). */
  onIllegal(): void;
  onDragStart?(): void;
}

interface Ghost { cat: Cat | { color: number; starred: boolean; clearsBarriers: boolean; barrierColor?: number; id: number; col: number; row: number; hidden: boolean; spawn: number }; col: number; row: number; t0: number; delay: number; tx: number; ty: number; spin: number }
interface Spark { x: number; y: number; vx: number; vy: number; t0: number; color: number }
interface Step { dir: Dir; board: Board; at: { col: number; row: number }; ate: boolean }
/** Free drag: the piece walks toward the finger one legal cell at a time on a scratch board; release commits the route as one move. */
interface Drag {
  origin: { col: number; row: number }; before: Board; unit0: Cell[];
  startX: number; startY: number;
  stack: Step[]; board: Board; at: { col: number; row: number }; unit: Cell[];
  tx: number; ty: number; rx: number; ry: number; attempted: boolean;
  legal: Record<Dir, boolean>;
}

export class BoardView {
  private ctx: CanvasRenderingContext2D;
  private game!: Game;
  private dpr = 1;
  private cssW = 0;
  private cssH = 0;
  private cs = 40; // cell size in css px
  private ox = 0;
  private oy = 0;
  private cmin = 0;
  private rmin = 0;
  private drag: Drag | null = null;
  private shake: { col: number; row: number; t0: number } | null = null;
  private slideAnim: { cells: Map<number, [number, number]>; t0: number; dur: number } | null = null;
  private ghosts: Ghost[] = [];
  private ghostPieces: { cells: Cell[]; bx: number; by: number; dx: number; dy: number; t0: number; hold: number }[] = [];
  private sparks: Spark[] = [];
  /** Cats the dragged galaxy has already taken (before release): when their fall began, and whether the sparks fired. */
  private dragAbsorb = new Map<number, { t0: number; sparked: boolean }>();
  private raf = 0;
  private ro: ResizeObserver;
  private disposed = false;
  private lastDraw = 0;
  private clock = 0;
  private offSprites: () => void;

  constructor(private canvas: HTMLCanvasElement, private ev: BoardEvents) {
    this.ctx = canvas.getContext('2d')!;
    loadCatSprites();
    this.offSprites = onCatSpritesReady(() => this.kick());
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas.parentElement ?? canvas);
    canvas.addEventListener('pointerdown', this.down);
    canvas.addEventListener('pointermove', this.move);
    canvas.addEventListener('pointerup', this.up);
    canvas.addEventListener('pointercancel', this.cancel);
    canvas.style.touchAction = 'none';
  }

  dispose() {
    this.disposed = true;
    this.offSprites();
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.canvas.removeEventListener('pointerdown', this.down);
    this.canvas.removeEventListener('pointermove', this.move);
    this.canvas.removeEventListener('pointerup', this.up);
    this.canvas.removeEventListener('pointercancel', this.cancel);
  }

  setGame(game: Game) {
    this.game = game;
    this.drag = null;
    this.slideAnim = null;
    this.ghosts = [];
    this.ghostPieces = [];
    this.sparks = [];
    this.resize();
  }

  /** Redraw after the game changed outside a drag (undo, restart). */
  refresh() {
    this.slideAnim = null;
    this.ghosts = [];
    this.ghostPieces = [];
    this.layout();
    this.kick();
  }

  // ---- layout ----
  private resize() {
    const host = this.canvas.parentElement ?? this.canvas;
    const r = host.getBoundingClientRect();
    this.cssW = Math.max(50, r.width);
    this.cssH = Math.max(50, r.height);
    this.dpr = Math.min(3, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.cssW * this.dpr);
    this.canvas.height = Math.round(this.cssH * this.dpr);
    this.canvas.style.width = `${this.cssW}px`;
    this.canvas.style.height = `${this.cssH}px`;
    this.layout();
    this.kick();
  }

  private layout() {
    if (!this.game) return;
    const b = this.game.board;
    let cmin = 0, cmax = b.cols - 1, rmin = 0, rmax = b.rows - 1;
    for (const e of b.edge) {
      cmin = Math.min(cmin, e.col); cmax = Math.max(cmax, e.col);
      rmin = Math.min(rmin, e.row); rmax = Math.max(rmax, e.row);
    }
    const nc = cmax - cmin + 1, nr = rmax - rmin + 1;
    const margin = 8;
    this.cs = Math.floor(Math.min((this.cssW - margin * 2) / nc, (this.cssH - margin * 2) / nr, 84));
    this.ox = Math.round((this.cssW - this.cs * nc) / 2);
    this.oy = Math.round((this.cssH - this.cs * nr) / 2);
    this.cmin = cmin;
    this.rmin = rmin;
  }

  private px(col: number) { return this.ox + (col - this.cmin) * this.cs; }
  private py(row: number) { return this.oy + (row - this.rmin) * this.cs; }

  // ---- input ----
  private cellFromEvent(e: PointerEvent): { col: number; row: number } {
    const r = this.canvas.getBoundingClientRect();
    return {
      col: Math.floor((e.clientX - r.left - this.ox) / this.cs) + this.cmin,
      row: Math.floor((e.clientY - r.top - this.oy) / this.cs) + this.rmin,
    };
  }

  private down = (e: PointerEvent) => {
    if (!this.game || this.game.finished) return;
    const { col, row } = this.cellFromEvent(e);
    const b = this.game.board;
    if (col < 0 || col >= b.cols || row < 0 || row >= b.rows) return;
    const cell = b.cells[idx(b, col, row)]!;
    if (cell.kind !== 'dock' && cell.kind !== 'comet_obstacle') return;
    if (!isSlidable(cell)) { this.shake = { col, row, t0: performance.now() }; this.ev.onIllegal(); this.kick(); return; }
    this.canvas.setPointerCapture(e.pointerId);
    const unit = pieceCells(cell, b) as Cell[];
    const d: Drag = {
      origin: { col: cell.col, row: cell.row }, before: b, unit0: unit, startX: e.clientX, startY: e.clientY,
      stack: [], board: b, at: { col: cell.col, row: cell.row }, unit,
      tx: 0, ty: 0, rx: 0, ry: 0, attempted: false, legal: { L: false, R: false, U: false, D: false },
    };
    this.drag = d;
    this.dragAbsorb = new Map();
    this.refreshLegal(d);
    this.ev.onDragStart?.();
    this.kick();
  };

  /** How far the finger-driven route has travelled, in cells (a wormhole jump does not count: the finger did not move). */
  private route(d: Drag): [number, number] {
    let x = 0, y = 0;
    for (const st of d.stack) { x += DELTA[st.dir][0]; y += DELTA[st.dir][1]; }
    return [x, y];
  }

  private refreshLegal(d: Drag) {
    for (const dir of ['L', 'R', 'U', 'D'] as Dir[]) d.legal[dir] = this.tryStep(d.board, d.at, dir) !== null;
  }

  /** One-cell slide on the scratch board, or null if the rules refuse it. */
  private tryStep(board: Board, at: { col: number; row: number }, dir: Dir): Step | null {
    const r = applySlide({ col: at.col, row: at.row, dir, mag: 1 }, board, false, false, true);
    if (r.steps === 0) return null;
    return { dir, board: r.board, at: { col: at.col + r.dx, row: at.row + r.dy }, ate: r.board.cats.length < board.cats.length }; // a wormhole jump moves it further
  }

  private setBoard(d: Drag, board: Board, at: { col: number; row: number }) {
    d.board = board;
    d.at = at;
    const cell = board.cells[idx(board, at.col, at.row)];
    d.unit = cell ? (pieceCells(cell, board) as Cell[]) : d.unit;
    this.refreshLegal(d);
  }

  private move = (e: PointerEvent) => {
    const d = this.drag;
    if (!d) return;
    d.tx = (e.clientX - d.startX) / this.cs;
    d.ty = (e.clientY - d.startY) / this.cs;
    for (let guard = 0; guard < 64; guard++) {
      const [dispX, dispY] = this.route(d);
      const rx = d.tx - dispX, ry = d.ty - dispY;
      // Reverse the last step when the finger comes back past it.
      const last = d.stack[d.stack.length - 1];
      if (last && !last.ate) { // a step that consumed a cat is final: the galaxy can't give it back
        const [lc, lr] = DELTA[last.dir];
        if (lc * rx + lr * ry <= -STEP_AT) {
          d.stack.pop();
          const prev = d.stack[d.stack.length - 1];
          this.setBoard(d, prev ? prev.board : d.before, prev ? prev.at : d.origin);
          continue;
        }
      }
      const want: { dir: Dir; v: number }[] = [];
      if (Math.abs(rx) >= STEP_AT) want.push({ dir: rx > 0 ? 'R' : 'L', v: Math.abs(rx) });
      if (Math.abs(ry) >= STEP_AT) want.push({ dir: ry > 0 ? 'D' : 'U', v: Math.abs(ry) });
      want.sort((p, q) => q.v - p.v);
      let stepped = false;
      for (const w of want) {
        const st = this.tryStep(d.board, d.at, w.dir);
        if (!st) continue;
        d.stack.push(st);
        this.setBoard(d, st.board, st.at);
        stepped = true;
        break;
      }
      if (!stepped) { if (want.length) d.attempted = true; break; }
    }
    const [dispX, dispY] = this.route(d);
    const ease = (r: number, dirPos: Dir, dirNeg: Dir) => {
      const dir = r >= 0 ? dirPos : dirNeg;
      const v = Math.abs(r);
      const out = d.legal[dir] ? Math.min(v, STEP_AT) : Math.min(0.3, v * RUBBER);
      return r >= 0 ? out : -out;
    };
    d.rx = ease(d.tx - dispX, 'R', 'L');
    d.ry = ease(d.ty - dispY, 'D', 'U');
    this.kick();
  };

  private up = (e: PointerEvent) => {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    this.canvas.releasePointerCapture?.(e.pointerId);
    if (d.stack.length === 0) {
      if (d.attempted) { this.shake = { col: d.origin.col, row: d.origin.row, t0: performance.now() }; this.ev.onIllegal(); }
      this.kick();
      return;
    }
    const legs: { dir: Dir; mag: number }[] = [];
    for (const st of d.stack) {
      const l = legs[legs.length - 1];
      if (l && l.dir === st.dir) l.mag++;
      else legs.push({ dir: st.dir, mag: 1 });
    }
    const result = this.game.applyLegs(d.origin, legs);
    if (!result) { this.ev.onIllegal(); this.kick(); return; }
    const early = this.dragAbsorb;
    this.dragAbsorb = new Map();
    this.startMoveAnimation(d.before, d, result, early);
    this.ev.onMove(result);
    this.kick();
  };

  private cancel = () => { this.drag = null; this.dragAbsorb = new Map(); this.kick(); };

  // ---- animation ----
  private startMoveAnimation(before: Board, d: Drag, r: ResolveResult, early: Map<number, { t0: number; sparked: boolean }>) {
    const now = performance.now();
    const after = this.game.board;
    const mx = d.at.col - d.origin.col, my = d.at.row - d.origin.row; // committed displacement
    const vx = mx + d.rx, vy = my + d.ry; // where it was on screen at release
    const cells = new Map<number, [number, number]>();
    const key = (c: number, rr: number) => rr * 100 + c;

    // Where the player released it vs where it finally sits (conveyor rides carry it further).
    const ridden = r.conveyorShifts.length > 0;
    const vanishedIds = new Set<string>();
    for (const u of d.unit0) {
      const shift = r.conveyorShifts.find(s => s.fromCol === u.col + mx && s.fromRow === u.row + my);
      const fc = u.col + mx + (shift ? shift.toCol - shift.fromCol : 0);
      const fr = u.row + my + (shift ? shift.toRow - shift.fromRow : 0);
      const there = after.cells[idx(after, fc, fr)];
      if (!there || there.pieceId !== u.pieceId || there.kind !== u.kind) { if (u.pieceId) vanishedIds.add(u.pieceId); continue; }
      cells.set(key(fc, fr), [u.col + vx - fc, u.row + vy - fr]);
    }
    for (const s of r.asteroidShifts) cells.set(key(s.toCol, s.toRow), [s.fromCol - s.toCol, s.fromRow - s.toRow]);
    this.slideAnim = { cells, t0: now, dur: SLIDE_MS + (ridden ? 160 : 0) };

    // A galaxy that filled up disappears: keep drawing it, sliding into place, fading out.
    const vanished = before.cells.filter(c => c.kind === 'dock' && c.pieceId !== undefined && vanishedIds.has(c.pieceId));
    // A galaxy an elevator cat is hopping into stays until the cat is inside.
    const fromLift = r.absorbed.some(a => [...before.cells, ...before.edge].some(c => c.queueId !== undefined && (before.queues[c.queueId] ?? []).includes(a.catId)));
    const hold = fromLift ? SLIDE_MS + (ridden ? 160 : 0) + ABSORB_MS * 0.9 : 0;
    if (vanished.length) this.ghostPieces.push({ cells: vanished, bx: vx, by: vy, dx: mx - vx, dy: my - vy, t0: now, hold });

    const wait = SLIDE_MS + (ridden ? 160 : 0);
    for (const a of r.absorbed) this.addAbsorb(a, before, now, wait, early.get(a.catId));
  }

  /**
   * The cat stays whole and on top of the galaxy while the galaxy slides in (`wait` ms), then tips and falls into it:
   * it drifts toward the matching galaxy cell next to it, shrinking, spinning a little, and fades at the very end.
   */
  private addAbsorb(a: Absorbed, before: Board, now: number, wait: number, early?: { t0: number; sparked: boolean }) {
    const cat = before.cats.find(c => c.id === a.catId);
    if (!cat) return;
    const b = this.game.board;
    let tx = 0, ty = 0.12, found = false;
    // An elevator cat has a whole cell to cross: it walks right into the galaxy cell at its door before it fades.
    const lift = [...before.cells, ...before.edge].find(c => c.queueId !== undefined && (before.queues[c.queueId] ?? []).includes(a.catId));
    const reach = lift ? 1 : 0.5;
    const doors = lift ? (lift.allDoors ? Object.keys(DELTA) : lift.door ? [lift.door] : []) as Dir[] : [];
    const dirs = [...doors.map(k => DELTA[k]), ...Object.values(DELTA)];
    for (const d of dirs) {
      const nc = a.col + d[0], nr = a.row + d[1];
      if (nc < 0 || nr < 0 || nc >= b.cols || nr >= b.rows) continue;
      const cell = b.cells[idx(b, nc, nr)];
      if (cell && cell.kind === 'dock' && cell.color === a.color) { tx = d[0] * reach; ty = d[1] * reach; found = true; break; }
    }
    // The galaxy this cat filled is already gone from the board (it was the last cat it needed), but the cat still
    // walks in through the elevator's door.
    if (!found && lift && !lift.allDoors && doors.length) { tx = DELTA[doors[0]!][0] * reach; ty = DELTA[doors[0]!][1] * reach; }
    if (early) {
      // Already falling since mid-drag: carry on from there rather than starting over.
      if (now - early.t0 < ABSORB_MS) this.ghosts.push({ cat, col: a.col, row: a.row, t0: early.t0, delay: 0, tx, ty, spin: (a.catId % 2 ? 1 : -1) * 0.7 });
      if (early.sparked) return;
    } else {
      this.ghosts.push({ cat, col: a.col, row: a.row, t0: now, delay: wait, tx, ty, spin: (a.catId % 2 ? 1 : -1) * 0.7 });
    }
    const t0 = early ? now : now + wait;
    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * Math.PI * 2 + Math.random() * 0.6;
      this.sparks.push({ x: a.col + 0.5 + tx * 0.6, y: a.row + 0.5 + ty * 0.6, vx: Math.cos(ang) * (1.2 + Math.random()), vy: Math.sin(ang) * (1.2 + Math.random()), t0, color: a.color });
    }
  }

  // ---- drawing ----
  private kick() {
    if (this.raf || this.disposed) return;
    this.raf = requestAnimationFrame(t => { this.raf = 0; this.frame(t); });
  }

  /** Cats and galaxies idle-animate forever, but that only needs ~20 fps. */
  private idleCats() { return !!this.game; }

  private animating(now: number) {
    return !!this.drag || !!this.shake || (this.slideAnim && now - this.slideAnim.t0 < this.slideAnim.dur) ||
      this.ghosts.length > 0 || this.ghostPieces.length > 0 || this.sparks.length > 0 || this.hasBarriers;
  }
  private hasBarriers = false;

  private frame(now: number) {
    if (this.disposed || !this.game) return;
    if (!this.animating(now) && this.idleCats() && now - this.lastDraw < 48) { this.kick(); return; }
    this.lastDraw = now;
    this.draw(now);
    if (this.slideAnim && now - this.slideAnim.t0 >= this.slideAnim.dur) this.slideAnim = null;
    this.ghosts = this.ghosts.filter(g => now - g.t0 < g.delay + ABSORB_MS);
    this.ghostPieces = this.ghostPieces.filter(g => now - g.t0 < g.hold + ABSORB_MS);
    this.sparks = this.sparks.filter(s => now - s.t0 < 520);
    if (this.shake && now - this.shake.t0 > 320) this.shake = null;
    if (this.animating(now) || this.idleCats()) this.kick();
  }

  private ease(p: number) { return 1 - Math.pow(1 - Math.min(1, Math.max(0, p)), 3); }

  private draw(now: number) {
    this.clock = now;
    setClock(now);
    const ctx = this.ctx;
    const b = this.drag?.board ?? this.game.board;
    const s = this.cs;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.cssW, this.cssH);

    // grid panel
    const gx = this.px(0), gy = this.py(0);
    ctx.fillStyle = 'rgba(14,14,36,0.78)';
    D.roundRect(ctx, gx - 6, gy - 6, b.cols * s + 12, b.rows * s + 12, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,120,190,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    for (let r = 0; r < b.rows; r++) for (let c = 0; c < b.cols; c++) {
      if ((r + c) % 2 === 0) { ctx.fillStyle = 'rgba(255,255,255,0.035)'; ctx.fillRect(gx + c * s, gy + r * s, s, s); }
    }

    // offsets for cells in motion
    const dragOff = new Map<number, [number, number]>();
    const dr0 = this.drag;
    if (dr0) for (const u of dr0.unit) dragOff.set(u.row * 100 + u.col, [dr0.rx, dr0.ry]);
    const anim = this.slideAnim;
    const animP = anim ? 1 - this.ease((now - anim.t0) / anim.dur) : 0;
    const offsetOf = (cell: Cell): [number, number] => {
      const k = cell.row * 100 + cell.col;
      const d = dragOff.get(k);
      if (d) return d;
      const a = anim?.cells.get(k);
      if (a) return [a[0] * animP, a[1] * animP];
      if (this.shake && this.shake.col === cell.col && this.shake.row === cell.row) {
        const p = (now - this.shake.t0) / 320;
        return [Math.sin(p * Math.PI * 6) * 0.07 * (1 - p), 0];
      }
      return [0, 0];
    };

    // floors (conveyors and switches live in side tables so they show under galaxies too)
    for (const [i, st] of b.conveyors) D.conveyor(ctx, this.px(i % b.cols), this.py(Math.floor(i / b.cols)), s, st.dir);
    for (const i of b.switches.keys()) D.switchCell(ctx, this.px(i % b.cols), this.py(Math.floor(i / b.cols)), s);
    const pairs: string[] = [];
    for (const [i, f] of b.fixtures) {
      const fx = this.px(i % b.cols), fy = this.py(Math.floor(i / b.cols));
      switch (f.kind) {
        case 'arrow': arrowGate(ctx, fx, fy, s, f.conv ?? 'R'); break;
        case 'prism': prismCrystal(ctx, fx, fy, s, rgbOf(f.color)); break;
        case 'wormhole': { let h = pairs.indexOf(f.pair ?? ''); if (h < 0) { h = pairs.length; pairs.push(f.pair ?? ''); } wormholeMouth(ctx, fx, fy, s, h); break; }
        case 'channel': channelPipe(ctx, fx, fy, s, f.ent ?? 'R', f.conv ?? 'D'); break;
        case 'blackhole': blackHole(ctx, fx, fy, s); break;
        default: break;
      }
    }

    // queues -> cats per elevator
    const catById = new Map(b.cats.map(c => [c.id, c]));
    this.hasBarriers = false;

    const moving: Cell[] = [];
    const drawStatic = (c: Cell) => {
      const x = this.px(c.col), y = this.py(c.row);
      switch (c.kind) {
        case 'wall': D.wall(ctx, x, y, s); break;
        case 'cosmic_dust': D.dust(ctx, x, y, s, c.col * 31 + c.row * 17); break;
        case 'forcefield': this.hasBarriers = true; D.barrier(ctx, c, x, y, s, now); break;
        case 'drift_asteroid': { const [ox, oy] = offsetOf(c); D.asteroid(ctx, x + ox * s, y + oy * s, s, false, c.col * 7 + c.row * 3); break; }
        case 'anchor_asteroid': D.asteroid(ctx, x, y, s, true, c.col * 7 + c.row * 3); break;
        case 'drift_well': D.well(ctx, x, y, s); break;
        case 'queue_entrance': D.elevator(ctx, c, x, y, s, (b.queues[c.queueId ?? ''] ?? []).map(id => catById.get(id)!).filter(Boolean)); break;
        default: break;
      }
    };
    for (const c of b.cells) {
      if (c.kind === 'dock' || c.kind === 'comet_obstacle') moving.push(c);
      else if (c.kind !== 'empty' && c.kind !== 'conveyor' && c.kind !== 'conveyor_switch' && !FIXTURE_KINDS.has(c.kind)) drawStatic(c);
    }
    for (const e of b.edge) drawStatic(e);

    // group links
    this.drawGroupLinks(ctx, b, offsetOf);

    // galaxies and comets on top, dragged ones last
    const byPiece = new Map<string, Cell[]>();
    for (const c of moving) if (c.pieceId !== undefined) (byPiece.get(c.pieceId) ?? byPiece.set(c.pieceId, []).get(c.pieceId)!).push(c);
    const ordered = [...moving].sort((a, b2) => Number(!!dragOff.get(a.row * 100 + a.col)) - Number(!!dragOff.get(b2.row * 100 + b2.col)));
    for (const c of ordered) this.drawGalaxyCell(ctx, c, byPiece.get(c.pieceId ?? '') ?? [c], offsetOf(c), b);

    for (const gp of this.ghostPieces) {
      const p = Math.max(0, (now - gp.t0 - gp.hold) / ABSORB_MS);
      ctx.save();
      ctx.globalAlpha = 1 - this.ease(p);
      for (const c of gp.cells) {
        const e = this.ease(Math.min(1, (now - gp.t0) / SLIDE_MS));
        this.drawGalaxyCell(ctx, c, gp.cells, [gp.bx + gp.dx * e, gp.by + gp.dy * e], b, true);
      }
      ctx.restore();
    }

    // free cats are always drawn above galaxies, dragged ones included (queue cats are drawn by their elevator)
    const queued = new Set<number>();
    for (const q of Object.values(b.queues)) for (const id of q) queued.add(id);
    for (const k of b.cats) {
      if (queued.has(k.id) || k.col < 0 || k.col >= b.cols || k.row < 0 || k.row >= b.rows) continue;
      const hidden = k.hidden && !this.neighbourGalaxyMatches(b, k);
      D.cat(ctx, k, this.px(k.col) + s / 2, this.py(k.row) + s * 0.52, s * 0.66, 1, hidden);
    }
    // While dragging, cats the galaxy has covered (70% or more) are gone from the scratch board. They start falling in
    // right away and follow the galaxy, so one drag can sweep through several cats.
    if (this.drag) {
      const dr = this.drag;
      const here = new Set(b.cats.map(k => k.id));
      for (const id of [...this.dragAbsorb.keys()]) if (here.has(id)) this.dragAbsorb.delete(id); // the step was undone
      for (const k of dr.before.cats) {
        if (here.has(k.id) || queued.has(k.id) || k.col < 0 || k.col >= b.cols || k.row < 0 || k.row >= b.rows) continue;
        let e = this.dragAbsorb.get(k.id);
        if (!e) { e = { t0: now, sparked: false }; this.dragAbsorb.set(k.id, e); }
        // fall toward the nearest cell of the dragged galaxy, wherever the finger has it right now
        let tx = k.col, ty = k.row, best = Infinity;
        for (const u of dr.unit) {
          const ux = u.col + dr.rx, uy = u.row + dr.ry;
          const dd = (ux - k.col) ** 2 + (uy - k.row) ** 2 + (u.color === k.color ? 0 : 4);
          if (dd < best) { best = dd; tx = ux; ty = uy; }
        }
        const q = Math.min(1, (now - e.t0) / ABSORB_MS);
        const fall = q * q;
        if (q >= 0.85 && !e.sparked) {
          e.sparked = true;
          for (let i = 0; i < 7; i++) {
            const ang = (i / 7) * Math.PI * 2 + Math.random() * 0.6;
            this.sparks.push({ x: tx + 0.5, y: ty + 0.5, vx: Math.cos(ang) * (1.2 + Math.random()), vy: Math.sin(ang) * (1.2 + Math.random()), t0: now, color: k.color });
          }
        }
        if (q >= 1) continue;
        const cx = this.px(k.col) + s / 2 + (tx - k.col) * s * fall, cy = this.py(k.row) + s * 0.52 + (ty - k.row) * s * fall;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((k.id % 2 ? 1 : -1) * 0.7 * fall);
        ctx.translate(-cx, -cy);
        D.cat(ctx, k, cx, cy, s * 0.66 * (1 - fall * 0.85), q < 0.7 ? 1 : 1 - (q - 0.7) / 0.3);
        ctx.restore();
      }
    }

    // absorbing cats: whole and on top while the galaxy arrives, then they fall in
    for (const g of this.ghosts) {
      const q = Math.min(1, Math.max(0, (now - g.t0 - g.delay) / ABSORB_MS));
      const fall = q * q; // accelerate, like falling
      const cx = this.px(g.col) + s / 2 + g.tx * s * fall, cy = this.py(g.row) + s * 0.52 + g.ty * s * fall;
      const size = s * 0.66 * (1 - fall * 0.85), alpha = q < 0.7 ? 1 : 1 - (q - 0.7) / 0.3;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(g.spin * fall);
      ctx.translate(-cx, -cy);
      D.cat(ctx, g.cat as Cat, cx, cy, size, alpha);
      ctx.restore();
    }
    for (const sp of this.sparks) {
      const p = (now - sp.t0) / 520;
      if (p < 0) continue;
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.fillStyle = colorCss(sp.color);
      ctx.beginPath();
      ctx.arc(this.px(0) + (sp.x + sp.vx * p * 0.8) * s, this.py(0) + (sp.y + sp.vy * p * 0.8) * s, s * 0.06 * (1 - p * 0.5), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  private neighbourGalaxyMatches(b: Board, k: Cat) {
    for (const d of Object.values(DELTA)) {
      const c = b.cells[idx(b, k.col + d[0], k.row + d[1])];
      if (c && c.kind === 'dock' && c.color === k.color && k.col + d[0] >= 0 && k.col + d[0] < b.cols && k.row + d[1] >= 0 && k.row + d[1] < b.rows) return true;
    }
    return false;
  }

  private drawGalaxyCell(ctx: CanvasRenderingContext2D, c: Cell, piece: Cell[], off: [number, number], b: Board, ghost = false) {
    const s = this.cs;
    const x = this.px(c.col) + off[0] * s, y = this.py(c.row) + off[1] * s;
    if (c.kind === 'comet_obstacle') { D.comet(ctx, x, y, s); return; }
    const same = (dc: number, dr: number) => piece.some(p => p.col === c.col + dc && p.row === c.row + dr && p.pieceId === c.pieceId);
    D.galaxyCell(ctx, c, x, y, s, { r: same(1, 0), d: same(0, 1), l: same(-1, 0), u: same(0, -1), ur: same(1, -1), dr: same(1, 1), dl: same(-1, 1), ul: same(-1, -1) }, this.clock);
    // The count badge sits on the first cell of the piece.
    const first = piece.reduce((a, p) => (p.row < a.row || (p.row === a.row && p.col < a.col) ? p : a), piece[0]!);
    D.galaxyDecor(ctx, c, x, y, s, c.pieceId !== undefined ? b.caps[c.pieceId] : undefined, !ghost ? first === c : first === c);
  }

  private drawGroupLinks(ctx: CanvasRenderingContext2D, b: Board, offsetOf: (c: Cell) => [number, number]) {
    const groups = new Map<string, Cell[]>();
    for (const c of b.cells) if (c.slideGroup !== undefined && (c.kind === 'dock' || c.kind === 'comet_obstacle')) {
      (groups.get(c.slideGroup) ?? groups.set(c.slideGroup, []).get(c.slideGroup)!).push(c);
    }
    const s = this.cs;
    ctx.save();
    ctx.setLineDash([s * 0.1, s * 0.1]);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = Math.max(2, s * 0.05);
    for (const cells of groups.values()) {
      const firsts = new Map<string, Cell>();
      for (const c of cells) if (!firsts.has(c.pieceId ?? '')) firsts.set(c.pieceId ?? '', c);
      const list = [...firsts.values()];
      for (let i = 1; i < list.length; i++) {
        const a = list[i - 1]!, c = list[i]!, oa = offsetOf(a), oc = offsetOf(c);
        ctx.beginPath();
        ctx.moveTo(this.px(a.col) + s / 2 + oa[0] * s, this.py(a.row) + s / 2 + oa[1] * s);
        ctx.lineTo(this.px(c.col) + s / 2 + oc[0] * s, this.py(c.row) + s / 2 + oc[1] * s);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}
