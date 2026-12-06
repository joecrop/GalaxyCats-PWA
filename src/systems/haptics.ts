// Android Chrome has navigator.vibrate. iOS Safari does not, but iOS 17.4+ plays a light tap whenever a native
// <input type="checkbox" switch> is toggled, so on iOS a hidden switch is clicked instead. That tap only fires from
// inside a user gesture, so later pulses of a pattern can be dropped there.
export type HapticEvent = 'snap' | 'illegal' | 'collect' | 'win' | 'lose';
const PATTERNS: Record<HapticEvent, number | number[]> = { snap: 8, illegal: [18, 40, 18], collect: 14, win: [20, 50, 20, 50, 40], lose: [60, 40, 90] };

let tick: HTMLLabelElement | null = null;
function iosTap() {
  if (typeof document === 'undefined') return;
  if (!tick) {
    tick = document.createElement('label');
    tick.setAttribute('aria-hidden', 'true');
    tick.style.cssText = 'position:fixed;left:-100px;top:-100px;width:1px;height:1px;opacity:0;pointer-events:none';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.setAttribute('switch', '');
    tick.appendChild(box);
    document.body.appendChild(tick);
  }
  tick.click();
}

export function haptic(enabled: boolean, e: HapticEvent) {
  if (!enabled || typeof navigator === 'undefined') return;
  if (typeof navigator.vibrate === 'function') {
    try { navigator.vibrate(PATTERNS[e]); } catch { /* ignore */ }
    return;
  }
  const p = PATTERNS[e];
  const n = Array.isArray(p) ? Math.ceil(p.length / 2) : 1; // one tap per vibration pulse
  for (let i = 0; i < n; i++) setTimeout(iosTap, i * 90);
}
