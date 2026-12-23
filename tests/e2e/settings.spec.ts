import { expect, row, setSetting, test } from './fixtures';

test('hides pinned tabs, but still counts and saves them', async ({ app }) => {
  const win = await app.openWindow('a', 'b');
  await app.update('a', { pinned: true });
  const page = await app.openPage(win);
  await page.getByRole('button', { name: 'Save workspace' }).click();

  await setSetting(page, 'Hide pinned tabs', false);
  await expect(row(page, 'a')).toBeVisible();
  await setSetting(page, 'Hide pinned tabs', true);
  await expect(row(page, 'a')).toHaveCount(0);
  await expect(page.locator('.tab-stats')).toHaveText('3 tabs (1 pinned, hidden)');
  await expect.poll(() => app.saved()).toEqual({ 'Workspace 1': '*a b' });
});

test('previews stay off when access is denied', async ({ app }) => {
  const page = await app.openPage(await app.openWindow('a'));
  await page.evaluate(() => { chrome.permissions.request = async () => false; });
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByLabel('Preview tabs').click();
  await expect(page.getByLabel('Preview tabs')).not.toBeChecked();
  await expect(page.getByText('can include sensitive information')).toBeVisible();
});

test.describe('previews', () => {
  test.use({ allSites: true });

  test('shows visited tabs, except on ignored sites', async ({ app }) => {
    const win = await app.openWindow('a', 'b', 'c');
    const page = await app.openPage(win);
    await setSetting(page, 'Preview tabs', true);
    const image = page.locator('.tab-preview img');
    const visit = async (path: string) => {
      await app.update(path, { active: true });
      await page.waitForTimeout(1500);
      await page.bringToFront();
    };
    const hover = async (path: string) => {
      await page.mouse.move(5, 5);
      await row(page, path).hover();
      await expect(page.locator('.tab-preview')).toBeVisible();
    };

    await visit('a');
    await hover('a');
    await expect(image).toBeVisible();
    await hover('b');
    await expect(image).toHaveCount(0);

    // Ignoring a site also deletes what was already there
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByLabel('Never capture these sites').fill('localhost');
    await page.waitForTimeout(800);
    await page.keyboard.press('Escape');
    await hover('a');
    await expect(image).toHaveCount(0);
    await visit('c');
    await hover('c');
    await expect(image).toHaveCount(0);
  });
});
