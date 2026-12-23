import { expect, row, select, test } from './fixtures';

const START = '*a b Work[c d e] f';

test.beforeEach(async ({ app }) => {
  const win = await app.openWindow('a', 'b', 'c', 'd', 'e', 'f');
  await app.update('a', { pinned: true });
  await app.group(win, 'Work', 'c', 'd', 'e');
});

test('puts tabs back where they were', async ({ app }) => {
  const win = (await app.tab('b')).windowId;
  const page = await app.openPage(win);
  const close = async (path: string) => {
    await row(page, path).hover();
    await row(page, path).getByRole('button', { name: 'Close' }).click();
  };

  await close('d');
  await expect.poll(() => app.strip(win)).toBe('*a b Work[c e] f');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => app.strip(win)).toBe(START);

  await close('b');
  await expect.poll(() => app.strip(win)).toBe('*a Work[c d e] f');
  await close('f');
  await expect.poll(() => app.strip(win)).toBe('*a Work[c d e]');
  await page.keyboard.press('Control+z');
  await expect.poll(() => app.strip(win)).toBe('*a Work[c d e] f');
  await page.keyboard.press('Control+z');
  await expect.poll(() => app.strip(win)).toBe(START);
});

test('recreates a group that was closed', async ({ app }) => {
  const win = (await app.tab('b')).windowId;
  const page = await app.openPage(win);
  await select(page, 'c', 'd', 'e');
  await page.locator('.batch-actions-bar .actions > .action-btn').nth(2).click();
  await expect.poll(() => app.strip(win)).toBe('*a b f');
  await page.keyboard.press('Control+z');
  await expect.poll(() => app.strip(win)).toBe(START);
});
