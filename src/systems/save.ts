// Player progress. localStorage, versioned JSON, one rotating backup, and file export/import so progress can move
// between devices (there is no account or cloud). Pure functions over a `Storage`-like object so they are testable.

export interface Settings { sound: boolean; haptics: boolean; music: boolean }
export interface SaveData {
  v: 1;
  /** Best stars per level id (1-3). */
  stars: Record<string, number>;
  /** Levels the player chose to skip (they unlock the next level but have no stars). */
  skipped: Record<string, 1>;
  /** Mechanic intro cards already shown. */
  seen: string[];
  settings: Settings;
}

export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

export const SAVE_KEY = 'galaxy-cats-save-v1';
const BACKUP_KEY = `${SAVE_KEY}.prev`;

export const freshSave = (): SaveData => ({ v: 1, stars: {}, skipped: {}, seen: [], settings: { sound: true, haptics: true, music: true } });

/** Accepts anything, returns a valid SaveData or null. Used for both storage reads and imported files. */
export function parseSave(raw: unknown): SaveData | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const o = raw as Record<string, unknown>;
  if (o.v !== 1) return null;
  const save = freshSave();
  if (o.stars && typeof o.stars === 'object') {
    for (const [k, v] of Object.entries(o.stars)) if (typeof v === 'number' && v >= 1 && v <= 3) save.stars[k] = Math.floor(v);
  }
  if (o.skipped && typeof o.skipped === 'object') for (const k of Object.keys(o.skipped)) save.skipped[k] = 1;
  if (Array.isArray(o.seen)) save.seen = o.seen.filter((x): x is string => typeof x === 'string');
  const s = o.settings as Record<string, unknown> | undefined;
  if (s) {
    if (typeof s.sound === 'boolean') save.settings.sound = s.sound;
    if (typeof s.haptics === 'boolean') save.settings.haptics = s.haptics;
    if (typeof s.music === 'boolean') save.settings.music = s.music;
  }
  return save;
}

export function loadSave(kv: KV): SaveData {
  for (const key of [SAVE_KEY, BACKUP_KEY]) {
    try {
      const raw = kv.getItem(key);
      if (raw) {
        const parsed = parseSave(JSON.parse(raw));
        if (parsed) return parsed;
      }
    } catch { /* corrupt entry: fall through to the backup */ }
  }
  return freshSave();
}

export function writeSave(kv: KV, save: SaveData) {
  try {
    const current = kv.getItem(SAVE_KEY);
    if (current) kv.setItem(BACKUP_KEY, current);
    kv.setItem(SAVE_KEY, JSON.stringify(save));
  } catch { /* storage full or blocked (private mode): play on without persisting */ }
}

export const exportSave = (save: SaveData) => JSON.stringify(save, null, 2);

export function importSave(text: string): SaveData | null {
  try { return parseSave(JSON.parse(text)); } catch { return null; }
}

/** Record a finish. Keeps the best star count; finishing clears a skip. Returns a new object. */
export function recordWin(save: SaveData, levelId: string, stars: number): SaveData {
  const skipped = { ...save.skipped };
  delete skipped[levelId];
  return { ...save, skipped, stars: { ...save.stars, [levelId]: Math.max(save.stars[levelId] ?? 0, stars) } };
}

export const recordSkip = (save: SaveData, levelId: string): SaveData =>
  save.stars[levelId] ? save : { ...save, skipped: { ...save.skipped, [levelId]: 1 } };

export const markSeen = (save: SaveData, key: string): SaveData =>
  save.seen.includes(key) ? save : { ...save, seen: [...save.seen, key] };

/** Linear flow: the first level that is neither finished nor skipped is where the player is. Everything up to it is playable. */
export function firstOpenIndex(ids: readonly string[], save: SaveData): number {
  for (let i = 0; i < ids.length; i++) if (!save.stars[ids[i]!] && !save.skipped[ids[i]!]) return i;
  return ids.length - 1;
}

export const totalStars = (save: SaveData) => Object.values(save.stars).reduce((a, b) => a + b, 0);
