import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Game, starsFor } from '../engine/game';
import { loadLevel } from '../levels/loader';
import { detectMechanics, MECHANIC_CARDS, type MechanicKey } from '../levels/mechanics';
import type { PackLevel } from '../levels/pack-format';
import { BoardView } from '../render/board-view';
import { Star } from './Star';
import { sfx } from '../systems/audio';
import { haptic } from '../systems/haptics';
import type { Settings } from '../systems/save';

interface Props {
  i: number;
  total: number;
  levelId: string;
  seen: string[];
  settings: Settings;
  onSeen(k: string): void;
  onWin(id: string, stars: number): void;
  onSkip(id: string): void;
  onNext(): void;
  onHome(): void;
}

type Overlay = 'none' | 'pause' | 'won' | 'lost';
const LOSS: Record<string, { title: string; body: string }> = {
  detonated: { title: 'Supernova!', body: 'The core went off before it was full.' },
  stranded: { title: 'Lost to a black hole', body: 'That galaxy is gone, and there are not enough left to take every kitten.' },
};

export function LevelScreen(p: Props) {
  const [level, setLevel] = useState<PackLevel | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let live = true;
    loadLevel(p.i).then(l => live && setLevel(l), e => live && setErr(String(e?.message ?? e)));
    return () => { live = false; };
  }, [p.i]);

  if (err) return (
    <div class="screen center">
      <p class="muted">Could not load this level ({err}).</p>
      <button class="btn" onClick={p.onHome}>Back</button>
    </div>
  );
  if (!level) return <div class="screen center"><p class="muted">Loading…</p></div>;
  return <Play {...p} level={level} />;
}

function Play({ level, ...p }: Props & { level: PackLevel }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<BoardView | null>(null);
  const game = useMemo(() => new Game(level), [level]);
  const [, bump] = useState(0);
  const rerender = () => bump(n => n + 1);
  const [overlay, setOverlay] = useState<Overlay>('none');
  const loss = LOSS[game.outcome.kind] ?? LOSS.detonated!;
  const [armSkip, setArmSkip] = useState(false);
  const settings = useRef(p.settings);
  settings.current = p.settings;

  // Mechanic intro cards for anything the player has not met yet.
  const [cards, setCards] = useState<MechanicKey[]>(() => detectMechanics(level).filter(k => !p.seen.includes(k)));

  useEffect(() => {
    const v = new BoardView(canvas.current!, {
      onMove: r => {
        const st = settings.current;
        sfx(st.sound, 'slide');
        r.absorbed.forEach((_, n) => sfx(st.sound, 'collect', n));
        haptic(st.haptics, r.absorbed.length ? 'collect' : 'snap');
        rerender();
        if (r.outcome.kind === 'won') {
          sfx(st.sound, 'win');
          haptic(st.haptics, 'win');
          p.onWin(level.id, game.stars);
          setTimeout(() => setOverlay('won'), 650);
        } else if (r.outcome.kind === 'detonated' || r.outcome.kind === 'stranded') {
          sfx(st.sound, 'lose');
          haptic(st.haptics, 'lose');
          setTimeout(() => setOverlay('lost'), 650);
        }
      },
      onIllegal: () => { sfx(settings.current.sound, 'illegal'); haptic(settings.current.haptics, 'illegal'); },
    });
    view.current = v;
    v.setGame(game);
    return () => v.dispose();
  }, [game]);

  const dismissCard = () => {
    const [first, ...rest] = cards;
    if (first) p.onSeen(first);
    setCards(rest);
  };

  const undo = () => {
    if (game.undo()) { sfx(p.settings.sound, 'undo'); view.current?.refresh(); setOverlay('none'); rerender(); }
  };
  const restart = () => { game.restart(); view.current?.refresh(); setOverlay('none'); rerender(); };

  const best = level.min > 0 ? Math.min(level.min, level.par) : level.par;
  const pace = game.moves <= best ? 3 : game.moves <= level.par ? 2 : 1; // stars you'd earn if you finished now

  return (
    <div class="screen level">
      <header class="hud">
        <button class="icon-btn" aria-label="Menu" onClick={() => { setArmSkip(false); setOverlay('pause'); }}>☰</button>
        <div class="hud-mid">
          <div class="hud-title">Level {p.i + 1}</div>
          <div class="hud-sub">Moves {game.moves} · Par {level.par}</div>
        </div>
        <div class="pips" aria-label={`${pace} stars at this pace`}>
          {[1, 2, 3].map(n => <Star on={n <= pace} size="1.1rem" />)}
        </div>
      </header>
      <div class="board-host"><canvas ref={canvas} /></div>
      <footer class="controls">
        <button class="btn" onClick={undo} disabled={game.moves === 0}>↶ Undo</button>
        <button class="btn" onClick={restart} disabled={game.moves === 0}>↻ Restart</button>
      </footer>

      {cards.length > 0 && overlay === 'none' && (
        <div class="overlay">
          <div class="sheet card">
            <div class="lumen">Captain Lumen</div>
            <h2>{MECHANIC_CARDS[cards[0]!].title}</h2>
            <p>{MECHANIC_CARDS[cards[0]!].body}</p>
            <button class="btn primary" onClick={dismissCard}>Got it</button>
          </div>
        </div>
      )}

      {overlay === 'pause' && (
        <div class="overlay" onClick={() => setOverlay('none')}>
          <div class="sheet" onClick={e => e.stopPropagation()}>
            <h2>Paused</h2>
            <button class="btn primary" onClick={() => setOverlay('none')}>Resume</button>
            <button class="btn" onClick={restart}>Restart level</button>
            <button class={`btn${armSkip ? ' armed' : ''}`} onClick={() => (armSkip ? p.onSkip(level.id) : setArmSkip(true))}>
              {armSkip ? 'Tap again to skip this level' : 'Skip level'}
            </button>
            <button class="btn" onClick={p.onHome}>Level select</button>
          </div>
        </div>
      )}

      {overlay === 'won' && (
        <div class="overlay">
          <div class="sheet">
            <h2>Level clear!</h2>
            <div class="big-stars">{[1, 2, 3].map(n => <Star on={n <= game.stars} size="2.6rem" />)}</div>
            <p class="muted center-text">
              {game.moves} moves · par {level.par}
              {game.stars < 3 && starsFor(level, game.moves) < 3 ? ` · ${best} for three stars` : ''}
            </p>
            <button class="btn primary" onClick={p.onNext}>{p.i + 1 < p.total ? 'Next level' : 'Done'}</button>
            <button class="btn" onClick={restart}>Play again</button>
            <button class="btn" onClick={p.onHome}>Level select</button>
          </div>
        </div>
      )}

      {overlay === 'lost' && (
        <div class="overlay">
          <div class="sheet">
            <h2>{loss.title}</h2>
            <p class="muted center-text">{loss.body}</p>
            <button class="btn primary" onClick={undo}>Undo last move</button>
            <button class="btn" onClick={restart}>Restart</button>
            <button class="btn" onClick={p.onHome}>Level select</button>
          </div>
        </div>
      )}
    </div>
  );
}
