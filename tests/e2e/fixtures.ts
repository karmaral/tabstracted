import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join, resolve } from 'node:path';
import {
  test as base,
  chromium,
  expect,
  type BrowserContext,
  type Page,
  type TestInfo,
  type Worker,
} from '@playwright/test';

const BUILD = resolve('.output/chrome-mv3');

/** A browser with the extension loaded, and a local site to open tabs from. */
export class App {
  context!: BrowserContext;
  worker!: Worker;
  private server!: Server;
  private extension = BUILD;

  constructor(private info: TestInfo) {}

  async start({ granted = false } = {}) {
    if (!existsSync(BUILD)) throw new Error('Build the extension first: npm run build');
    if (granted) this.extension = this.copyWithPermissions();

    this.server = createServer(async (req, res) => {
      // Paths starting with "slow" take a while to answer
      if (req.url!.startsWith('/slow')) await this.wait(700);
      res.setHeader('content-type', 'text/html');
      res.end(`<title>Page ${req.url}</title><body style="background: teal">${req.url}`);
    });
    await new Promise<void>((done) => { this.server.listen(0, done); });
    await this.launch();
  }

  /** The permission prompt can't be clicked from a test, so this grants the optional ones. */
  private copyWithPermissions() {
    const copy = this.info.outputPath('extension');
    cpSync(BUILD, copy, { recursive: true });
    const path = join(copy, 'manifest.json');
    const { optional_host_permissions, optional_permissions, ...manifest } = JSON.parse(readFileSync(path, 'utf8'));
    writeFileSync(path, JSON.stringify({
      ...manifest,
      host_permissions: optional_host_permissions,
      permissions: [...manifest.permissions, ...optional_permissions],
    }));
    return copy;
  }

  private async launch(args: string[] = []) {
    this.context = await chromium.launchPersistentContext(this.info.outputPath('profile'), {
      channel: 'chromium',
      viewport: { width: 1200, height: 850 },
      args: [
        `--disable-extensions-except=${this.extension}`,
        `--load-extension=${this.extension}`,
        ...args,
      ],
    });
    this.worker = this.context.serviceWorkers()[0]
      ?? await this.context.waitForEvent('serviceworker');
  }

  async stop() {
    await this.context?.close();
    this.server?.close();
  }

  /** Closes the browser and opens it again with the same windows. */
  async restart() {
    // The browser writes its session to disk every few seconds
    await this.wait(3500);
    await this.context.close();
    await this.launch(['--restore-last-session']);
  }

  wait(ms: number) {
    return new Promise((done) => { setTimeout(done, ms); });
  }

  url(path: string) {
    return `http://localhost:${(this.server.address() as AddressInfo).port}/${path}`;
  }

  /** Runs code in the extension's background. */
  run<T, A>(fn: (arg: A) => T | Promise<T>, arg?: A): Promise<T> {
    return this.worker.evaluate(fn as never, arg) as Promise<T>;
  }

  async openWindow(...paths: string[]) {
    const id = await this.run(
      async (url) => (await chrome.windows.create({ url }))!.id!,
      paths.map((p) => this.url(p)),
    );
    await expect.poll(() => this.run(
      async (windowId) => (await chrome.tabs.query({ windowId })).every((t) => t.status === 'complete'),
      id,
    )).toBe(true);
    return id;
  }

  /** Opens Tabstracted in the window. */
  async openPage(windowId: number): Promise<Page> {
    const known = new Set(this.context.pages());
    await this.run(async (id) => {
      await chrome.tabs.create({ windowId: id, url: chrome.runtime.getURL('/tabstracted.html') });
    }, windowId);
    return this.newPage(known);
  }

  /** The Tabstracted page that wasn't there before. */
  async newPage(known: Set<Page>): Promise<Page> {
    const find = () => this.context.pages().find((p) => (
      !known.has(p) && p.url().startsWith('chrome-extension://')
    ));
    await expect.poll(() => Boolean(find())).toBe(true);
    const page = find()!;
    await page.locator('.workspace-title').waitFor();
    return page;
  }

  /** `*` is pinned, and grouped tabs are in brackets: "*a b Work[c d] e" */
  strip(windowId: number): Promise<string> {
    return this.run(async (id) => {
      const groups = await chrome.tabGroups.query({ windowId: id });
      const tabs = await chrome.tabs.query({ windowId: id });
      const parts: string[] = [];
      let openGroup = -1;
      for (const tab of tabs) {
        const url = tab.url || tab.pendingUrl || '';
        if (url.startsWith('chrome-extension://')) continue;
        const name = (tab.pinned ? '*' : '') + url.split('/').pop();
        if (tab.groupId === -1) {
          parts.push(name);
        } else if (tab.groupId === openGroup) {
          parts.push(parts.pop()!.replace(/\]$/, ` ${name}]`));
        } else {
          parts.push(`${groups.find((g) => g.id === tab.groupId)?.title ?? ''}[${name}]`);
        }
        openGroup = tab.groupId;
      }
      return parts.join(' ');
    }, windowId);
  }

  /** Saved workspaces, like `strip`: { "Workspace 1": "a b Work[c d]" } */
  saved(): Promise<Record<string, string>> {
    return this.run(async () => {
      const { workspaces } = await chrome.storage.local.get('workspaces') as any;
      const name = (tab: any) => (tab.pinned ? '*' : '') + tab.url.split('/').pop();
      return Object.fromEntries(Object.values<any>(workspaces?.workspaces ?? {}).map((w) => [
        w.title,
        w.items.map((item: any) => (
          item.type === 'group' ? `${item.title}[${item.tabs.map(name).join(' ')}]` : name(item)
        )).join(' '),
      ]));
    });
  }

  /** Changes tabs from outside of Tabstracted, given the end of their URLs. */
  async group(windowId: number, title: string, ...paths: string[]) {
    await this.run(async ({ windowId, title, urls }) => {
      const tabs = await chrome.tabs.query({ windowId });
      const tabIds = tabs.filter((t) => urls.includes(t.url!)).map((t) => t.id!);
      const id = await chrome.tabs.group({
        tabIds: tabIds as [number, ...number[]],
        createProperties: { windowId },
      });
      await chrome.tabGroups.update(id, { title, color: 'red' });
    }, { windowId, title, urls: paths.map((p) => this.url(p)) });
  }

  async addTab(windowId: number, path: string) {
    await this.run(async ({ windowId, url }) => {
      await chrome.tabs.create({ windowId, url, active: false });
    }, { windowId, url: this.url(path) });
  }

  async update(path: string, changes: { pinned?: boolean; active?: boolean }) {
    await this.run(async ({ url, changes }) => {
      const [tab] = await chrome.tabs.query({ url });
      await chrome.tabs.update(tab.id!, changes);
    }, { url: this.url(path), changes });
  }

  tab(path: string) {
    return this.run(async (url) => (await chrome.tabs.query({ url }))[0], this.url(path));
  }
}

/** The row of a tab in the list. */
export function row(page: Page, path: string) {
  return page.locator('.item[data-type="tab"]').filter({
    has: page.getByText(`Page /${path}`, { exact: true }),
  });
}

export function group(page: Page, title: string) {
  return page.locator('.item[data-type="group"]').filter({ hasText: title });
}

export async function select(page: Page, ...paths: string[]) {
  for (const path of paths) {
    await row(page, path).hover();
    await row(page, path).getByRole('button', { name: 'Select' }).click();
  }
}

export async function openMenu(page: Page, path: string) {
  await row(page, path).hover();
  await row(page, path).locator('.menu-btn').click();
}

/** Picks from the open menu, or from one of its submenus. */
export async function pick(page: Page, label: string, sublabel?: string) {
  const option = page.locator('.menu-container:not(.sub-menu) > .menu-item', { hasText: label }).first();
  if (!sublabel) return option.click();
  await option.hover();
  await page.locator('.sub-menu .menu-item', { hasText: sublabel }).first().click();
}

/** The list as it's on screen, in the format of `app.strip` (without pinned tabs). */
function shownOrder(page: Page): Promise<string> {
  return page.locator('.droppable.root').evaluate((root) => {
    const name = (item: Element) => (
      item.querySelector('.tab-title')!.textContent!.trim().replace('Page /', '')
    );
    return [...root.children]
      .map((child) => child.querySelector<HTMLElement>('.item')!)
      .map((item) => {
        if (item.dataset.type === 'tab') return name(item);
        const title = item.querySelector('.tab-group-title')!.textContent!.trim();
        return `${title}[${[...item.querySelectorAll('.item')].map(name).join(' ')}]`;
      })
      .filter((text) => !text.startsWith('Tabstracted'))
      .join(' ');
  });
}

/**
 * Drops a tab over another one. `at` goes from its top (0) to its bottom (1).
 * Returns the order that was on screen right before letting go. Neighbors move
 * out of the way during the drag, so the exact spot can vary.
 */
export async function drag(page: Page, from: string, to: string, at: number) {
  const start = (await row(page, from).boundingBox())!;
  const end = (await row(page, to).boundingBox())!;
  const x = start.x + start.width / 2;
  await page.mouse.move(x, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, end.y + end.height * at, { steps: 25 });
  // Let the list settle around the dragged tab
  await page.waitForTimeout(500);
  const shown = await shownOrder(page);
  await page.mouse.up();
  return shown;
}

export async function setSetting(page: Page, label: string, value: boolean) {
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByLabel(label).setChecked(value);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

export async function rename(page: Page, title: string) {
  await page.locator('.workspace-title').click();
  await page.keyboard.type(title);
  await page.keyboard.press('Enter');
  await expect(page.locator('.workspace-title')).toHaveText(title);
}

export const test = base.extend<{ granted: boolean; app: App }>({
  granted: [false, { option: true }],
  app: async ({ granted }, use, info) => {
    const app = new App(info);
    try {
      await app.start({ granted });
      await use(app);
    } finally {
      await app.stop();
    }
  },
});

export { expect };
