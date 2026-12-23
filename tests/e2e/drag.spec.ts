import { drag, expect, setSetting, test } from './fixtures';

test('reorders, and moves tabs in and out of groups', async ({ app }) => {
  const win = await app.openWindow('a', 'b', 'c', 'd', 'e');
  await app.group(win, 'Work', 'b', 'c');
  const page = await app.openPage(win);

  await drag(page, 'e', 'd', 0.3);
  await expect.poll(() => app.strip(win)).toBe('a Work[b c] e d');
  await page.waitForTimeout(500);

  await drag(page, 'd', 'c', 0.5);
  await expect.poll(() => app.strip(win)).toMatch(/^a Work\[(b d c|b c d)\] e$/);
  await page.waitForTimeout(500);

  await drag(page, 'b', 'e', 0.6);
  await expect.poll(() => app.strip(win)).toMatch(/^a Work\[(d c|c d)\] (b e|e b)$/);

  // What's on screen must match the browser, with no leftovers from the drag
  const shown = page.locator('.item[data-type="tab"] .tab-title');
  await expect(shown).toHaveCount(6);
});

test('counts hidden pinned tabs', async ({ app }) => {
  const win = await app.openWindow('a', 'b', 'c', 'd');
  await app.update('a', { pinned: true });
  const page = await app.openPage(win);
  await setSetting(page, 'Hide pinned tabs', true);

  await drag(page, 'd', 'b', 0.3);
  await expect.poll(() => app.strip(win)).toBe('*a d b c');
});
