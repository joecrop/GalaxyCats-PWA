// Fetches level packs on demand (and index.json once). The service worker caches them for offline play.
import { packFileName, type PackIndex, type PackLevel } from './pack-format';

const base = () => import.meta.env.BASE_URL;
let indexPromise: Promise<PackIndex> | null = null;
const packs = new Map<number, Promise<PackLevel[]>>();

export function loadIndex(): Promise<PackIndex> {
  indexPromise ??= fetch(`${base()}levels/index.json`).then(r => {
    if (!r.ok) throw new Error(`index.json: ${r.status}`);
    return r.json() as Promise<PackIndex>;
  }).catch(e => { indexPromise = null; throw e; });
  return indexPromise;
}

function loadPack(n: number): Promise<PackLevel[]> {
  let p = packs.get(n);
  if (!p) {
    p = fetch(`${base()}levels/${packFileName(n)}`).then(r => {
      if (!r.ok) throw new Error(`${packFileName(n)}: ${r.status}`);
      return r.json() as Promise<PackLevel[]>;
    }).catch(e => { packs.delete(n); throw e; });
    packs.set(n, p);
  }
  return p;
}

/** Level by 0-based position in the linear track. */
export async function loadLevel(i: number): Promise<PackLevel> {
  const index = await loadIndex();
  const pack = await loadPack(Math.floor(i / index.packSize));
  const lv = pack[i % index.packSize];
  if (!lv) throw new Error(`level ${i} missing`);
  return lv;
}

/** Fetch every pack so the whole game works offline (the service worker stores each response). */
export async function downloadAll(onProgress: (done: number, total: number) => void): Promise<void> {
  const index = await loadIndex();
  const total = Math.ceil(index.total / index.packSize);
  let done = 0;
  for (let n = 0; n < total; n++) {
    await loadPack(n);
    onProgress(++done, total);
  }
}
