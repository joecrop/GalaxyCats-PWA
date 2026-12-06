// Glossy gold star used in the HUD, result screen and level list. Dim when `on` is false.
export function Star({ on = true, size = '1em' }: { on?: boolean; size?: string }) {
  const id = on ? 'gs-on' : 'gs-off';
  return (
    <svg class={`star${on ? ' on' : ''}`} width={size} height={size} viewBox="-12 -12 24 24" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="-1" x2="0" y2="1">
          <stop offset="0" stop-color={on ? '#fff0a0' : '#4a4a5c'} />
          <stop offset="1" stop-color={on ? '#e0a010' : '#2a2a38'} />
        </linearGradient>
      </defs>
      <path d={STAR} fill={`url(#${id})`} stroke={on ? '#8a5a00' : '#1c1c28'} stroke-width="1.4" stroke-linejoin="round" />
      {on && <path d={INNER} fill="rgba(255,255,255,0.35)" />}
    </svg>
  );
}

function ring(r: number, ir: number): string {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? ir : r;
    d += `${i ? 'L' : 'M'}${(Math.cos(a) * q).toFixed(2)} ${(Math.sin(a) * q).toFixed(2)}`;
  }
  return d + 'Z';
}
const STAR = ring(10.5, 4.6);
const INNER = ring(6.5, 2.9);
