import { expect, test } from '@playwright/test';

test('loads, plays a move, persists progress, and works offline', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Galaxy Cats' })).toBeVisible();
  await page.getByRole('button', { name: /Start/ }).click();
  await expect(page.getByText('Level 1', { exact: true })).toBeVisible();
  await expect(page.getByText(/Moves 0/)).toBeVisible();

  // Level 1: slide the bottom pink galaxy left onto the pink cat. Cell size is derived from the canvas.
  const box = (await page.locator('canvas').boundingBox())!;
  const cs = Math.floor(Math.min((box.width - 16) / 4, (box.height - 16) / 5, 84));
  const ox = box.x + (box.width - cs * 4) / 2, oy = box.y + (box.height - cs * 5) / 2;
  const cell = (c: number, r: number) => [ox + (c + 0.5) * cs, oy + (r + 0.5) * cs] as const;
  const [sx, sy] = cell(1, 4);
  const [ex, ey] = cell(0, 4);
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move((sx + ex) / 2, sy, { steps: 4 });
  await page.mouse.move(ex, ey, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByText(/Moves 1/)).toBeVisible();
  await page.getByRole('button', { name: /Undo/ }).click();
  await expect(page.getByText(/Moves 0/)).toBeVisible();

  // Skip persists and unlocks level 2; the save survives a reload.
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Skip level' }).click();
  await page.getByRole('button', { name: 'Tap again to skip this level' }).click();
  await expect(page.getByText('Level 2', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Level select' }).click();
  await expect(page.getByRole('button', { name: /· Level 2$/ })).toBeVisible();

  // Offline: wait for the service worker, open a level so its pack is cached, then cold-load offline.
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload(); // now controlled by the service worker
  await page.getByRole('button', { name: /· Level 2$/ }).click();
  await expect(page.getByText('Level 2', { exact: true })).toBeVisible();
  await expect(page.locator('canvas')).toBeVisible();
  await context.setOffline(true);
  await page.goto('/#level=2');
  await page.reload();
  await expect(page.getByText('Level 2', { exact: true })).toBeVisible();
  await expect(page.locator('canvas')).toBeVisible();

  expect(errors).toEqual([]);
});
