import { expect, group, openMenu, pick, row, select, test } from './fixtures';

test('closes with the button, and with a middle click', async ({ app }) => {
  const win = await app.openWindow('a', 'b', 'c');
  const page = await app.openPage(win);

  await row(page, 'a').hover();
  await row(page, 'a').getByRole('button', { name: 'Close' }).click();
  await expect.poll(() => app.strip(win)).toBe('b c');

  await row(page, 'b').click({ button: 'middle', position: { x: 500, y: 15 } });
  await expect.poll(() => app.strip(win)).toBe('c');
});

test('tab menu: mute, copy link, suspend', async ({ app }) => {
  const page = await app.openPage(await app.openWindow('a', 'b'));
  await app.context.grantPermissions(['clipboard-read', 'clipboard-write']);

  await openMenu(page, 'a');
  await pick(page, 'Mute');
  await expect.poll(async () => (await app.tab('a')).mutedInfo?.muted).toBe(true);
  await openMenu(page, 'a');
  await pick(page, 'Unmute');
  await expect.poll(async () => (await app.tab('a')).mutedInfo?.muted).toBe(false);

  await openMenu(page, 'a');
  await pick(page, 'Copy Link');
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(app.url('a'));

  await openMenu(page, 'a');
  await pick(page, 'Suspend');
  await expect.poll(async () => (await app.tab('a')).discarded).toBe(true);
});

test('tab menu: add to a group, new or existing', async ({ app }) => {
  const win = await app.openWindow('a', 'b', 'c');
  await app.group(win, 'Work', 'b');
  const page = await app.openPage(win);

  await openMenu(page, 'c');
  await pick(page, 'Add to group', 'Work');
  await expect.poll(() => app.strip(win)).toBe('a Work[b c]');

  await openMenu(page, 'a');
  await pick(page, 'Add to group', 'New Group');
  await expect.poll(() => app.strip(win)).toBe('[a] Work[b c]');
});

test('batch bar: close, suspend, mute', async ({ app }) => {
  const win = await app.openWindow('a', 'b', 'c', 'd');
  const page = await app.openPage(win);
  const action = (n: number) => page.locator('.batch-actions-bar .actions > .action-btn').nth(n);

  await select(page, 'a', 'b');
  await action(0).click();
  await expect.poll(async () => (await app.tab('b')).mutedInfo?.muted).toBe(true);
  await expect(page.locator('.batch-actions-bar')).not.toBeVisible();

  await select(page, 'c');
  await action(1).click();
  await expect.poll(async () => (await app.tab('c')).discarded).toBe(true);

  await select(page, 'a', 'b');
  await action(2).click();
  await expect.poll(() => app.strip(win)).toBe('c d');
});

test('batch menu: move to a new and to an existing window', async ({ app }) => {
  const win = await app.openWindow('a', 'b', 'c', 'd', 'e');
  const page = await app.openPage(win);
  const openBatchMenu = () => page.locator('.batch-actions-bar button').last().click();

  await select(page, 'a', 'b');
  await openBatchMenu();
  await pick(page, 'Move to window', 'New Window');
  await expect.poll(() => app.strip(win)).toBe('c d e');
  const other = (await app.tab('a')).windowId;
  await expect.poll(() => app.strip(other)).toBe('a b');

  await select(page, 'c', 'd');
  await openBatchMenu();
  await pick(page, 'Move to window', 'Page /a');
  await expect.poll(() => app.strip(other)).toBe('a b c d');
});

test('Ctrl+G groups the selection', async ({ app }) => {
  const win = await app.openWindow('a', 'b', 'c');
  const page = await app.openPage(win);
  await select(page, 'b', 'c');
  await page.keyboard.press('Control+g');
  await expect.poll(() => app.strip(win)).toBe('a [b c]');
});

test('groups: rename, cancel, mute all, ungroup', async ({ app }) => {
  const win = await app.openWindow('a', 'b');
  await app.group(win, 'Work', 'a', 'b');
  const page = await app.openPage(win);
  const menu = async (label: string) => {
    await page.locator('.item[data-type="group"] .header .menu-btn').click();
    await pick(page, label);
  };

  await menu('Rename');
  await page.keyboard.type('My tabs');
  await page.keyboard.press('Enter');
  await expect.poll(() => app.strip(win)).toBe('My tabs[a b]');

  await group(page, 'My tabs').locator('.tab-group-title').click();
  await page.keyboard.type('nope');
  await page.keyboard.press('Escape');
  await expect(page.locator('.tab-group-title')).toHaveText('My tabs');

  await menu('Mute All');
  await expect.poll(async () => (await app.tab('b')).mutedInfo?.muted).toBe(true);
  await menu('Ungroup');
  await expect.poll(() => app.strip(win)).toBe('a b');
});

test('shows the URL over a link', async ({ app }) => {
  const page = await app.openPage(await app.openWindow('a'));
  await row(page, 'a').locator('.tab-title').hover();
  await expect(page.locator('.tab-preview')).toHaveText(app.url('a'));
  await row(page, 'a').hover({ position: { x: 500, y: 15 } });
  await expect(page.locator('.tab-preview')).toHaveCount(0);
});
