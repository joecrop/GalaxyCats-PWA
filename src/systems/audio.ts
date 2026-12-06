// Tiny synthesized SFX over Web Audio. No audio files. The context is created on the first user gesture, which iOS requires.
export type Sfx = 'slide' | 'collect' | 'illegal' | 'win' | 'lose' | 'undo' | 'tap';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;

export const getAudio = () => ctx;

/** Call from a pointer/click handler. Safe to call repeatedly. */
export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', gain = 0.5, slideTo?: number) {
  if (!ctx || !master) return;
  const t0 = ctx.currentTime + start;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

/** `n` lets a chain of collects in one move rise in pitch. */
export function sfx(enabled: boolean, name: Sfx, n = 0) {
  if (!enabled || !ctx) return;
  switch (name) {
    case 'slide': tone(300, 0, 0.09, 'triangle', 0.25, 520); break;
    case 'collect': tone(520 * Math.pow(1.122, Math.min(n, 8)), 0, 0.16, 'sine', 0.5); tone(780 * Math.pow(1.122, Math.min(n, 8)), 0.05, 0.14, 'sine', 0.25); break;
    case 'illegal': tone(150, 0, 0.14, 'square', 0.18, 90); break;
    case 'undo': tone(480, 0, 0.1, 'triangle', 0.25, 260); break;
    case 'tap': tone(660, 0, 0.05, 'sine', 0.2); break;
    case 'win': [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.28, 'triangle', 0.4)); break;
    case 'lose': tone(300, 0, 0.5, 'sawtooth', 0.3, 70); break;
  }
}
