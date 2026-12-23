import { drag, expect, setSetting, test } from './fixtures';

test('reorders, and moves tabs in and out of groups', async ({ app }) => {
  const win = await app.openWindow('a', 'b', 'c', 'd', 'e');
  await app.group(win, 'Work', 'b', 'c');
  const page = await app.openPage(win);

  await drag(page, 'e', 'd', 0.3);
  await expect.poll(() => app.strip(win)).toBe('a Work[b c] e d');
  await page.waitForTimeout(500);

  // Into the group, and then out of it. It must land where the list showed it
  const into = await drag(page, 'd', 'c', 0.5);
  expect(into).toMatch(/^a Work\[(?=.*b)(?=.*c)(?=.*d).{5}\] e$/);
  await expect.poll(() => app.strip(win)).toBe(into);
  await page.waitForTimeout(500);

  const out = await drag(page, 'b', 'e', 0.6);
  expect(out).toMatch(/^a Work\[(d c|c d)\] (b e|e b)$/);
  await expect.poll(() => app.strip(win)).toBe(out);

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
