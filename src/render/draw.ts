// Procedural drawing for every piece. All functions draw into a cell-sized square at (x, y) with side `s`.
import type { Cat, Cell, Dir } from '../engine/types';
import { colorCss, shade } from './palette';
import { drawCatSprite } from './cat-sprites';

const TAU = Math.PI * 2;

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function text(ctx: CanvasRenderingContext2D, str: string, cx: number, cy: number, size: number, fill: string, stroke?: string) {
  ctx.font = `800 ${size}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (stroke) {
    ctx.lineWidth = Math.max(2, size * 0.2);
    ctx.strokeStyle = stroke;
    ctx.lineJoin = 'round';
    ctx.strokeText(str, cx, cy);
  }
  ctx.fillStyle = fill;
  ctx.fillText(str, cx, cy);
}

export function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, fill: string, stroke = 'rgba(0,0,0,0.55)') {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.42;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = Math.max(1, r * 0.18);
  ctx.strokeStyle = stroke;
  ctx.stroke();
}

export function badge(ctx: CanvasRenderingContext2D, n: number | string, cx: number, cy: number, r: number, fill = 'rgba(0,0,0,0.72)', fg = '#fff') {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
  text(ctx, String(n), cx, cy + r * 0.04, r * 1.25, fg);
}

const ARROW: Record<Dir, number> = { R: 0, D: Math.PI / 2, L: Math.PI, U: -Math.PI / 2 };

export function arrow(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, dir: Dir, fill: string) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(ARROW[dir]);
  ctx.beginPath();
  ctx.moveTo(size * 0.5, 0);
  ctx.lineTo(-size * 0.1, -size * 0.42);
  ctx.lineTo(-size * 0.1, -size * 0.16);
  ctx.lineTo(-size * 0.5, -size * 0.16);
  ctx.lineTo(-size * 0.5, size * 0.16);
  ctx.lineTo(-size * 0.1, size * 0.16);
  ctx.lineTo(-size * 0.1, size * 0.42);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

/** One cell of a galaxy. `joinR`/`joinD` extend the tile into its same-piece neighbours to form a polyomino. */
export function galaxyCell(ctx: CanvasRenderingContext2D, c: Cell, x: number, y: number, s: number, joinR: boolean, joinD: boolean) {
  const veiled = (c.reveal ?? 0) > 0;
  const pad = s * 0.06;
  const w = s - pad * 2;
  const fillA = veiled ? '#b8b8c0' : shade(c.color, 0.18);
  const fillB = veiled ? '#9a9aa6' : colorCss(c.color);
  const g = ctx.createLinearGradient(x, y, x, y + s);
  g.addColorStop(0, fillA);
  g.addColorStop(1, fillB);
  ctx.fillStyle = g;
  ctx.strokeStyle = veiled ? '#6d6d78' : shade(c.color, -0.35);
  ctx.lineWidth = Math.max(1.5, s * 0.04);
  roundRect(ctx, x + pad, y + pad, w, w, s * 0.2);
  ctx.fill();
  ctx.stroke();
  const bridge = (bx: number, by: number, bw: number, bh: number) => {
    ctx.fillStyle = fillB;
    ctx.fillRect(bx, by, bw, bh);
  };
  if (joinR) bridge(x + s - pad - 1, y + pad + s * 0.08, pad * 2 + 2, w - s * 0.16);
  if (joinD) bridge(x + pad + s * 0.08, y + s - pad - 1, w - s * 0.16, pad * 2 + 2);
  if (!veiled) {
    // soft galaxy swirl
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = s * 0.05;
    ctx.beginPath();
    ctx.arc(x + s / 2, y + s / 2, s * 0.22, 0.4, 4.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + s / 2, y + s / 2, s * 0.1, 3.2, 7.4);
    ctx.stroke();
    ctx.restore();
  }
}

export function galaxyDecor(ctx: CanvasRenderingContext2D, c: Cell, x: number, y: number, s: number, cap: number | undefined, showCap: boolean) {
  const veiled = (c.reveal ?? 0) > 0;
  if (veiled) {
    text(ctx, '?', x + s / 2, y + s / 2, s * 0.6, '#5a5a66');
    badge(ctx, c.reveal!, x + s * 0.8, y + s * 0.2, s * 0.15);
    return;
  }
  if (c.starred) star(ctx, x + s * 0.8, y + s * 0.2, s * 0.15, '#ffd400');
  if (c.slideAxis) {
    const dirA: Dir = c.slideAxis === 'row' ? 'L' : 'U';
    const dirB: Dir = c.slideAxis === 'row' ? 'R' : 'D';
    const off = s * 0.3;
    const dx = c.slideAxis === 'row' ? off : 0, dy = c.slideAxis === 'col' ? off : 0;
    arrow(ctx, x + s / 2 - dx, y + s / 2 - dy, s * 0.26, dirA, 'rgba(255,255,255,0.8)');
    arrow(ctx, x + s / 2 + dx, y + s / 2 + dy, s * 0.26, dirB, 'rgba(255,255,255,0.8)');
  }
  if (c.fuse) {
    ctx.beginPath();
    ctx.arc(x + s / 2, y + s / 2, s * 0.42, 0, TAU);
    ctx.strokeStyle = 'rgba(255,115,25,0.95)';
    ctx.lineWidth = s * 0.07;
    ctx.stroke();
    badge(ctx, c.fuse, x + s * 0.2, y + s * 0.8, s * 0.16, 'rgba(10,10,10,0.88)', '#ffcc4d');
  }
  if (c.lock && c.lock > 0) {
    ctx.fillStyle = 'rgba(15,15,30,0.55)';
    roundRect(ctx, x + s * 0.06, y + s * 0.06, s * 0.88, s * 0.88, s * 0.2);
    ctx.fill();
    text(ctx, '🔒', x + s / 2, y + s * 0.45, s * 0.42, '#fff');
    badge(ctx, c.lock, x + s * 0.5, y + s * 0.8, s * 0.17);
  }
  if (showCap && cap !== undefined && cap > 0 && !(c.lock && c.lock > 0)) {
    text(ctx, String(cap), x + s / 2, y + s / 2 + s * 0.02, s * 0.42, '#fff', 'rgba(0,0,0,0.45)');
  }
}

export function comet(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  const cx = x + s / 2, cy = y + s / 2;
  const g = ctx.createRadialGradient(cx - s * 0.08, cy - s * 0.08, s * 0.04, cx, cy, s * 0.4);
  g.addColorStop(0, 'rgba(235,248,255,1)');
  g.addColorStop(1, 'rgba(120,175,230,1)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.36, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = s * 0.04;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(115,180,230,0.9)';
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.18, cy - s * 0.05);
  ctx.lineTo(cx - s * 0.02, cy + s * 0.12);
  ctx.moveTo(cx + s * 0.05, cy - s * 0.18);
  ctx.lineTo(cx + s * 0.16, cy);
  ctx.stroke();
}

export function wall(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  const pad = s * 0.04;
  ctx.fillStyle = '#4b4b57';
  roundRect(ctx, x + pad, y + pad, s - pad * 2, s - pad * 2, s * 0.1);
  ctx.fill();
  ctx.strokeStyle = '#2b2b33';
  ctx.lineWidth = s * 0.05;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = s * 0.03;
  ctx.beginPath();
  ctx.moveTo(x + s * 0.15, y + s * 0.5);
  ctx.lineTo(x + s * 0.85, y + s * 0.5);
  ctx.moveTo(x + s * 0.5, y + s * 0.15);
  ctx.lineTo(x + s * 0.5, y + s * 0.5);
  ctx.moveTo(x + s * 0.3, y + s * 0.5);
  ctx.lineTo(x + s * 0.3, y + s * 0.85);
  ctx.moveTo(x + s * 0.7, y + s * 0.5);
  ctx.lineTo(x + s * 0.7, y + s * 0.85);
  ctx.stroke();
}

export function dust(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, seed: number) {
  ctx.fillStyle = 'rgba(107,92,117,0.85)';
  roundRect(ctx, x + s * 0.06, y + s * 0.06, s * 0.88, s * 0.88, s * 0.3);
  ctx.fill();
  let h = seed * 9301 + 49297;
  const rnd = () => ((h = (h * 9301 + 49297) % 233280) / 233280);
  ctx.fillStyle = 'rgba(199,184,158,0.9)';
  for (let i = 0; i < 16; i++) {
    ctx.beginPath();
    ctx.arc(x + s * (0.15 + rnd() * 0.7), y + s * (0.15 + rnd() * 0.7), s * (0.015 + rnd() * 0.03), 0, TAU);
    ctx.fill();
  }
}

export function barrier(ctx: CanvasRenderingContext2D, c: Cell, x: number, y: number, s: number, t: number) {
  const col = c.color === undefined ? 'rgba(200,205,215,' : colorCss(c.color).replace(/,[\d.]+\)$/, ',');
  ctx.fillStyle = `${col}0.22)`;
  roundRect(ctx, x + s * 0.04, y + s * 0.04, s * 0.92, s * 0.92, s * 0.14);
  ctx.fill();
  ctx.strokeStyle = `${col}${0.7 + 0.25 * Math.sin(t / 220)})`;
  ctx.lineWidth = s * 0.055;
  ctx.setLineDash([s * 0.12, s * 0.08]);
  for (const f of [0.3, 0.5, 0.7]) {
    ctx.beginPath();
    ctx.moveTo(x + s * 0.1, y + s * f);
    ctx.lineTo(x + s * 0.9, y + s * f);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  if (c.clear) badge(ctx, c.anyCat ? `${c.clear}` : String(c.clear), x + s * 0.8, y + s * 0.2, s * 0.16, 'rgba(0,0,0,0.75)');
  if (c.anyCat) text(ctx, '🛡', x + s * 0.28, y + s * 0.72, s * 0.3, '#fff');
}

export function asteroid(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, anchor: boolean) {
  const cx = x + s / 2, cy = y + s / 2;
  ctx.beginPath();
  const pts = 9;
  for (let i = 0; i < pts; i++) {
    const a = (i / pts) * TAU;
    const r = s * (0.34 + 0.07 * Math.sin(i * 2.3 + 1));
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fillStyle = anchor ? '#5c5a63' : '#a86b40';
  ctx.fill();
  ctx.strokeStyle = anchor ? '#2e2c34' : '#59331a';
  ctx.lineWidth = s * 0.05;
  ctx.stroke();
  ctx.fillStyle = anchor ? 'rgba(255,255,255,0.12)' : 'rgba(210,180,148,0.55)';
  ctx.beginPath();
  ctx.arc(cx - s * 0.1, cy - s * 0.08, s * 0.08, 0, TAU);
  ctx.fill();
  if (anchor) {
    ctx.strokeStyle = 'rgba(212,170,12,0.8)';
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.4, 0, TAU);
    ctx.stroke();
  }
}

export function well(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  const cx = x + s / 2, cy = y + s / 2;
  const g = ctx.createRadialGradient(cx, cy, s * 0.04, cx, cy, s * 0.4);
  g.addColorStop(0, '#0a0810');
  g.addColorStop(1, '#2a1a4a');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.4, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(128,87,189,0.85)';
  ctx.lineWidth = s * 0.05;
  ctx.stroke();
}

export function conveyor(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, dir: Dir) {
  ctx.fillStyle = 'rgba(20,20,26,0.75)';
  roundRect(ctx, x + s * 0.04, y + s * 0.04, s * 0.92, s * 0.92, s * 0.14);
  ctx.fill();
  arrow(ctx, x + s / 2, y + s / 2, s * 0.62, dir, 'rgba(115,242,255,0.95)');
}

export function switchCell(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.fillStyle = 'rgba(25,25,36,0.8)';
  roundRect(ctx, x + s * 0.1, y + s * 0.1, s * 0.8, s * 0.8, s * 0.2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + s / 2, y + s / 2, s * 0.22, 0, TAU);
  ctx.fillStyle = '#ff9a3c';
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = s * 0.04;
  ctx.stroke();
}

/** Elevator tower: top cat on show, a second peeking behind it, count badge, glowing door(s). */
export function elevator(
  ctx: CanvasRenderingContext2D, c: Cell, x: number, y: number, s: number,
  queue: Cat[],
) {
  const pad = s * 0.05;
  ctx.fillStyle = '#2f3040';
  roundRect(ctx, x + pad, y + pad, s - pad * 2, s - pad * 2, s * 0.16);
  ctx.fill();
  ctx.strokeStyle = '#6b6d86';
  ctx.lineWidth = s * 0.04;
  ctx.stroke();
  const doors: Dir[] = c.allDoors ? ['U', 'R', 'D', 'L'] : c.door ? [c.door] : [];
  ctx.fillStyle = 'rgba(255,214,90,0.95)';
  for (const d of doors) {
    const t = s * 0.045;
    if (d === 'U') ctx.fillRect(x + s * 0.3, y + pad - t / 2, s * 0.4, t * 1.6);
    if (d === 'D') ctx.fillRect(x + s * 0.3, y + s - pad - t * 1.1, s * 0.4, t * 1.6);
    if (d === 'L') ctx.fillRect(x + pad - t / 2, y + s * 0.3, t * 1.6, s * 0.4);
    if (d === 'R') ctx.fillRect(x + s - pad - t * 1.1, y + s * 0.3, t * 1.6, s * 0.4);
  }
  const second = queue[1];
  if (second) cat(ctx, second, x + s * 0.5, y + s * 0.36, s * 0.34, 0.65);
  const top = queue[0];
  if (top) cat(ctx, top, x + s * 0.5, y + s * 0.56, s * 0.5, 1);
  if (queue.length > 0) badge(ctx, queue.length, x + s * 0.8, y + s * 0.2, s * 0.15);
}

/** A cat face centred at (cx, cy) with body size `size`. */
export function cat(ctx: CanvasRenderingContext2D, k: Cat, cx: number, cy: number, size: number, alpha = 1, hiddenColor = false) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const r = size / 2;
  if (!hiddenColor && drawCatSprite(ctx, k.color, k.id, performance.now(), cx, cy + size * 0.62, size * 1.3)) {
    cat_badges(ctx, k, cx, cy, r);
    ctx.restore();
    return;
  }
  const fill = hiddenColor ? '#8b8b96' : colorCss(k.color);
  const dark = hiddenColor ? '#4d4d58' : shade(k.color, -0.4);
  ctx.fillStyle = fill;
  ctx.strokeStyle = dark;
  ctx.lineWidth = Math.max(1.5, size * 0.06);
  // ears
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + sx * r * 0.85, cy - r * 0.15);
    ctx.lineTo(cx + sx * r * 0.7, cy - r * 1.1);
    ctx.lineTo(cx + sx * r * 0.15, cy - r * 0.75);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(cx, cy, r, r * 0.88, 0, 0, TAU);
  ctx.fill();
  ctx.stroke();
  if (hiddenColor) {
    text(ctx, '?', cx, cy, r * 1.1, '#fff');
  } else {
    ctx.fillStyle = '#16161e';
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(cx + sx * r * 0.36, cy - r * 0.05, r * 0.12, r * 0.18, 0, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(cx + sx * r * 0.36 + r * 0.03, cy - r * 0.1, r * 0.04, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = dark;
    ctx.lineWidth = Math.max(1, size * 0.035);
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.12, cy + r * 0.22);
    ctx.lineTo(cx, cy + r * 0.32);
    ctx.lineTo(cx + r * 0.12, cy + r * 0.22);
    ctx.stroke();
  }
  cat_badges(ctx, k, cx, cy, r);
  ctx.restore();
}

/** Starred and barrier-cutter badges, drawn over either cat style. */
function cat_badges(ctx: CanvasRenderingContext2D, k: Cat, cx: number, cy: number, r: number) {
  if (k.starred) star(ctx, cx + r * 0.78, cy - r * 0.72, r * 0.38, '#ffd400');
  if (k.clearsBarriers) {
    const bx = cx + r * 0.7, by = cy + r * 0.62;
    ctx.beginPath();
    ctx.arc(bx, by, r * 0.34, 0, TAU);
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(bx, by, r * 0.22, 0, TAU);
    ctx.lineWidth = r * 0.1;
    ctx.strokeStyle = k.barrierColor === undefined ? '#d9d9e0' : colorCss(k.barrierColor);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(bx, by, r * 0.07, 0, TAU);
    ctx.fillStyle = ctx.strokeStyle;
    ctx.fill();
  }
}
