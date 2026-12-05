import { expect, test } from '@playwright/test';
import { buildBoard } from '../src/engine/board';
import { solve } from '../src/engine/solver';
import { DELTA } from '../src/engine/types';
import { loadAllFromDisk } from '../tests/helpers';

test('solving level 1 with real drags shows the result screen and records stars', async ({ page }) => {
  const level = loadAllFromDisk().levels[0]!;
  const path = solve(buildBoard(level)).path;
  expect(path.length).toBeGreaterThan(0);

  await page.goto('/#level=1');
  await expect(page.getByText('Level 1', { exact: true })).toBeVisible();
  const box = (await page.locator('canvas').boundingBox())!;
  const cs = Math.floor(Math.min((box.width - 16) / level.w, (box.height - 16) / level.h, 84));
  const ox = box.x + (box.width - cs * level.w) / 2, oy = box.y + (box.height - cs * level.h) / 2;

  for (const m of path) {
    const [dc, dr] = DELTA[m.dir];
    const sx = ox + (m.col + 0.5) * cs, sy = oy + (m.row + 0.5) * cs;
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    for (let i = 1; i <= 6; i++) await page.mouse.move(sx + (dc * m.mag * cs * i) / 6, sy + (dr * m.mag * cs * i) / 6);
    await page.mouse.up();
    await page.waitForTimeout(220);
  }
  await expect(page.getByRole('heading', { name: 'Level clear!' })).toBeVisible({ timeout: 5000 });
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('galaxy-cats-save-v1')!));
  expect(stored.stars['1-01']).toBeGreaterThanOrEqual(1);
  await page.getByRole('button', { name: 'Next level' }).click();
  await expect(page.getByText('Level 2', { exact: true })).toBeVisible();
});
