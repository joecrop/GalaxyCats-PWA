import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { packFileName, type PackIndex, type PackLevel } from '../src/levels/pack-format';

const dir = join(process.cwd(), 'public', 'levels');

export function loadAllFromDisk(): { levels: PackLevel[]; index: PackIndex } {
  const index: PackIndex = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8'));
  const levels: PackLevel[] = [];
  for (let n = 0; n * index.packSize < index.total; n++) {
    levels.push(...(JSON.parse(readFileSync(join(dir, packFileName(n)), 'utf8')) as PackLevel[]));
  }
  return { levels, index };
}
