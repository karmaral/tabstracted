import type { Locator, Page } from '@playwright/test';
import { drag, expect, group, rename, row, select, test, type App } from './fixtures';

const workspaceItem = (page: Page, title: string) => page.locator('.workspace-item', { hasText: title });

/** Drags to something in the sidebar. */
async function dragOver(page: Page, from: Locator, to: Locator) {
  const start = (await from.boundingBox())!;
  await page.mouse.move(start.x + start.width / 2, start.y + 15);
  await page.mouse.down();
  await page.mouse.move(start.x + start.width / 2 - 30, start.y + 20, { steps: 5 });
  const end = (await to.boundingBox())!;
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 20 });
  await expect(to).toHaveClass(/drop-target/);
}

/** A saved workspace that isn't open. */
async function closedWorkspace(app: App, title: string, ...paths: string[]) {
  const win = await app.openWindow(...paths);
  await rename(await app.openPage(win), title);
  await expect.poll(() => app.saved()).toMatchObject({ [title]: paths.join(' ') });
  await app.run((id) => chrome.windows.remove(id), win);
}

test('moves the whole selection together', async ({ app }) => {
  const win = await app.openWindow('a', 'b', 'c', 'd', 'e');
  const page = await app.openPage(win);

  await select(page, 'a', 'c', 'e');
  await drag(page, 'e', 'b', 0.3);
  await expect.poll(() => app.strip(win)).toMatch(/^(a c e b d|b a c e d)$/);
  await expect(page.locator('.item[data-type="tab"] .tab-title')).toHaveCount(6);
  await expect(page.locator('.companion')).toHaveCount(0);
});

test('moves the selection into a group', async ({ app }) => {
  const win = await app.openWindow('a', 'b', 'c', 'd', 'e');
  await app.group(win, 'Work', 'b', 'c');
  const page = await app.openPage(win);

  await select(page, 'a', 'd', 'e');
  await drag(page, 'd', 'c', 0.5);
  // They end up next to each other
  await expect.poll(() => app.strip(win)).toMatch(/^Work\[(?=.*a d e).{9}\]$/);
});

test('an unselected tab is dragged alone', async ({ app }) => {
  const win = await app.openWindow('a', 'b', 'c', 'd');
  const page = await app.openPage(win);
  await select(page, 'a', 'b');
  const shown = await drag(page, 'd', 'c', 0.3);
  await expect.poll(() => app.strip(win)).toBe('a b d c');
  expect(shown).toBe('a b d c');
});

test('drops on a closed workspace', async ({ app }) => {
  await closedWorkspace(app, 'Alpha', 'x', 'y');
  const win = await app.openWindow('a', 'b', 'c');
  const page = await app.openPage(win);

  await select(page, 'a', 'c');
  await dragOver(page, row(page, 'a'), workspaceItem(page, 'Alpha'));
  await expect(page.locator('.drag-card')).toHaveText('2 tabs');
  await page.mouse.up();
  await expect.poll(() => app.saved()).toEqual({ Alpha: 'x y a c' });
  await expect.poll(() => app.strip(win)).toBe('b');
  await expect(page.getByText('Moved 2 tabs to “Alpha”')).toBeVisible();
  await expect(page.locator('.item[data-type="tab"] .tab-title')).toHaveText([/b$/, /Tabstracted/]);
});

test('drops a whole group on an open workspace', async ({ app }) => {
  const other = await app.openWindow('x');
  await rename(await app.openPage(other), 'Alpha');
  const win = await app.openWindow('a', 'b', 'c');
  await app.group(win, 'Work', 'a', 'b');
  const page = await app.openPage(win);

  await dragOver(page, group(page, 'Work'), workspaceItem(page, 'Alpha'));
  await page.mouse.up();
  await expect.poll(() => app.strip(other)).toBe('x Work[a b]');
  await expect.poll(() => app.saved()).toEqual({ Alpha: 'x Work[a b]' });
  expect(await app.strip(win)).toBe('c');
});

test('drops on the empty slot to make a new workspace', async ({ app }) => {
  const win = await app.openWindow('a', 'b', 'c');
  const page = await app.openPage(win);
  const known = new Set(app.context.pages());
  const slot = page.locator('.new-workspace-slot');
  await expect(slot).not.toBeVisible();

  await select(page, 'b', 'c');
  await dragOver(page, row(page, 'b'), slot);
  await page.mouse.up();
  const created = await app.newPage(known);
  await expect(created.locator('.workspace-title')).toBeFocused();
  await created.keyboard.type('Trip');
  await created.keyboard.press('Enter');
  await expect.poll(() => app.saved()).toEqual({ Trip: 'b c' });
  expect(await app.strip(win)).toBe('a');
});

test('Escape cancels a drag', async ({ app }) => {
  await closedWorkspace(app, 'Alpha', 'x');
  const win = await app.openWindow('a', 'b', 'c', 'd');
  const page = await app.openPage(win);

  const from = (await row(page, 'd').boundingBox())!;
  const to = (await row(page, 'a').boundingBox())!;
  await page.mouse.move(from.x + 400, from.y + 15);
  await page.mouse.down();
  await page.mouse.move(to.x + 400, to.y + 10, { steps: 20 });
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await page.waitForTimeout(800);
  expect(await app.strip(win)).toBe('a b c d');
  await expect(page.locator('.item[data-type="tab"] .tab-title'))
    .toHaveText([/a$/, /b$/, /c$/, /d$/, /Tabstracted/]);

  await dragOver(page, row(page, 'b'), workspaceItem(page, 'Alpha'));
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await page.waitForTimeout(800);
  expect(await app.saved()).toEqual({ Alpha: 'x' });
  expect(await app.strip(win)).toBe('a b c d');
});

test('keeps the tabs open if they could not be saved', async ({ app }) => {
  await closedWorkspace(app, 'Alpha', 'x');
  const win = await app.openWindow('a', 'b');
  const page = await app.openPage(win);
  await app.run(() => {
    (chrome.storage.local as any).set = () => Promise.reject(new Error('disk full'));
  });

  await dragOver(page, row(page, 'a'), workspaceItem(page, 'Alpha'));
  await page.mouse.up();
  await expect(page.getByText("Couldn't save your workspaces")).toBeVisible();
  expect(await app.strip(win)).toBe('a b');
  await expect(page.locator('.item[data-type="tab"] .tab-title'))
    .toHaveText([/a$/, /b$/, /Tabstracted/]);
});

test.describe('undoing a move', () => {
  const START = '*a b Work[c d] e';
  const setUp = async (app: App) => {
    const win = await app.openWindow('a', 'b', 'c', 'd', 'e');
    await app.update('a', { pinned: true });
    await app.group(win, 'Work', 'c', 'd');
    return { win, page: await app.openPage(win) };
  };

  test('from a closed workspace', async ({ app }) => {
    await closedWorkspace(app, 'Alpha', 'x');
    const { win, page } = await setUp(app);
    await select(page, 'b', 'd');
    await dragOver(page, row(page, 'b'), workspaceItem(page, 'Alpha'));
    await page.mouse.up();
    await expect.poll(() => app.saved()).toEqual({ Alpha: 'x b d' });
    await expect.poll(() => app.strip(win)).toBe('*a Work[c] e');

    await page.getByRole('button', { name: 'Undo' }).click();
    await expect.poll(() => app.strip(win)).toBe(START);
    await expect.poll(() => app.saved()).toEqual({ Alpha: 'x' });
  });

  test('from an open one, with a whole group', async ({ app }) => {
    const other = await app.openWindow('x');
    await rename(await app.openPage(other), 'Alpha');
    const { win, page } = await setUp(app);
    const id = (await app.tab('c')).id;
    await dragOver(page, group(page, 'Work'), workspaceItem(page, 'Alpha'));
    await page.mouse.up();
    await expect.poll(() => app.strip(other)).toBe('x Work[c d]');

    await page.keyboard.press('Control+z');
    await expect.poll(() => app.strip(win)).toBe(START);
    await expect.poll(() => app.saved()).toEqual({ Alpha: 'x' });
    // Moved back, not opened again
    expect((await app.tab('c')).id).toBe(id);
  });

  test('from a workspace that was closed in between', async ({ app }) => {
    const other = await app.openWindow('x');
    await rename(await app.openPage(other), 'Alpha');
    const { win, page } = await setUp(app);
    await dragOver(page, row(page, 'e'), workspaceItem(page, 'Alpha'));
    await page.mouse.up();
    await expect.poll(() => app.saved()).toEqual({ Alpha: 'x e' });
    await app.run((windowId) => chrome.windows.remove(windowId), other);

    await page.keyboard.press('Control+z');
    await expect.poll(() => app.strip(win)).toBe(START);
    await expect.poll(() => app.saved()).toEqual({ Alpha: 'x' });
  });

  test('from a new workspace, which goes away', async ({ app }) => {
    const { win, page } = await setUp(app);
    const known = new Set(app.context.pages());
    await select(page, 'b', 'e');
    await dragOver(page, row(page, 'b'), page.locator('.new-workspace-slot'));
    await page.mouse.up();
    await app.newPage(known);
    await expect.poll(() => app.saved()).toEqual({ 'Workspace 1': 'b e' });

    await page.bringToFront();
    await page.keyboard.press('Control+z');
    await expect.poll(() => app.strip(win)).toBe(START);
    await expect.poll(() => app.saved()).toEqual({});
    await expect(page.locator('.workspace-item')).toHaveCount(0);
  });
});
