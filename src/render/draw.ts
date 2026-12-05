// Procedural drawing for every piece. All functions draw into a cell-sized square at (x, y) with side `s`.
import type { Cat, Cell, Dir } from '../engine/types';
import { colorCss, rgbOf, shade } from './palette';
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
type RGB = [number, number, number];
const rgba = (c: RGB, a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const lift = (c: RGB, k: number): RGB => [c[0] + (255 - c[0]) * k, c[1] + (255 - c[1]) * k, c[2] + (255 - c[2]) * k];
function hueShift(c: RGB, deg: number): RGB {
  const [r, g, b] = [c[0] / 255, c[1] / 255, c[2] / 255], mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) { h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
  const sat = mx ? d / mx : 0;
  h = (h + deg + 360) % 360;
  const k = h / 60, cc = mx * sat, x = cc * (1 - Math.abs((k % 2) - 1)), m = mx - cc;
  const q = k < 1 ? [cc, x, 0] : k < 2 ? [x, cc, 0] : k < 3 ? [0, cc, x] : k < 4 ? [0, x, cc] : k < 5 ? [x, 0, cc] : [cc, 0, x];
  return [(q[0]! + m) * 255, (q[1]! + m) * 255, (q[2]! + m) * 255];
}
function hash01(seed: number, i: number): number {
  let h = (seed ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function strHash(str: string): number { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; }

/** Point on the perimeter of a rounded rect (x,y,w,h,r) at fraction u in [0,1), inset by d. */
function perimeter(x0: number, y0: number, w0: number, h0: number, r0: number, u: number, d: number): [number, number] {
  const x = x0 + d, y = y0 + d, w = w0 - 2 * d, h = h0 - 2 * d, r = Math.max(1, r0 - d);
  const sw = w - 2 * r, sh = h - 2 * r, arc = (Math.PI * r) / 2, L = 2 * sw + 2 * sh + 4 * arc;
  let t = (((u % 1) + 1) % 1) * L;
  if (t < sw) return [x + r + t, y]; t -= sw;
  if (t < arc) { const a = -Math.PI / 2 + t / r; return [x + w - r + r * Math.cos(a), y + r + r * Math.sin(a)]; } t -= arc;
  if (t < sh) return [x + w, y + r + t]; t -= sh;
  if (t < arc) { const a = t / r; return [x + w - r + r * Math.cos(a), y + h - r + r * Math.sin(a)]; } t -= arc;
  if (t < sw) return [x + w - r - t, y + h]; t -= sw;
  if (t < arc) { const a = Math.PI / 2 + t / r; return [x + r + r * Math.cos(a), y + h - r + r * Math.sin(a)]; } t -= arc;
  if (t < sh) return [x, y + h - r - t]; t -= sh;
  const a = Math.PI + t / r;
  return [x + r + r * Math.cos(a), y + r + r * Math.sin(a)];
}

/**
 * Galaxy cell: a black body with a glittering colored edge. Soft drifting nebula clouds (hue-shifted) plus fine
 * stardust lanes that stream around the rim, inner lanes faster. Sides that join another cell of the same piece
 * get no edge, so a multi-cell piece reads as one shape.
 */
export interface GalaxyJoins { r: boolean; d: boolean; l: boolean; u: boolean; ur: boolean; dr: boolean; dl: boolean; ul: boolean }

export function galaxyCell(ctx: CanvasRenderingContext2D, c: Cell, x: number, y: number, s: number, j: GalaxyJoins, t: number) {
  const veiled = (c.reveal ?? 0) > 0;
  const pad = s * 0.06;
  const r0 = s * 0.2;
  const joinR = j.r, joinD = j.d, joinL = j.l, joinU = j.u;
  // The body runs right up to the cell edge on joined sides, so a multi-cell piece is one unbroken shape.
  const X0 = x + (joinL ? 0 : pad), X1 = x + s - (joinR ? 0 : pad), Y0 = y + (joinU ? 0 : pad), Y1 = y + s - (joinD ? 0 : pad);
  // corner kinds: 0 = square, 1 = rounded (open both sides), 2 = concave notch (joined both sides, diagonal missing)
  const kTL = joinL && joinU ? (j.ul ? 0 : 2) : joinL || joinU ? 0 : 1;
  const kTR = joinR && joinU ? (j.ur ? 0 : 2) : joinR || joinU ? 0 : 1;
  const kBR = joinR && joinD ? (j.dr ? 0 : 2) : joinR || joinD ? 0 : 1;
  const kBL = joinL && joinD ? (j.dl ? 0 : 2) : joinL || joinD ? 0 : 1;
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(X0 + (kTL === 1 ? r0 : 0), Y0);
    if (kTR === 1) { ctx.lineTo(X1 - r0, Y0); ctx.arcTo(X1, Y0, X1, Y0 + r0, r0); }
    else if (kTR === 2) { ctx.lineTo(X1 - pad, Y0); ctx.lineTo(X1 - pad, Y0 + pad); ctx.lineTo(X1, Y0 + pad); }
    else ctx.lineTo(X1, Y0);
    if (kBR === 1) { ctx.lineTo(X1, Y1 - r0); ctx.arcTo(X1, Y1, X1 - r0, Y1, r0); }
    else if (kBR === 2) { ctx.lineTo(X1, Y1 - pad); ctx.lineTo(X1 - pad, Y1 - pad); ctx.lineTo(X1 - pad, Y1); }
    else ctx.lineTo(X1, Y1);
    if (kBL === 1) { ctx.lineTo(X0 + r0, Y1); ctx.arcTo(X0, Y1, X0, Y1 - r0, r0); }
    else if (kBL === 2) { ctx.lineTo(X0 + pad, Y1); ctx.lineTo(X0 + pad, Y1 - pad); ctx.lineTo(X0, Y1 - pad); }
    else ctx.lineTo(X0, Y1);
    if (kTL === 1) { ctx.lineTo(X0, Y0 + r0); ctx.arcTo(X0, Y0, X0 + r0, Y0, r0); }
    else if (kTL === 2) { ctx.lineTo(X0, Y0 + pad); ctx.lineTo(X0 + pad, Y0 + pad); ctx.lineTo(X0 + pad, Y0); }
    else ctx.lineTo(X0, Y0);
    ctx.closePath();
  };
  // Where one side is joined, the other open and the diagonal cell belongs to the piece, the open edge stops
  // r0 - pad short so it can bend into the concave fillet drawn by the neighbouring cell.
  const trim = r0 - pad;
  const lines = { tl: !joinU && joinL && j.ul ? trim : 0, tr: !joinU && joinR && j.ur ? trim : 0, rt: !joinR && joinU && j.ur ? trim : 0, rb: !joinR && joinD && j.dr ? trim : 0,
    br: !joinD && joinR && j.dr ? trim : 0, bl: !joinD && joinL && j.dl ? trim : 0, lb: !joinL && joinD && j.dl ? trim : 0, lt: !joinL && joinU && j.ul ? trim : 0 };
  const rr = (k: number) => (k === 1 ? r0 : 0);
  if (veiled) {
    const g = ctx.createLinearGradient(x, y, x, y + s);
    g.addColorStop(0, '#b8b8c0');
    g.addColorStop(1, '#9a9aa6');
    ctx.fillStyle = g;
    body();
    ctx.fill();
    ctx.strokeStyle = '#6d6d78';
    ctx.lineWidth = Math.max(1.5, s * 0.04);
    edgeLines(ctx, X0, Y0, X1, Y1, rr(kTL), rr(kTR), rr(kBR), rr(kBL), joinU, joinR, joinD, joinL, lines);
    return;
  }
  const col = rgbOf(c.color);
  const band = s * 0.27;
  const w = X1 - X0, h = Y1 - Y0;
  const seed = strHash(`${c.pieceId ?? ''}|${c.color}`);
  const time = t / 1000;
  ctx.fillStyle = '#02020a';
  body();
  ctx.fill();

  ctx.save();
  body();
  ctx.clip();
  ctx.globalCompositeOperation = 'lighter';
  // inner rim light: layered strokes falling off inward
  body();
  for (let k = 6; k >= 1; k--) {
    ctx.lineWidth = (band * 2 * k) / 6;
    ctx.strokeStyle = rgba(col, 0.075);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  // joined sides: fade the rim out toward the join so the piece reads as one body
  const m = band + pad;
  const fade = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, '#02020a');
    g.addColorStop(0.55, 'rgba(2,2,10,0.85)');
    g.addColorStop(1, 'rgba(2,2,10,0)');
    ctx.fillStyle = g;
    ctx.fillRect(rx, ry, rw, rh);
  };
  if (joinR) fade(x + s, 0, x + s - m, 0, x + s - m, y, m, s);
  if (joinL) fade(x, 0, x + m, 0, x, y, m, s);
  if (joinD) fade(0, y + s, 0, y + s - m, x, y + s - m, s, m);
  if (joinU) fade(0, y, 0, y + m, x, y, s, m);
  ctx.globalCompositeOperation = 'lighter';
  const skip = (qx: number, qy: number) => {
    const inStraightY = qy > Y0 + r0 && qy < Y1 - r0, inStraightX = qx > X0 + r0 && qx < X1 - r0;
    return (joinR && inStraightY && qx > X1 - m) || (joinL && inStraightY && qx < X0 + m) ||
      (joinD && inStraightX && qy > Y1 - m) || (joinU && inStraightX && qy < Y0 + m);
  };
  // nebula clouds
  for (let i = 0; i < 5; i++) {
    const u = hash01(seed, i) + time * (hash01(seed, i + 40) - 0.5) * 0.05;
    const d = band * (0.05 + hash01(seed, i + 10) * 0.55) + band * 0.06 * Math.sin(time * 0.7 + i * 2);
    const [qx, qy] = perimeter(X0, Y0, w, h, r0, u, d);
    if (skip(qx, qy)) continue;
    const cc = hueShift(col, (hash01(seed, i + 20) - 0.5) * 70), rad = s * (0.13 + hash01(seed, i + 30) * 0.1);
    const g = ctx.createRadialGradient(qx, qy, 0, qx, qy, rad);
    g.addColorStop(0, rgba(cc, 0.45));
    g.addColorStop(1, rgba(cc, 0));
    ctx.fillStyle = g;
    ctx.fillRect(qx - rad, qy - rad, rad * 2, rad * 2);
  }
  // stardust lanes: inner lanes are faster and brighter
  const per = Math.max(10, Math.round(s * 0.42));
  for (let l = 0; l < 3; l++) {
    const f = l / 2, speed = 0.05 - l * 0.013, dBase = band * (0.1 + l * 0.27);
    for (let i = 0; i < per; i++) {
      const k = l * 1000 + i;
      const u = hash01(seed, k + 100) + time * speed;
      const [qx, qy] = perimeter(X0, Y0, w, h, r0, u, Math.max(1, dBase + (hash01(seed, k + 200) - 0.5) * s * 0.05));
      if (skip(qx, qy)) continue;
      const tw = 0.55 + 0.45 * Math.sin(time * 3 + hash01(seed, k + 300) * 6.28);
      ctx.fillStyle = rgba(lift(col, 0.65 * (1 - f)), (0.3 + 0.6 * (1 - f)) * tw);
      const sz = Math.max(0.7, s * (0.011 + hash01(seed, k + 400) * 0.014));
      ctx.fillRect(qx - sz / 2, qy - sz / 2, sz, sz);
    }
  }
  // one travelling glint
  {
    const [qx, qy] = perimeter(X0, Y0, w, h, r0, hash01(seed, 7) + time * 0.09, band * 0.18);
    if (!skip(qx, qy)) {
      const rad = s * 0.1, g = ctx.createRadialGradient(qx, qy, 0, qx, qy, rad);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.4, rgba(col, 0.5));
      g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g;
      ctx.fillRect(qx - rad, qy - rad, rad * 2, rad * 2);
    }
  }
  ctx.restore();
  // complete border on every open side; joined sides have none, so the piece outline is one closed loop
  ctx.save();
  ctx.lineWidth = Math.max(1.2, s * 0.03);
  ctx.lineCap = 'butt';
  ctx.strokeStyle = rgba(lift(col, 0.3), 0.9);
  edgeLines(ctx, X0, Y0, X1, Y1, rr(kTL), rr(kTR), rr(kBR), rr(kBL), joinU, joinR, joinD, joinL, lines);
  ctx.restore();
  // concave corners: a fillet with the same radius as the outer corners, so the outline is one smooth loop
  for (const [kind, h2, v2] of [[kTL, -1, -1], [kTR, 1, -1], [kBR, 1, 1], [kBL, -1, 1]] as const) {
    if (kind !== 2) continue;
    const pcx = h2 > 0 ? X1 - pad : X0 + pad, pcy = v2 > 0 ? Y1 - pad : Y0 + pad;
    const ccx = pcx + h2 * r0, ccy = pcy + v2 * r0;
    const a1 = Math.atan2(-v2 * r0, 0), a2 = Math.atan2(0, -h2 * r0);
    let d = a2 - a1;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d <= -Math.PI) d += Math.PI * 2;
    const spandrel = () => { ctx.beginPath(); ctx.moveTo(pcx, pcy); ctx.lineTo(ccx, ccy - v2 * r0); ctx.arc(ccx, ccy, r0, a1, a2, d < 0); ctx.closePath(); };
    ctx.save();
    ctx.fillStyle = '#02020a';
    spandrel();
    ctx.fill();
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath();
    ctx.arc(ccx, ccy, r0, a1, a2, d < 0);
    for (let k = 4; k >= 1; k--) { ctx.lineWidth = (band * 1.2 * k) / 4; ctx.strokeStyle = rgba(col, 0.09); ctx.stroke(); }
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.arc(ccx, ccy, r0, a1, a2, d < 0);
    ctx.lineWidth = Math.max(1.2, s * 0.03);
    ctx.strokeStyle = rgba(lift(col, 0.3), 0.9);
    ctx.stroke();
    ctx.restore();
  }
}

/** Strokes the sides of a rounded rect that are not joined to a neighbour, with arcs at fully-open corners. */
function edgeLines(ctx: CanvasRenderingContext2D, X0: number, Y0: number, X1: number, Y1: number, rTL: number, rTR: number, rBR: number, rBL: number, jU: boolean, jR: boolean, jD: boolean, jL: boolean,
  tr: { tl: number; tr: number; rt: number; rb: number; br: number; bl: number; lb: number; lt: number }) {
  const HP = Math.PI / 2;
  ctx.beginPath();
  if (!jU) { ctx.moveTo(X0 + rTL + tr.tl, Y0); ctx.lineTo(X1 - rTR - tr.tr, Y0); }
  if (rTR) { ctx.moveTo(X1 - rTR, Y0); ctx.arc(X1 - rTR, Y0 + rTR, rTR, -HP, 0); }
  if (!jR) { ctx.moveTo(X1, Y0 + rTR + tr.rt); ctx.lineTo(X1, Y1 - rBR - tr.rb); }
  if (rBR) { ctx.moveTo(X1, Y1 - rBR); ctx.arc(X1 - rBR, Y1 - rBR, rBR, 0, HP); }
  if (!jD) { ctx.moveTo(X1 - rBR - tr.br, Y1); ctx.lineTo(X0 + rBL + tr.bl, Y1); }
  if (rBL) { ctx.moveTo(X0 + rBL, Y1); ctx.arc(X0 + rBL, Y1 - rBL, rBL, HP, Math.PI); }
  if (!jL) { ctx.moveTo(X0, Y1 - rBL - tr.lb); ctx.lineTo(X0, Y0 + rTL + tr.lt); }
  if (rTL) { ctx.moveTo(X0, Y0 + rTL); ctx.arc(X0 + rTL, Y0 + rTL, rTL, Math.PI, Math.PI * 1.5); }
  ctx.stroke();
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
