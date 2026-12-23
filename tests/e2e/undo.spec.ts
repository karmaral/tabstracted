import { expect, row, select, setSetting, test } from './fixtures';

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

test.describe('with the history setting', () => {
  test.use({ granted: true });

  test('keeps the back history', async ({ app }) => {
    const win = (await app.tab('b')).windowId;
    const page = await app.openPage(win);
    await setSetting(page, 'when undoing', true);
    const visited = app.context.pages().find((p) => p.url() === app.url('d'))!;
    await visited.goto(app.url('d2'));
    await expect(row(page, 'd2')).toBeVisible();

    await select(page, 'b', 'd2');
    await page.locator('.batch-actions-bar .actions > .action-btn').nth(2).click();
    await expect.poll(() => app.strip(win)).toBe('*a Work[c e] f');
    await page.keyboard.press('Control+z');
    await expect.poll(() => app.strip(win)).toBe('*a b Work[c d2 e] f');

    // Tabstracted stays in front
    await expect.poll(() => app.run(async (windowId) => (
      (await chrome.tabs.query({ windowId, active: true }))[0].url
    ), win)).toContain('tabstracted.html');
    await app.run(async (url) => {
      const [tab] = await chrome.tabs.query({ url });
      await chrome.tabs.goBack(tab.id!);
    }, app.url('d2'));
    await expect.poll(() => app.strip(win)).toBe('*a b Work[c d e] f');
  });
});
