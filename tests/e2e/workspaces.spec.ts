import { expect, pick, rename, test } from './fixtures';

test('saves a window and follows its changes', async ({ app }) => {
  const win = await app.openWindow('a', 'b', 'c');
  await app.group(win, 'Work', 'b');
  const page = await app.openPage(win);

  await page.getByRole('button', { name: 'Save workspace' }).click();
  await expect.poll(() => app.saved()).toEqual({ 'Workspace 1': 'a Work[b] c' });
  await rename(page, 'Alpha');
  await app.addTab(win, 'd');
  await expect.poll(() => app.saved()).toEqual({ Alpha: 'a Work[b] c d' });
  await expect(page.locator('.workspace-item.active')).toContainText('4 tabs · open');
});

test('closing the window keeps the workspace, which opens as it was', async ({ app }) => {
  const win = await app.openWindow('a', 'b', 'c');
  await app.update('a', { pinned: true });
  await app.group(win, 'Work', 'b', 'c');
  const page = await app.openPage(win);
  await rename(page, 'Alpha');
  const other = await app.openPage(await app.openWindow('z'));
  const menu = () => other.locator('.workspace-item', { hasText: 'Alpha' }).getByRole('button').click();

  await menu();
  await pick(other, 'Close window');
  await expect(other.locator('.workspace-item')).toHaveText(/3 tabs\s*$/);
  await expect.poll(() => app.saved()).toEqual({ Alpha: '*a Work[b c]' });

  await menu();
  await pick(other, 'Open (new window)');
  await expect.poll(async () => {
    const tab = await app.tab('a');
    return tab && app.strip(tab.windowId);
  }).toBe('*a Work[b c]');
  await expect.poll(() => app.saved()).toEqual({ Alpha: '*a Work[b c]' });
});

test('deleting asks first, and leaves the window open', async ({ app }) => {
  const win = await app.openWindow('a');
  const page = await app.openPage(win);
  await rename(page, 'Alpha');
  const askToDelete = async () => {
    await page.locator('.workspace-item').getByRole('button').click();
    await pick(page, 'Delete');
  };

  await askToDelete();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect.poll(() => app.saved()).toEqual({ Alpha: 'a' });

  await askToDelete();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect.poll(() => app.saved()).toEqual({});
  await expect(page.locator('.workspace-title')).toHaveText('Unsaved Workspace');
  expect(await app.strip(win)).toBe('a');
});

test('the plus button opens a blank one, ready to be named', async ({ app }) => {
  const page = await app.openPage(await app.openWindow('a'));
  const known = new Set(app.context.pages());
  await page.getByRole('button', { name: 'New workspace' }).click();
  const blank = await app.newPage(known);

  await expect(blank.locator('.workspace-title')).toBeFocused();
  await blank.keyboard.type('Trip ideas');
  await blank.keyboard.press('Enter');
  await expect.poll(() => app.saved()).toEqual({ 'Trip ideas': '' });
});

test('finds its windows again after a restart', async ({ app }) => {
  const winA = await app.openWindow('a1', 'a2', 'a3');
  await app.group(winA, 'Work', 'a2');
  const pageA = await app.openPage(winA);
  await rename(pageA, 'Alpha');
  const pageB = await app.openPage(await app.openWindow('b1', 'b2'));
  await rename(pageB, 'Beta');
  const before = { Alpha: 'a1 Work[a2] a3', Beta: 'b1 b2' };
  await expect.poll(() => app.saved()).toEqual(before);
  await pageA.close();
  await pageB.close();

  await app.restart();
  await expect.poll(async () => Boolean(await app.tab('b1'))).toBe(true);
  const page = await app.openPage((await app.tab('a1')).windowId);
  await expect(page.locator('.workspace-title')).toHaveText('Alpha');
  await expect(page.locator('.workspace-item', { hasText: 'Beta' })).toContainText('open');
  await expect(page.locator('[data-sonner-toast]')).toContainText('“Alpha” synced with this window');
  expect(await app.saved()).toEqual(before);

  await app.addTab((await app.tab('a1')).windowId, 'a4');
  await expect.poll(() => app.saved()).toEqual({ ...before, Alpha: 'a1 Work[a2] a3 a4' });
});

test('asks when the match is unclear', async ({ app }) => {
  const win = await app.openWindow('a', 'b', 'c', 'd');
  await rename(await app.openPage(win), 'Alpha');
  await expect.poll(() => app.saved()).toEqual({ Alpha: 'a b c d' });
  await app.run((id) => chrome.windows.remove(id), win);

  const page = await app.openPage(await app.openWindow('a', 'b', 'y', 'z'));
  const prompt = page.locator('.match-prompt');
  await expect(prompt).toContainText('Alpha (drops 2 saved tabs not open here)');
  expect(await app.saved()).toEqual({ Alpha: 'a b c d' });

  await prompt.getByRole('button', { name: 'Alpha' }).click();
  await expect(page.locator('.workspace-title')).toHaveText('Alpha');
  await expect.poll(() => app.saved()).toEqual({ Alpha: 'a b y z' });
});

test('warns when saving fails, and recovers', async ({ app }) => {
  const win = await app.openWindow('a');
  const page = await app.openPage(win);
  await rename(page, 'Alpha');
  await expect.poll(() => app.saved()).toEqual({ Alpha: 'a' });
  const error = page.getByText("Couldn't save your workspaces");

  await app.run(() => {
    const area = chrome.storage.local as any;
    (globalThis as any).originalSet = area.set;
    area.set = () => Promise.reject(new Error('disk full'));
  });
  await app.addTab(win, 'b');
  await expect(error).toBeVisible();
  expect(await app.saved()).toEqual({ Alpha: 'a' });

  await app.run(() => {
    (chrome.storage.local as any).set = (globalThis as any).originalSet;
  });
  await app.addTab(win, 'c');
  await expect.poll(() => app.saved()).toEqual({ Alpha: 'a b c' });
  await expect(error).toHaveCount(0);
});
