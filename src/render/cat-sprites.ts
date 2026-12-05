// Painted helmet-kitten sprites: one WebP atlas, a row per COLORS index, 24 idle frames per row.
// Built by tools/make-cat-atlas.py. If the image is missing or still loading, callers fall back to the vector cat.

export const CAT_FRAMES = 24;
export const CAT_W = 120;
export const CAT_H = 138;
const FRAME_MS = 83;

let img: HTMLImageElement | null = null;
let ready = false;
const listeners = new Set<() => void>();

const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function loadCatSprites(): void {
  if (img || typeof Image === 'undefined') return;
  img = new Image();
  img.onload = () => { ready = true; listeners.forEach(f => f()); };
  img.src = `${import.meta.env.BASE_URL}cats/helm-atlas.webp`;
}

export function onCatSpritesReady(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

export const catSpritesReady = () => ready;

/** Draw one cat frame; (cx, baseY) is the bottom-centre of the sprite. Returns false if sprites are not ready. */
export function drawCatSprite(ctx: CanvasRenderingContext2D, color: number, id: number, now: number, cx: number, baseY: number, height: number): boolean {
  if (!ready || !img) return false;
  const frame = reduceMotion() ? 0 : (Math.floor(now / FRAME_MS) + id * 5) % CAT_FRAMES;
  const w = (height * CAT_W) / CAT_H;
  ctx.drawImage(img, frame * CAT_W, color * CAT_H, CAT_W, CAT_H, cx - w / 2, baseY - height, w, height);
  return true;
}
