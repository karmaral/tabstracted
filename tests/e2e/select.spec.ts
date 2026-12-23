import type { Page } from '@playwright/test';
import { expect, row, select, test } from './fixtures';

const count = (page: Page) => page.locator('.selection-count span');
const selected = (page: Page) => page.locator('.tab-item.selected .tab-title');
const names = (...paths: string[]) => paths.map((p) => `Page /${p}`);

async function center(page: Page, path: string, part = '.select-box') {
  const box = (await row(page, path).locator(part).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('dragging over checkboxes gives them the state of the first', async ({ app }) => {
  const win = await app.openWindow('a', 'b', 'c', 'd', 'e');
  await app.group(win, 'Work', 'c', 'd');
  const page = await app.openPage(win);

  let from = await center(page, 'a');
  let to = await center(page, 'd');
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 3 });
  await expect(selected(page)).toHaveText(names('a', 'b', 'c', 'd'));
  await page.mouse.up();
  await expect(count(page)).toHaveText('4 selected');
  expect(await app.strip(win)).toBe('a b Work[c d] e');

  // Starting on a selected one deselects
  from = await center(page, 'b');
  to = await center(page, 'e');
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 3 });
  await page.mouse.up();
  await expect(selected(page)).toHaveText(names('a'));

  // A plain click still works
  await select(page, 'b');
  await expect(selected(page)).toHaveText(names('a', 'b'));
});

test('a box selects what it touches, and Ctrl adds to it', async ({ app }) => {
  const win = await app.openWindow('a', 'b', 'c', 'd', 'e');
  const page = await app.openPage(win);
  const edge = async (path: string) => {
    const box = (await row(page, path).boundingBox())!;
    return { left: box.x - 15, middle: box.y + box.height / 2, inside: box.x + 60 };
  };

  const a = await edge('a');
  const b = await edge('b');
  await page.mouse.move(b.left, a.middle);
  await page.mouse.down();
  await page.mouse.move(b.inside, b.middle, { steps: 5 });
  await expect(page.locator('.selection-box')).toBeVisible();
  await page.mouse.up();
  await expect(page.locator('.selection-box')).toHaveCount(0);
  await expect(selected(page)).toHaveText(names('a', 'b'));

  const d = await edge('d');
  await page.keyboard.down('Control');
  await page.mouse.move(d.left, d.middle);
  await page.mouse.down();
  await page.mouse.move(d.inside, d.middle + 5, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up('Control');
  await expect(selected(page)).toHaveText(names('a', 'b', 'd'));

  // Escape goes back to how it was
  await page.mouse.move(d.left, a.middle);
  await page.mouse.down();
  await page.mouse.move(d.inside, a.middle + 5, { steps: 5 });
  await expect(selected(page)).toHaveText(names('a'));
  await page.keyboard.press('Escape');
  await expect(page.locator('.selection-box')).toHaveCount(0);
  await page.mouse.move(d.inside, d.middle);
  await page.mouse.up();
  await expect(selected(page)).toHaveText(names('a', 'b', 'd'));

  // Clicking on nothing clears it, like before
  await page.mouse.click(d.left, d.middle);
  await expect(selected(page)).toHaveCount(0);
});

test('scrolls the list near its edges', async ({ app }) => {
  const paths = Array.from({ length: 30 }, (_, i) => `t${i}`);
  const page = await app.openPage(await app.openWindow(...paths));
  const from = await center(page, 't0');
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x, 835, { steps: 5 });
  await expect(count(page)).toHaveText('31 selected', { timeout: 15_000 });
  await page.mouse.up();
});
