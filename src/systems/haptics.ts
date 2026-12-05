// navigator.vibrate exists on Android Chrome but not on iOS Safari, where this is a silent no-op.
export type HapticEvent = 'snap' | 'illegal' | 'collect' | 'win' | 'lose';
const PATTERNS: Record<HapticEvent, number | number[]> = { snap: 8, illegal: [18, 40, 18], collect: 14, win: [20, 50, 20, 50, 40], lose: [60, 40, 90] };

export function haptic(enabled: boolean, e: HapticEvent) {
  if (!enabled || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try { navigator.vibrate(PATTERNS[e]); } catch { /* ignore */ }
}
