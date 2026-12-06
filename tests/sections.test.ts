import { expect, test } from 'vitest';
import fs from 'fs';
import { detectMechanics, SECTION_STARTS } from '../src/levels/mechanics';

test('SECTION_STARTS matches where each mechanic first appears in the packs', () => {
  const seen = new Set<string>(); const found: { at: number; keys: string[] }[] = []; let i = 0;
  for (let n = 0; fs.existsSync(`public/levels/pack-${String(n).padStart(2, '0')}.json`); n++) {
    for (const l of JSON.parse(fs.readFileSync(`public/levels/pack-${String(n).padStart(2, '0')}.json`, 'utf8'))) {
      const fresh = detectMechanics(l).filter(k => !seen.has(k)); fresh.forEach(k => seen.add(k));
      if (fresh.length) found.push({ at: i, keys: fresh }); i++;
    }
  }
  expect(SECTION_STARTS).toEqual(found);
});
