import { expect, pick, rename, setSetting, test, type App } from './fixtures';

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

test.describe('opening a large workspace', () => {
  // Long enough to interrupt it
  const PATHS = Array.from({ length: 15 }, (_, i) => `slow${i}`);
  const ALL = PATHS.join(' ');

  /** Saves and closes it, and returns a page to open it from. */
  async function setUp(app: App) {
    const win = await app.openWindow(...PATHS);
    await rename(await app.openPage(win), 'Alpha');
    await expect.poll(() => app.saved()).toEqual({ Alpha: ALL });
    const page = await app.openPage(await app.openWindow('z'));
    await app.run((id) => chrome.windows.remove(id), win);
    await expect(page.locator('.workspace-item')).toHaveText(/15 tabs\s*$/);
    const open = async () => {
      await page.locator('.workspace-item').getByRole('button').click();
      await pick(page, 'Open (new window)');
    };
    const isOpen = (path: string) => expect.poll(async () => Boolean(
      await app.run(async (url) => (await chrome.tabs.query({})).find((t) => (
        t.url === url || t.pendingUrl === url
      )), app.url(path)),
    ), { intervals: [50] }).toBe(true);
    return { page, open, isOpen };
  }
  const opened = async (app: App) => {
    const tab = await app.tab(PATHS[0]);
    return tab && app.strip(tab.windowId);
  };

  test('can be interrupted by closing a tab, or the window', async ({ app }) => {
    const { open, isOpen } = await setUp(app);
    const close = (path: string, what: 'tab' | 'window') => app.run(async ({ url, what }) => {
      const tab = (await chrome.tabs.query({})).find((t) => t.url === url || t.pendingUrl === url)!;
      if (what === 'tab') await chrome.tabs.remove(tab.id!);
      else await chrome.windows.remove(tab.windowId);
    }, { url: app.url(path), what });

    await open();
    await isOpen(PATHS[3]);
    await close(PATHS[0], 'window');
    await app.wait(2500);
    expect(await app.saved()).toEqual({ Alpha: ALL });

    await open();
    await isOpen(PATHS[3]);
    await close(PATHS[1], 'tab');
    const rest = PATHS.filter((p) => p !== PATHS[1]).join(' ');
    await expect.poll(() => opened(app), { timeout: 15_000 }).toBe(rest);
    await expect.poll(() => app.saved()).toEqual({ Alpha: rest });
  });

  test('keeps the saved tabs if it stops halfway', async ({ app }) => {
    const { page, open, isOpen } = await setUp(app);
    await open();
    await isOpen(PATHS[3]);
    const cdp = await app.context.newCDPSession(page);
    await cdp.send('ServiceWorker.enable');
    await cdp.send('ServiceWorker.stopAllWorkers');

    // Any change wakes the background up, and would sync the window
    const amount = () => page.evaluate(async () => (await chrome.tabs.query({})).length);
    expect(await amount()).toBeLessThan(PATHS.length);
    await page.evaluate(async (url) => {
      const tab = (await chrome.tabs.query({})).find((t) => t.url === url || t.pendingUrl === url)!;
      await chrome.tabs.create({ windowId: tab.windowId, url: `${url}?extra` });
    }, app.url(PATHS[0]));
    await page.waitForTimeout(4000);
    expect(await page.evaluate(async () => {
      const { workspaces } = await chrome.storage.local.get('workspaces') as any;
      return Object.values<any>(workspaces.workspaces)[0].items.length;
    })).toBe(PATHS.length);
  });
});

test('opens tabs suspended, and loads them when visited', async ({ app }) => {
  const paths = ['a', 'b', 'slow1', 'c', 'slow2'];
  const win = await app.openWindow(...paths);
  await app.update('b', { pinned: true });
  await app.group(win, 'Work', 'slow1', 'c');
  await rename(await app.openPage(win), 'Alpha');
  const layout = '*b a Work[slow1 c] slow2';
  await expect.poll(() => app.saved()).toEqual({ Alpha: layout });
  const page = await app.openPage(await app.openWindow('z'));
  await app.run((id) => chrome.windows.remove(id), win);

  await setSetting(page, 'only load tabs once you visit', true);
  await page.locator('.workspace-item').getByRole('button').click();
  await pick(page, 'Open (new window)');
  // The first one is on screen, so it does load
  const suspended = () => app.run(async (urls) => (await chrome.tabs.query({}))
    .filter((t) => urls.includes(t.url!)).map((t) => t.discarded), paths.map((p) => app.url(p)));
  await expect.poll(suspended).toEqual([false, true, true, true, true]);
  const { windowId } = await app.tab('b');
  expect(await app.strip(windowId)).toBe(layout);
  await expect.poll(() => app.saved()).toEqual({ Alpha: layout });

  // They must not be left blank
  await app.update('slow1', { active: true });
  await expect.poll(async () => {
    const { discarded, status, title } = await app.tab('slow1');
    return { discarded, status, title };
  }).toEqual({ discarded: false, status: 'complete', title: 'Page /slow1' });
  expect((await app.tab('slow2')).discarded).toBe(true);
});
