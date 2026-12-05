import { expect, test } from '@playwright/test';
import { buildBoard } from '../src/engine/board';
import { applySlide, enumerateLegalMoves } from '../src/engine/slide';
import { DELTA } from '../src/engine/types';
import { loadAllFromDisk } from '../tests/helpers';

test('a diagonal drag walks an L-shaped route and counts as one move', async ({ page }) => {
  const level = loadAllFromDisk().levels[0]!;
  const board = buildBoard(level);
  // Find a legal slide followed by a legal perpendicular slide of the same piece.
  let route: { sx: number; sy: number; dx: number; dy: number } | null = null;
  for (const m1 of enumerateLegalMoves(board)) {
    const after = applySlide({ ...m1, mag: 1 }, board, false, false).board;
    const [c1, r1] = DELTA[m1.dir];
    const at = { col: m1.col + c1, row: m1.row + r1 };
    const perp = m1.dir === 'L' || m1.dir === 'R' ? (['U', 'D'] as const) : (['L', 'R'] as const);
    for (const p of perp) {
      if (applySlide({ col: at.col, row: at.row, dir: p, mag: 1 }, after, false, false).steps > 0) {
        const [c2, r2] = DELTA[p];
        route = { sx: m1.col, sy: m1.row, dx: c1 + c2, dy: r1 + r2 };
        break;
      }
    }
    if (route) break;
  }
  expect(route).not.toBeNull();

  await page.goto('/#level=1');
  await expect(page.getByText('Level 1', { exact: true })).toBeVisible();
  const box = (await page.locator('canvas').boundingBox())!;
  const cs = Math.floor(Math.min((box.width - 16) / level.w, (box.height - 16) / level.h, 84));
  const ox = box.x + (box.width - cs * level.w) / 2, oy = box.y + (box.height - cs * level.h) / 2;
  const x0 = ox + (route!.sx + 0.5) * cs, y0 = oy + (route!.sy + 0.5) * cs;
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(x0 + (route!.dx * cs * i) / 8, y0 + (route!.dy * cs * i) / 8);
  await page.mouse.up();
  await expect(page.getByText(/Moves 1 ·/)).toBeVisible();
  await page.getByRole('button', { name: /Undo/ }).click();
  await expect(page.getByText(/Moves 0 ·/)).toBeVisible();
});
