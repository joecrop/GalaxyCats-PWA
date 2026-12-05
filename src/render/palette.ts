import { COLORS } from '../levels/pack-format';

// Same hues as the iOS SpriteFactory.uiColor. Indexed by COLORS.
const RGB: Record<(typeof COLORS)[number], [number, number, number]> = {
  pink: [0.96, 0.56, 0.74], blue: [0.18, 0.53, 0.76], cyan: [0.28, 0.79, 0.69], yellow: [0.96, 0.82, 0.25],
  white: [0.97, 0.97, 0.97], red: [0.91, 0.3, 0.24], green: [0.15, 0.68, 0.38], orange: [0.9, 0.49, 0.13],
  black: [0.17, 0.24, 0.31], purple: [0.56, 0.27, 0.68], gold: [0.83, 0.67, 0.05],
};

const to255 = (v: number) => Math.round(v * 255);

export function colorCss(idx: number | undefined, alpha = 1): string {
  if (idx === undefined) return `rgba(178,178,242,${alpha})`; // iridescent fallback
  const [r, g, b] = RGB[COLORS[idx]!];
  return `rgba(${to255(r)},${to255(g)},${to255(b)},${alpha})`;
}

/** Slightly lighter / darker variants for gradients and outlines. */
export function shade(idx: number | undefined, amt: number): string {
  const base = idx === undefined ? [0.7, 0.7, 0.95] : RGB[COLORS[idx]!];
  const f = (v: number) => to255(Math.max(0, Math.min(1, amt >= 0 ? v + (1 - v) * amt : v * (1 + amt))));
  return `rgb(${f(base[0]!)},${f(base[1]!)},${f(base[2]!)})`;
}

/** 0-255 RGB of a game colour; very dark colours (black) are lifted so glows stay visible on the dark board. */
export function rgbOf(idx: number | undefined): [number, number, number] {
  const base = idx === undefined ? [0.7, 0.7, 0.95] : RGB[COLORS[idx]!];
  let c: [number, number, number] = [to255(base[0]!), to255(base[1]!), to255(base[2]!)];
  const lum = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
  if (lum < 90) c = c.map(v => Math.round(v + (255 - v) * 0.55)) as [number, number, number];
  return c;
}
