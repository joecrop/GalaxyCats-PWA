// Generative space-ambient background music over Web Audio: no audio files, nothing to license, loops forever.
// Slow detuned pads under a soft echoing bell arpeggio, cycling Cmaj9 - Am9 - Fmaj7 - G6 at 78 bpm.
import { getAudio } from './audio';

const BPM = 78;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;
// MIDI chords: [bass, ...pad voices]; arpeggio notes are drawn from the voices an octave up.
const CHORDS: number[][] = [
  [36, 55, 59, 62, 64], // Cmaj9
  [33, 57, 60, 64, 67], // Am9
  [29, 53, 57, 60, 64], // Fmaj7
  [31, 55, 59, 62, 64], // G6
];
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

let out: GainNode | null = null;
let echoIn: GainNode | null = null;
let timer = 0;
let nextBar = 0;
let barNo = 0;
let want = false;
let running = false;

function chain() {
  const ctx = getAudio();
  if (!ctx || out) return;
  out = ctx.createGain();
  out.gain.value = 0;
  out.connect(ctx.destination);
  // echo: delay with filtered feedback, for the bell tails
  echoIn = ctx.createGain();
  const delay = ctx.createDelay(2);
  delay.delayTime.value = BEAT * 0.75;
  const fb = ctx.createGain();
  fb.gain.value = 0.38;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 2200;
  echoIn.connect(delay);
  delay.connect(lp).connect(fb).connect(delay);
  lp.connect(out);
}

function note(freq: number, t: number, dur: number, type: OscillatorType, gain: number, attack: number, echo = 0, detune = 0, cutoff = 0) {
  const ctx = getAudio();
  if (!ctx || !out) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  o.detune.value = detune;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let node: AudioNode = o;
  if (cutoff) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    o.connect(f);
    node = f;
  }
  node.connect(g);
  g.connect(out);
  if (echo && echoIn) { const send = ctx.createGain(); send.gain.value = echo; g.connect(send).connect(echoIn); }
  o.start(t);
  o.stop(t + dur + 0.05);
}

function scheduleBar(t: number, n: number) {
  const [bass, ...voices] = CHORDS[n % CHORDS.length]!;
  note(hz(bass!), t, BAR * 1.05, 'sine', 0.16, 0.6);
  for (const v of voices) {
    note(hz(v), t, BAR * 1.15, 'triangle', 0.05, 1.4, 0, -6, 900);
    note(hz(v), t, BAR * 1.15, 'triangle', 0.05, 1.4, 0, 6, 900);
  }
  // bell arpeggio: eighth notes, a few skipped for breath, one octave up from the pad
  const pool = voices.map(v => v + 12);
  let last = -1;
  for (let i = 0; i < 8; i++) {
    if (Math.random() < 0.28 && i % 4 !== 0) continue;
    let k = Math.floor(Math.random() * pool.length);
    if (k === last) k = (k + 1) % pool.length;
    last = k;
    const octave = Math.random() < 0.18 ? 12 : 0;
    note(hz(pool[k]! + octave), t + i * BEAT * 0.5, 1.4, 'sine', 0.07, 0.01, 0.55);
  }
}

function tick() {
  const ctx = getAudio();
  if (!ctx || !want) return;
  while (nextBar < ctx.currentTime + 1.5) {
    scheduleBar(nextBar, barNo++);
    nextBar += BAR;
  }
}

/** Turn the music on or off (fades). Safe to call before audio is unlocked: it then starts at the first gesture. */
export function setMusic(on: boolean) {
  want = on;
  const ctx = getAudio();
  if (!ctx) return;
  if (!on) {
    if (out) out.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
    return;
  }
  chain();
  if (!out) return;
  out.gain.setTargetAtTime(0.9, ctx.currentTime, 1.2);
  if (!running) {
    running = true;
    nextBar = ctx.currentTime + 0.1;
    timer = window.setInterval(tick, 400);
  }
  if (nextBar < ctx.currentTime) nextBar = ctx.currentTime + 0.1; // after a long pause, do not replay a backlog
  tick();
}
void timer;

// Leaving the app suspends audio; coming back resumes it. iOS may refuse to resume outside a gesture (the context
// reports 'interrupted'), so the next touch retries as well.
function revive() {
  const c = getAudio();
  if (!c) return;
  if (document.hidden) { void c.suspend(); return; }
  void c.resume().then(() => { if (want) setMusic(true); });
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', revive);
  window.addEventListener('pageshow', revive);
  window.addEventListener('pointerdown', () => {
    const c = getAudio();
    if (c && c.state !== 'running') void c.resume().then(() => { if (want) setMusic(true); });
  }, true);
}
