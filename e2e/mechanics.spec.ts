import { expect, test } from '@playwright/test';
import { buildBoard } from '../src/engine/board';
import { solve } from '../src/engine/solver';
import { DELTA } from '../src/engine/types';
import { loadAllFromDisk } from '../tests/helpers';

const { levels } = loadAllFromDisk();
const SEEN = ['arrowGate', 'prism', 'wormhole', 'channel', 'blackHole'];

for (const id of ['gc-arrow-12', 'gc-prism-12', 'gc-channel-12', 'gc-wormhole-12', 'gc-blackhole-12']) {
  test(`${id} can be finished with real drags`, async ({ page }) => {
    test.setTimeout(90_000);
    const n = levels.findIndex(l => l.id === id) + 1;
    const level = levels[n - 1]!;
    const path = solve(buildBoard(level), { stateCap: 20_000, maxDepth: level.min }).path;
    expect(path.length).toBe(level.min);
    await page.goto('/');
    await page.evaluate(seen => localStorage.setItem('galaxy-cats-save-v1', JSON.stringify({ v: 1, stars: {}, skipped: {}, seen, settings: { sound: false, haptics: false, music: false } })), SEEN);
    await page.goto(`/#level=${n}`);
    await page.reload();
    await expect(page.getByText(`Level ${n}`, { exact: true })).toBeVisible();
    const box = (await page.locator('canvas').boundingBox())!;
    const cs = Math.floor(Math.min((box.width - 16) / level.w, (box.height - 16) / level.h, 84));
    const ox = box.x + (box.width - cs * level.w) / 2, oy = box.y + (box.height - cs * level.h) / 2;
    for (const m of path) {
      const [dc, dr] = DELTA[m.dir];
      const sx = ox + (m.col + 0.5) * cs, sy = oy + (m.row + 0.5) * cs;
      await page.mouse.move(sx, sy);
      await page.mouse.down();
      // a wormhole or channel jump does not move the finger, so travel exactly the slide's length
      const len = m.mag * cs;
      for (let i = 1; i <= 8; i++) await page.mouse.move(sx + (dc * len * i) / 8, sy + (dr * len * i) / 8);
      await page.mouse.up();
      await page.waitForTimeout(260);
    }
    await expect(page.getByRole('heading', { name: 'Level clear!' })).toBeVisible({ timeout: 5000 });
  });
}
