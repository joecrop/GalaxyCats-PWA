import { Star } from './Star';
import { useRef, useState } from 'preact/hooks';
import { downloadAll } from '../levels/loader';
import type { PackIndex } from '../levels/pack-format';
import { exportSave, firstOpenIndex, freshSave, importSave, totalStars, type SaveData } from '../systems/save';
import { sfx } from '../systems/audio';
import { haptic } from '../systems/haptics';
import { MECHANIC_CARDS, SECTION_STARTS, type MechanicKey } from '../levels/mechanics';

const PAGE = 60;

interface Props { index: PackIndex; save: SaveData; setSave(s: SaveData): void; open(i: number): void }

export function Home({ index, save, setSave, open }: Props) {
  const ids = index.levels.map(l => l[0]);
  const current = firstOpenIndex(ids, save);
  const [page, setPage] = useState(Math.floor(current / PAGE));
  const [settings, setSettings] = useState(false);
  const [card, setCard] = useState<MechanicKey[] | null>(null);
  const pages = Math.ceil(index.total / PAGE);
  const start = page * PAGE;
  const done = Object.keys(save.stars).length;

  return (
    <div class="screen home">
      <header class="home-head">
        <h1 class="logo">Galaxy Cats</h1>
        <button class="icon-btn" aria-label="Settings" onClick={() => setSettings(true)}>⚙</button>
      </header>
      <p class="muted center-text">{done} of {index.total} cleared · <Star size="1em" /> {totalStars(save)}</p>
      <button class="btn big" onClick={() => { sfx(save.settings.sound, 'tap'); open(current); }}>
        {done === 0 ? 'Start' : 'Continue'} · Level {current + 1}
      </button>

      <div class="pager">
        <button class="icon-btn" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label="Previous page">◀</button>
        <span>{start + 1}–{Math.min(index.total, start + PAGE)}</span>
        <button class="icon-btn" disabled={page >= pages - 1} onClick={() => setPage(page + 1)} aria-label="Next page">▶</button>
      </div>
      <div class="grid">
        {Array.from({ length: Math.min(PAGE, index.total - start) }, (_, k) => {
          const i = start + k;
          const id = ids[i]!;
          const stars = save.stars[id] ?? 0;
          const skipped = !!save.skipped[id];
          const locked = i > current;
          const sec = SECTION_STARTS.find(x => x.at === i);
          return (<>
            {(sec || k === 0) && (
              <div key={`sec${i}`} class="section">
                <span class="section-name">{sec ? sec.keys.map(m => MECHANIC_CARDS[m].title).join(' + ') : 'Basics'}</span>
                {sec && !locked && <button class="icon-btn" aria-label="Show tip" onClick={() => setCard(sec.keys)}>?</button>}
              </div>
            )}
            <button
              key={id}
              class={`lvl${locked ? ' locked' : ''}${i === current ? ' current' : ''}${stars ? ' done' : ''}${skipped ? ' skipped' : ''}`}
              disabled={locked}
              onClick={() => open(i)}
            >
              <span class="n">{i + 1}</span>
              <span class="s">{stars ? Array.from({ length: stars }, () => <Star size="0.8rem" />) : skipped ? 'skipped' : locked ? '🔒' : ''}</span>
            </button>
          </>);
        })}
      </div>
      {card && (
        <div class="overlay" onClick={() => setCard(null)}>
          <div class="sheet card" onClick={e => e.stopPropagation()}>
            {card.map(m => (
              <div key={m}>
                <div class="lumen">Captain Lumen</div>
                <h2>{MECHANIC_CARDS[m].title}</h2>
                <p>{MECHANIC_CARDS[m].body}</p>
              </div>
            ))}
            <button class="btn primary" onClick={() => setCard(null)}>Got it</button>
          </div>
        </div>
      )}
      {settings && <Settings save={save} setSave={setSave} close={() => setSettings(false)} />}
    </div>
  );
}

function Settings({ save, setSave, close }: { save: SaveData; setSave(s: SaveData): void; close(): void }) {
  const file = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState('');
  const [reset, setReset] = useState(false);
  const [dl, setDl] = useState<[number, number] | null>(null);

  const toggle = (k: 'sound' | 'haptics' | 'music') => setSave({ ...save, settings: { ...save.settings, [k]: !save.settings[k] } });

  const doExport = () => {
    const url = URL.createObjectURL(new Blob([exportSave(save)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'galaxy-cats-progress.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMsg('Progress saved to a file.');
  };
  const doImport = async (f: File | undefined) => {
    if (!f) return;
    const parsed = importSave(await f.text());
    if (!parsed) { setMsg('That file is not a Galaxy Cats save.'); return; }
    setSave(parsed);
    setMsg('Progress loaded.');
  };
  const doDownload = async () => {
    setMsg('');
    try {
      await downloadAll((d, t) => setDl([d, t]));
      setMsg('All levels are saved for offline play.');
    } catch { setMsg('Download failed. Are you online?'); }
    setDl(null);
  };

  return (
    <div class="overlay" onClick={close}>
      <div class="sheet" onClick={e => e.stopPropagation()}>
        <h2>Settings</h2>
        <label class="row"><span>Music</span><input type="checkbox" checked={save.settings.music} onChange={() => toggle('music')} /></label>
        <label class="row"><span>Sound effects</span><input type="checkbox" checked={save.settings.sound} onChange={() => toggle('sound')} /></label>
        <label class="row"><span>Vibration</span><input type="checkbox" checked={save.settings.haptics} onChange={() => toggle('haptics')} /></label>
        <button class="btn" onClick={() => { haptic(true, 'collect'); setMsg('Sent a test tap. If you felt nothing, this phone or browser blocks web haptics.'); }}>Test vibration</button>
        <button class="btn" onClick={() => void doDownload()} disabled={!!dl}>
          {dl ? `Saving… ${dl[0]}/${dl[1]}` : 'Save all levels for offline'}
        </button>
        <div class="row">
          <button class="btn" onClick={doExport}>Export progress</button>
          <button class="btn" onClick={() => file.current?.click()}>Import progress</button>
          <input ref={file} type="file" accept="application/json" hidden onChange={e => void doImport((e.target as HTMLInputElement).files?.[0])} />
        </div>
        <button class={`btn danger${reset ? ' armed' : ''}`} onClick={() => { if (reset) { setSave(freshSave()); setReset(false); setMsg('Progress reset.'); } else setReset(true); }}>
          {reset ? 'Tap again to erase all progress' : 'Reset progress'}
        </button>
        {msg && <p class="muted center-text">{msg}</p>}
        <button class="btn primary" onClick={close}>Done</button>
      </div>
    </div>
  );
}
