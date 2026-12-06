// Animated board-piece art: walls, comets, asteroids, wells, dust, fuse ring, force-bubble lock, cloaked-cat orb, glossy star.
// All drawn from code; time comes from the shared clock set once per frame by the board view.

const TAU = Math.PI * 2;
type RGB = [number, number, number];

let clock = 0;
export function setClock(ms: number) { clock = ms; }
export const seconds = () => clock / 1000;

const rgba = (c: RGB | number[], a: number) => `rgba(${c[0]! | 0},${c[1]! | 0},${c[2]! | 0},${a})`;
const lit = (c: RGB, k: number): RGB => [c[0] + (255 - c[0]) * k, c[1] + (255 - c[1]) * k, c[2] + (255 - c[2]) * k];
const drk = (c: RGB, k: number): RGB => [c[0] * (1 - k), c[1] * (1 - k), c[2] * (1 - k)];
function hash(i: number): number {
  let h = Math.imul(i | 0, 374761393) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) { ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.max(0.5, r)); }
function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: RGB, a: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(c, a));
  g.addColorStop(1, rgba(c, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
function star4(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: RGB, a: number) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, x, y, r, c, a * 0.7);
  ctx.strokeStyle = rgba(lit(c, 0.7), a);
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(x - r * 1.2, y); ctx.lineTo(x + r * 1.2, y);
  ctx.moveTo(x, y - r * 1.2); ctx.lineTo(x, y + r * 1.2);
  ctx.stroke();
  ctx.restore();
}

/** Steel hull plating: bevel, rivets, faint hazard stripe, slow light sweep. */
export function wallHull(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  const t = seconds(), p = s * 0.05;
  rr(ctx, x + p, y + p, s - 2 * p, s - 2 * p, s * 0.12);
  const g = ctx.createLinearGradient(x, y, x + s, y + s);
  g.addColorStop(0, '#5d6475'); g.addColorStop(1, '#2f3442');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = '#161923'; ctx.lineWidth = s * 0.04; ctx.stroke();
  rr(ctx, x + s * 0.16, y + s * 0.16, s * 0.68, s * 0.68, s * 0.06);
  ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.save();
  rr(ctx, x + s * 0.16, y + s * 0.16, s * 0.68, s * 0.68, s * 0.06); ctx.clip();
  ctx.fillStyle = 'rgba(255,196,40,.13)';
  for (let i = -4; i < 8; i++) {
    ctx.beginPath();
    ctx.moveTo(x + i * s * 0.2, y + s); ctx.lineTo(x + i * s * 0.2 + s * 0.1, y + s);
    ctx.lineTo(x + i * s * 0.2 + s * 1.1, y); ctx.lineTo(x + i * s * 0.2 + s, y);
    ctx.fill();
  }
  const sw = ((t * 0.35) % 1.6 - 0.3) * s;
  const gg = ctx.createLinearGradient(x + sw, y, x + sw + s * 0.25, y + s * 0.25);
  gg.addColorStop(0, 'rgba(255,255,255,0)'); gg.addColorStop(0.5, 'rgba(255,255,255,.22)'); gg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gg; ctx.fillRect(x, y, s, s);
  ctx.restore();
  for (const [a, b] of [[0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]] as const) {
    ctx.fillStyle = '#1a1d27'; ctx.beginPath(); ctx.arc(x + s * a, y + s * b, s * 0.04, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(x + s * a - 0.6, y + s * b - 0.6, s * 0.015, 0, TAU); ctx.fill();
  }
}

/** Frozen comet: faceted ice ball, frost sparkle and drifting flakes. */
export function cometIce(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  const t = seconds(), cx = x + s / 2, cy = y + s / 2, r = s * 0.3;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(ctx, cx, cy, s * 0.55, [120, 190, 255], 0.35); ctx.restore();
  for (let i = 0; i < 14; i++) {
    const u = (t * 0.25 + hash(i)) % 1, a = hash(i + 9) * TAU;
    ctx.fillStyle = rgba([200, 230, 255], (1 - u) * 0.7);
    ctx.beginPath(); ctx.arc(cx + Math.cos(a) * (r + u * s * 0.25), cy + Math.sin(a) * (r + u * s * 0.25), 1.1 * (1 - u) + 0.3, 0, TAU); ctx.fill();
  }
  const g = ctx.createRadialGradient(cx - r * 0.4, cy - r * 0.45, 1, cx, cy, r);
  g.addColorStop(0, '#f4fbff'); g.addColorStop(0.6, '#a8d4f5'); g.addColorStop(1, '#5a93d0');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1;
  for (const [a, b, c2, d] of [[-0.5, -0.3, 0.3, 0.1], [0.1, -0.6, 0.2, 0.5], [-0.3, 0.3, 0.5, 0.5], [-0.6, 0.05, -0.1, 0.6]] as const) {
    ctx.beginPath(); ctx.moveTo(cx + a * r, cy + b * r); ctx.lineTo(cx + c2 * r, cy + d * r); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(235,248,255,.9)'; ctx.lineWidth = s * 0.03; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke();
  star4(ctx, cx - r * 0.35 + Math.sin(t * 2) * 2, cy - r * 0.4, 4, [255, 255, 255], 0.5 + 0.5 * Math.sin(t * 3) ** 2);
}

function rockPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, rot: number, seed: number, n = 10, jag = 0.18) {
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rot, rad = r * (1 - jag / 2 + jag * hash(seed * 13 + i));
    const px = cx + Math.cos(a) * rad, py = cy + Math.sin(a) * rad;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath();
}

/** Shaded rock lit from the upper left with craters. Drifting rocks tumble slowly; anchored ones sit still on a bolt plate. */
export function asteroidShaded(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, anchor: boolean, seed = 0) {
  const cx = x + s / 2, cy = y + s / 2, rot = anchor ? 0 : seconds() * 0.35 + seed;
  const shape = (anchor ? 4 : 1) + (seed % 5);
  const base: RGB = anchor ? [130, 128, 142] : [190, 125, 80];
  const g = ctx.createRadialGradient(cx - s * 0.12, cy - s * 0.14, 2, cx, cy, s * 0.4);
  g.addColorStop(0, rgba(lit(base, 0.35), 1)); g.addColorStop(1, rgba(drk(base, 0.5), 1));
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 6;
  rockPath(ctx, cx, cy, s * 0.37, rot, shape); ctx.fillStyle = g; ctx.fill(); ctx.restore();
  ctx.save(); rockPath(ctx, cx, cy, s * 0.37, rot, shape); ctx.clip();
  for (let i = 0; i < 4; i++) {
    const a = hash(i + 7 + shape) * TAU + rot, d = hash(i + 17 + shape) * s * 0.2, px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d, r = s * (0.04 + hash(i + 27) * 0.05);
    ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.arc(px, py, r, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.beginPath(); ctx.arc(px - r * 0.25, py - r * 0.3, r * 0.8, Math.PI * 1.1, Math.PI * 1.9); ctx.fill();
  }
  ctx.restore();
  rockPath(ctx, cx, cy, s * 0.37, rot, shape); ctx.strokeStyle = 'rgba(255,230,200,.5)'; ctx.lineWidth = 1.1; ctx.stroke();
  if (anchor) {
    ctx.fillStyle = '#2b2b36'; rr(ctx, cx - s * 0.1, cy - s * 0.1, s * 0.2, s * 0.2, 3); ctx.fill();
    ctx.strokeStyle = '#9a98aa'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#bdbbcc'; ctx.beginPath(); ctx.arc(cx, cy, s * 0.04, 0, TAU); ctx.fill();
  }
}

/** Gravity well: motes spiral in toward a black center, speeding up as they fall. */
export function wellInflow(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  const t = seconds(), cx = x + s / 2, cy = y + s / 2;
  ctx.fillStyle = '#04030c'; ctx.beginPath(); ctx.arc(cx, cy, s * 0.4, 0, TAU); ctx.fill();
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 60; i++) {
    const arm = i % 3, u = (t * 0.28 + hash(i)) % 1, r = s * 0.4 * (1 - u * u), a = (arm * TAU) / 3 + u * 5 + hash(i + 3);
    ctx.fillStyle = rgba(lit([150, 110, 255], u * 0.5), (1 - u * 0.6) * 0.9);
    ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1.1 * (s / 64) + (1 - u), 0, TAU); ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(140,100,255,.6)'; ctx.lineWidth = s * 0.03; ctx.beginPath(); ctx.arc(cx, cy, s * 0.4, 0, TAU); ctx.stroke();
}

/** Cosmic dust: translucent violet motes floating across a dashed tile. */
export function dustMotes(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, seed: number) {
  const t = seconds(), p = s * 0.05, k = (seed % 97) * 7;
  ctx.save();
  rr(ctx, x + p, y + p, s - 2 * p, s - 2 * p, s * 0.18); ctx.clip();
  ctx.fillStyle = '#1a1230'; ctx.fillRect(x, y, s, s);
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 34; i++) {
    const px = x + ((hash(i + k) * s + t * (4 + hash(i + 9 + k) * 8)) % s), py = y + hash(i + 40 + k) * s + Math.sin(t + i) * 3;
    glow(ctx, px, py, 3 + hash(i + 7 + k) * 6, [170, 130, 255], 0.35);
    ctx.fillStyle = rgba([220, 200, 255], 0.5); ctx.fillRect(px - 0.5, py - 0.5, 1.2, 1.2);
  }
  ctx.restore();
  rr(ctx, x + p, y + p, s - 2 * p, s - 2 * p, s * 0.18);
  ctx.strokeStyle = 'rgba(150,110,230,.55)'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]); ctx.stroke(); ctx.setLineDash([]);
}

/** Fuse ring around a galaxy: one glowing segment per remaining move; the last one flashes. */
export function fuseRing(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, s: number, count: number) {
  const t = seconds(), n = Math.min(Math.max(count, 1), 8), seg = TAU / n;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const a0 = -Math.PI / 2 + i * seg + 0.12, flash = count === 1 ? 0.5 + 0.5 * Math.sin(t * 10) : 1;
    ctx.strokeStyle = rgba([255, 150 + 40 * flash, 50], 0.95 * flash);
    ctx.shadowColor = '#ff8a30'; ctx.shadowBlur = s * 0.12;
    ctx.lineWidth = s * 0.07;
    ctx.beginPath(); ctx.arc(cx, cy, r, a0, a0 + seg - 0.24); ctx.stroke();
  }
  ctx.restore();
}

/** Locked galaxy: a shimmering hex force bubble with a small padlock. */
export function lockBubble(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  const t = seconds(), cx = x + s / 2, cy = y + s / 2;
  ctx.fillStyle = 'rgba(8,10,28,.55)'; rr(ctx, x + s * 0.06, y + s * 0.06, s * 0.88, s * 0.88, s * 0.2); ctx.fill();
  ctx.save(); rr(ctx, x + s * 0.06, y + s * 0.06, s * 0.88, s * 0.88, s * 0.2); ctx.clip();
  const R = s * 0.13;
  for (let r = -1; r < 7; r++) for (let c = -1; c < 7; c++) {
    const hx = x + c * R * 1.73 + (r % 2 ? R * 0.87 : 0), hy = y + r * R * 1.5, w = Math.max(0, Math.sin((t * 1.4 - (hx + hy - x - y) / s * 2.5) * Math.PI));
    ctx.beginPath();
    for (let k = 0; k < 6; k++) { const a = (k * TAU) / 6 + TAU / 12; if (k) ctx.lineTo(hx + Math.cos(a) * R * 0.9, hy + Math.sin(a) * R * 0.9); else ctx.moveTo(hx + Math.cos(a) * R * 0.9, hy + Math.sin(a) * R * 0.9); }
    ctx.closePath();
    ctx.strokeStyle = rgba([100, 200, 255], 0.25 + 0.6 * w); ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = rgba([100, 200, 255], 0.06 + 0.25 * w); ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = '#d8f4ff'; rr(ctx, cx - s * 0.09, cy - s * 0.04, s * 0.18, s * 0.15, 3); ctx.fill();
  ctx.strokeStyle = '#d8f4ff'; ctx.lineWidth = Math.max(1.5, s * 0.03); ctx.beginPath(); ctx.arc(cx, cy - s * 0.04, s * 0.05, Math.PI, 0); ctx.stroke();
}

/** Hidden-colour cat: a plain gray orb with a bobbing question mark. `size` is the usual cat size. */
export function cloakedOrb(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  const t = seconds(), r = size * 0.42;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(ctx, cx, cy, size * 0.8, [150, 150, 190], 0.2); ctx.restore();
  ctx.fillStyle = '#6a6a82'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(230,230,255,.6)'; ctx.lineWidth = Math.max(1.5, size * 0.04); ctx.beginPath(); ctx.arc(cx, cy, r * 1.2, 0, TAU); ctx.stroke();
  ctx.save(); ctx.translate(cx, cy + Math.sin(t * 2) * size * 0.02); ctx.rotate(Math.sin(t * 1.3) * 0.12);
  ctx.font = `800 ${size * 0.55}px system-ui, -apple-system, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff'; ctx.fillText('?', 0, size * 0.02); ctx.restore();
}

/** Glossy gold star with a bevel and a sparkle that crosses it. */
export function glossyStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  const t = seconds();
  const path = (rad: number, ir: number) => {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? ir : rad; ctx.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); }
    ctx.closePath();
  };
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(ctx, cx, cy, r * 1.5, [255, 200, 40], 0.3); ctx.restore();
  path(r, r * 0.44);
  const g = ctx.createLinearGradient(0, cy - r, 0, cy + r); g.addColorStop(0, '#fff0a0'); g.addColorStop(1, '#e0a010');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = '#8a5a00'; ctx.lineWidth = Math.max(1, r * 0.18); ctx.lineJoin = 'round'; ctx.stroke();
  path(r * 0.62, r * 0.28); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fill();
  const u = (t * 0.5) % 1;
  star4(ctx, cx - r * 0.3 + u * r * 0.6, cy - r * 0.38 + u * r * 0.3, Math.max(2, r * 0.3), [255, 255, 255], Math.sin(u * Math.PI));
}
