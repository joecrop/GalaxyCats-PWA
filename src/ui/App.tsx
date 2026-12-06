import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { registerSW } from 'virtual:pwa-register';
import { loadIndex } from '../levels/loader';
import type { PackIndex } from '../levels/pack-format';
import { firstOpenIndex, loadSave, markSeen, recordSkip, recordWin, writeSave, type SaveData } from '../systems/save';
import { unlockAudio } from '../systems/audio';
import { setMusic } from '../systems/music';
import { Home } from './Home';
import { LevelScreen } from './LevelScreen';

type Route = { name: 'home' } | { name: 'level'; i: number };

export function App() {
  const [save, setSaveState] = useState<SaveData>(() => loadSave(localStorage));
  const [index, setIndex] = useState<PackIndex | null>(null);
  const [error, setError] = useState('');
  // `#level=N` (1-based) opens a level directly; the hash is kept in sync so a level can be bookmarked or shared.
  const [route, setRouteState] = useState<Route>(() => {
    const m = /level=(\d+)/.exec(location.hash);
    return m ? { name: 'level', i: Math.max(0, Number(m[1]) - 1) } : { name: 'home' };
  });
  const setRoute = (r: Route) => {
    setRouteState(r);
    history.replaceState(null, '', r.name === 'level' ? `#level=${r.i + 1}` : location.pathname + location.search);
  };
  const [updateReady, setUpdateReady] = useState(false);
  const updateSW = useRef<((reload?: boolean) => Promise<void>) | null>(null);

  // Always updates from the latest save: callbacks held by a long-lived level screen must not overwrite newer state
  // (a stale win used to wipe the intro cards already seen).
  const saveRef = useRef(save);
  const setSave = (next: SaveData) => { saveRef.current = next; setSaveState(next); writeSave(localStorage, next); };
  const update = (fn: (s: SaveData) => SaveData) => setSave(fn(saveRef.current));

  const tryLoad = () => loadIndex().then(setIndex, e => setError(String(e?.message ?? e)));
  useEffect(() => { void tryLoad(); }, []);
  useEffect(() => {
    updateSW.current = registerSW({ onNeedRefresh: () => setUpdateReady(true), onRegisterError: () => { /* offline-first is best effort */ } });
  }, []);
  // Audio can only start after a gesture on iOS; the first touch anywhere unlocks it.
  useEffect(() => {
    const unlock = () => { unlockAudio(); setMusic(musicOn.current); };
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);
  const musicOn = useRef(save.settings.music);
  musicOn.current = save.settings.music;
  useEffect(() => { setMusic(save.settings.music); }, [save.settings.music]);

  const ids = useMemo(() => index?.levels.map(l => l[0]) ?? [], [index]);
  // A hash pointing past the end of the track falls back to home.
  if (index && route.name === 'level' && route.i >= index.total) setRoute({ name: 'home' });

  if (!index) {
    return (
      <div class="screen center">
        <h1 class="logo">Galaxy Cats</h1>
        {error ? (
          <>
            <p class="muted">Could not load the levels ({error}). Check your connection.</p>
            <button class="btn" onClick={() => { setError(''); void tryLoad(); }}>Try again</button>
          </>
        ) : <p class="muted">Loading…</p>}
      </div>
    );
  }

  return (
    <>
      {route.name === 'home' ? (
        <Home
          index={index}
          save={save}
          setSave={setSave}
          open={i => setRoute({ name: 'level', i })}
        />
      ) : (
        <LevelScreen
          key={route.i}
          i={route.i}
          total={index.total}
          levelId={ids[route.i]!}
          seen={save.seen}
          settings={save.settings}
          onSeen={k => update(s => markSeen(s, k))}
          onWin={(id, stars) => update(s => recordWin(s, id, stars))}
          onSkip={id => {
            const next = recordSkip(saveRef.current, id);
            setSave(next);
            const open = firstOpenIndex(ids, next);
            setRoute(route.i + 1 < index.total ? { name: 'level', i: Math.min(route.i + 1, open) } : { name: 'home' });
          }}
          onNext={() => setRoute(route.i + 1 < index.total ? { name: 'level', i: route.i + 1 } : { name: 'home' })}
          onHome={() => setRoute({ name: 'home' })}
        />
      )}
      {updateReady && (
        <div class="toast">
          A new version is ready.
          <button class="btn small" onClick={() => void updateSW.current?.(true)}>Reload</button>
        </div>
      )}
    </>
  );
}
