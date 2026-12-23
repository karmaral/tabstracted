import type { RegistryModule, RegistrySession } from '$types/background/registry';
import type { SavedGroup, SavedTab, Workspace, WorkspaceItem } from '$types/models';
import type { Notice } from '$types/render';
import { NAME_WORKSPACE_HASH } from '$lib/utils';
import { GUID } from '$libB/utils';
import { isMeaningful, matchWindows, workspaceTabs } from './match';
import { restoreItems } from './restore';
import { hasRealTitle } from './suspend-new';

/**
 * Saved workspaces, and which open window each one lives in.
 * See docs/workspaces.md
 */

/** Persisted: the workspaces themselves. */
const WORKSPACES_KEY = 'workspaces';
/** Cleared by the browser on restart, just like the window ids it holds. */
const SESSION_KEY = 'workspace_session';
const STORAGE_VERSION = 1;

/** Tab events come in bursts, wait for them to end before saving. */
const SYNC_DELAY = 300;
/** Restoring a session creates tabs over time, wait for it to end before matching. */
const RELINK_DELAY = 1500;

let workspaces: Record<string, Workspace> = {};
let session: RegistrySession = { relinked: false, links: {}, candidates: {}, notices: [], opening: [] };

const syncTimers = new Map<number, ReturnType<typeof setTimeout>>();
const closingWindows = new Set<number>();
const openingWorkspaces = new Set<string>();
let relinkTimer: ReturnType<typeof setTimeout> | undefined;
const windowsToRelink = new Set<number>();
let loading: Promise<void> | undefined;
/** The last save failed, so what's stored is outdated. */
let saveFailed = false;

async function load() {
  const [local, stored] = await Promise.all([
    browser.storage.local.get(WORKSPACES_KEY),
    browser.storage.session.get(SESSION_KEY),
  ]);
  const saved = local[WORKSPACES_KEY] as { workspaces: typeof workspaces } | undefined;
  workspaces = saved?.workspaces ?? {};
  session = (stored[SESSION_KEY] as RegistrySession | undefined) ?? session;

  // The background was stopped while it opened these. Their saved tabs didn't all
  // make it, so syncing would lose the rest: unlink them, and match them again.
  for (const windowId of session.opening) {
    delete session.links[windowId];
    windowsToRelink.add(windowId);
  }
  if (session.opening.length) {
    session.opening = [];
    await writeSession();
    scheduleRelink();
  }

  if (!session.relinked) scheduleRelink();
}

async function writeWorkspaces() {
  try {
    await browser.storage.local.set({
      [WORKSPACES_KEY]: { version: STORAGE_VERSION, workspaces },
    });
    if (saveFailed) {
      saveFailed = false;
      session.notices = session.notices.filter((n) => n.type !== 'save_failed');
      await writeSession();
      registry.onSaveRecovered();
    }
  } catch (err) {
    console.error(err);
    saveFailed = true;
    await notify({ type: 'save_failed', window_id: null });
  }
}

function writeSession() {
  return browser.storage.session.set({ [SESSION_KEY]: session });
}

/** Kept until a Tabstracted page is there to show it. */
async function notify(notice: Notice) {
  const isRepeated = session.notices.some((n) => (
    n.type === notice.type && n.window_id === notice.window_id
  ));
  if (!isRepeated) session.notices.push(notice);
  await writeSession();
  registry.onNotice();
}

function tabUrl(tab: Browser.tabs.Tab) {
  return tab.url || tab.pendingUrl || '';
}

/** Our own pages and empty tabs aren't part of a workspace. */
export function isSaveable(tab: Browser.tabs.Tab) {
  const url = tabUrl(tab);
  return isMeaningful(url) && !url.startsWith(browser.runtime.getURL('/'));
}

export function toSavedTab(tab: Browser.tabs.Tab): SavedTab {
  return {
    type: 'tab',
    url: tabUrl(tab),
    title: tab.title ?? '',
    favicon_url: tab.favIconUrl,
    pinned: tab.pinned,
  };
}

/** The window's current tabs and groups in their saved form. Null if it can't be saved. */
async function readWindow(windowId: number): Promise<WorkspaceItem[] | null> {
  let win: Browser.windows.Window;
  let groups: Browser.tabGroups.TabGroup[];
  try {
    [win, groups] = await Promise.all([
      browser.windows.get(windowId, { populate: true }),
      browser.tabGroups.query({ windowId }),
    ]);
  } catch {
    return null; // already closed
  }
  if (win.incognito || !win.tabs?.length) return null;

  const items: WorkspaceItem[] = [];
  const savedGroups = new Map<number, SavedGroup>();

  for (const tab of win.tabs.filter(isSaveable)) {
    const savedTab = toSavedTab(tab);

    const group = groups.find((g) => g.id === tab.groupId);
    if (!group) {
      items.push(savedTab);
      continue;
    }

    let savedGroup = savedGroups.get(group.id);
    if (!savedGroup) {
      savedGroup = {
        type: 'group',
        title: group.title ?? '',
        color: group.color as SavedGroup['color'],
        collapsed: group.collapsed,
        tabs: [],
      };
      savedGroups.set(group.id, savedGroup);
      items.push(savedGroup);
    }
    savedGroup.tabs.push(savedTab);
  }

  return items;
}

/**
 * Suspended and loading tabs can lack their title and icon. Takes them from what
 * was saved, so that opening a workspace doesn't make it lose them.
 */
function fillIn<T extends { url: string; title: string; favicon_url?: string }>(
  tab: T,
  known: SavedTab[],
): T {
  const hasTitle = hasRealTitle(tab.title, tab.url);
  if (hasTitle && tab.favicon_url) return tab;
  const saved = known.find((t) => t.url === tab.url);
  if (!saved) return tab;
  return {
    ...tab,
    title: hasTitle ? tab.title : saved.title || tab.title,
    favicon_url: tab.favicon_url || saved.favicon_url,
  };
}

/** Brings the linked workspace up to date with its window. */
async function sync(windowId: number) {
  const current = await readWindow(windowId);
  // Checked after reading: the window may have started closing meanwhile
  const workspace = workspaces[session.links[windowId]];
  if (!current || !workspace || closingWindows.has(windowId) || session.opening.includes(windowId)) return;
  const known = workspaceTabs(workspace);
  const items = current.map((item): WorkspaceItem => (
    item.type === 'tab'
      ? fillIn(item, known)
      : { ...item, tabs: item.tabs.map((t) => fillIn(t, known)) }
  ));
  if (!saveFailed && JSON.stringify(items) === JSON.stringify(workspace.items)) return;

  workspace.items = items;
  workspace.updated_at = Date.now();
  await writeWorkspaces();
  registry.onChange([]);
}

function add(title: string | undefined, items: WorkspaceItem[]) {
  const now = Date.now();
  const guid = GUID();
  workspaces[guid] = {
    guid,
    title: title?.trim() || defaultTitle(),
    created_at: now,
    updated_at: now,
    items,
  };
  return guid;
}

/** "Workspace N", with the first number that isn't taken. */
function defaultTitle() {
  const taken = new Set(Object.values(workspaces).map((w) => w.title));
  let n = 1;
  while (taken.has(`Workspace ${n}`)) n++;
  return `Workspace ${n}`;
}

function link(windowId: number, guid: string) {
  session.links[windowId] = guid;
  delete session.candidates[windowId];
}

function findWindow(guid: string): number | null {
  const entry = Object.entries(session.links).find(([, linked]) => linked === guid);
  return entry ? Number(entry[0]) : null;
}

function scheduleRelink() {
  clearTimeout(relinkTimer);
  relinkTimer = setTimeout(relink, RELINK_DELAY);
}

/** Matches open windows to the saved workspaces that aren't open. */
async function relink() {
  relinkTimer = undefined;
  const isStartup = !session.relinked;
  const requested = new Set(windowsToRelink);
  windowsToRelink.clear();

  const allWindows = await browser.windows.getAll({ populate: true, windowTypes: ['normal'] });
  const openWindows = allWindows
    .filter((w) => !w.incognito && !session.links[w.id!])
    .map((w) => ({ id: w.id!, urls: (w.tabs ?? []).filter(isSaveable).map(tabUrl) }))
    // Later on, a lone tab is more likely a new window than a reopened workspace
    .filter((w) => isStartup || (requested.has(w.id) && w.urls.length > 1));

  const linked = new Set(Object.values(session.links));
  const available = Object.values(workspaces).filter((ws) => !linked.has(ws.guid));
  const result = matchWindows(openWindows, available);

  for (const [windowId, { guid }] of Object.entries(result.links)) {
    link(Number(windowId), guid);
  }
  Object.assign(session.candidates, result.candidates);
  session.relinked = true;
  await writeSession();

  const changed = [...Object.keys(result.links), ...Object.keys(result.candidates)].map(Number);
  if (changed.length) registry.onChange(changed);
  for (const [id, { guid, missing }] of Object.entries(result.links)) {
    registry.scheduleSync(Number(id));
    await notify({
      type: 'relinked',
      window_id: Number(id),
      title: workspaces[guid].title,
      dropped: missing,
    });
  }
}

const registry: RegistryModule = {
  onChange: () => void 0,
  onNotice: () => void 0,
  onSaveRecovered: () => void 0,
  ready() {
    loading ??= load();
    return loading;
  },
  list() {
    return Object.values(workspaces).sort((a, b) => a.created_at - b.created_at);
  },
  getByWindow(windowId) {
    return workspaces[session.links[windowId]] ?? null;
  },
  fillInTabs(windowId, tabs) {
    const workspace = registry.getByWindow(windowId);
    if (!workspace) return tabs;
    const known = workspaceTabs(workspace);
    return tabs.map((tab) => fillIn(tab, known));
  },
  getCandidates(windowId) {
    const linked = new Set(Object.values(session.links));
    return (session.candidates[windowId] ?? [])
      .filter(({ guid }) => workspaces[guid] && !linked.has(guid))
      .map(({ guid, missing }) => ({ guid, missing, title: workspaces[guid].title }));
  },
  async takeNotices(windowId) {
    const isForWindow = (n: Notice) => n.window_id === null || n.window_id === windowId;
    const notices = session.notices.filter(isForWindow);
    if (!notices.length) return [];

    session.notices = session.notices.filter((n) => !isForWindow(n));
    await writeSession();
    return notices;
  },
  async saveNew(windowId, title) {
    if (session.links[windowId]) return;
    const items = await readWindow(windowId);
    // Checked again after reading, in case of a double click
    if (!items || session.links[windowId]) return;

    link(windowId, add(title, items));
    await Promise.all([writeWorkspaces(), writeSession()]);
    registry.onChange([windowId]);
  },
  async createBlank() {
    // Our page is there so the workspace can be named right away
    const url = `${browser.runtime.getURL('/tabstracted.html')}${NAME_WORKSPACE_HASH}`;
    const win = await browser.windows.create({ url, focused: true });
    const windowId = win!.id!;

    link(windowId, add(undefined, []));
    await Promise.all([writeWorkspaces(), writeSession()]);
    registry.onChange([windowId]);
    return windowId;
  },
  async append(guid, items) {
    const workspace = workspaces[guid];
    if (!workspace) return false;

    const previous = workspace.items;
    workspace.items = [...previous, ...items];
    workspace.updated_at = Date.now();
    await writeWorkspaces();
    if (saveFailed) workspace.items = previous;
    registry.onChange([]);
    return !saveFailed;
  },
  hasSavedTab(guid, url) {
    const workspace = workspaces[guid];
    return Boolean(workspace) && workspaceTabs(workspace).some((t) => t.url === url);
  },
  async removeSavedTab(guid, url) {
    const workspace = workspaces[guid];
    if (!workspace) return;

    const removed = workspaceTabs(workspace).findLast((t) => t.url === url);
    workspace.items = workspace.items.flatMap((item): WorkspaceItem[] => {
      if (item.type === 'tab') return item === removed ? [] : [item];
      const tabs = item.tabs.filter((t) => t !== removed);
      return tabs.length ? [{ ...item, tabs }] : [];
    });
    workspace.updated_at = Date.now();
    await writeWorkspaces();
    registry.onChange([]);
  },
  async discardIfEmpty(guid) {
    const windowId = findWindow(guid);
    if (windowId === null) return;
    const tabs = await browser.tabs.query({ windowId });
    if (tabs.some(isSaveable)) return;
    await registry.remove(guid);
    await browser.windows.remove(windowId);
  },
  async rename(guid, title) {
    const workspace = workspaces[guid];
    if (!workspace || !title.trim()) return;

    workspace.title = title.trim();
    workspace.updated_at = Date.now();
    await writeWorkspaces();
    const windowId = findWindow(guid);
    registry.onChange(windowId === null ? [] : [windowId]);
  },
  findWindow,
  async focus(guid) {
    const windowId = findWindow(guid);
    if (windowId === null) return;
    await browser.windows.update(windowId, { focused: true });
  },
  async open(guid) {
    const workspace = workspaces[guid];
    if (!workspace || openingWorkspaces.has(guid)) return;
    if (findWindow(guid) !== null) return registry.focus(guid);

    openingWorkspaces.add(guid);
    let windowId: number | undefined;
    try {
      const win = await browser.windows.create({ focused: true });
      windowId = win!.id!;
      session.opening.push(windowId);
      link(windowId, guid);
      await writeSession();

      const opened = await restoreItems(windowId, workspace.items);
      // The empty tab every new window comes with
      if (opened) await browser.tabs.remove(win!.tabs![0].id!).catch(() => void 0);
    } finally {
      openingWorkspaces.delete(guid);
      session.opening = session.opening.filter((id) => id !== windowId);
      await writeSession();
    }
    registry.onChange([windowId]);
    registry.scheduleSync(windowId);
  },
  async close(guid) {
    const windowId = findWindow(guid);
    if (windowId === null) return;
    // Don't lose changes that were still waiting to be saved
    await sync(windowId);
    await browser.windows.remove(windowId);
  },
  async remove(guid) {
    const windowId = findWindow(guid);
    delete workspaces[guid];
    if (windowId !== null) delete session.links[windowId];
    await Promise.all([writeWorkspaces(), writeSession()]);
    registry.onChange(windowId === null ? [] : [windowId]);
  },
  async resolveCandidates(windowId, guid) {
    const isValid = registry.getCandidates(windowId).some((c) => c.guid === guid);
    delete session.candidates[windowId];
    if (guid && isValid) link(windowId, guid);
    await writeSession();
    registry.onChange([windowId]);
    if (guid && isValid) await sync(windowId);
  },
  scheduleSync(windowId) {
    if (closingWindows.has(windowId)) return;

    clearTimeout(syncTimers.get(windowId));
    syncTimers.set(windowId, setTimeout(async () => {
      syncTimers.delete(windowId);
      await registry.ready();
      await sync(windowId);
    }, SYNC_DELAY));
  },
  tabOpened(windowId) {
    // A session is still being restored
    if (relinkTimer) scheduleRelink();
    registry.scheduleSync(windowId);
  },
  async windowOpened(windowId) {
    await registry.ready();
    windowsToRelink.add(windowId);
    scheduleRelink();
  },
  windowClosing(windowId) {
    // Its tabs are removed one by one, which must not empty the workspace
    closingWindows.add(windowId);
    clearTimeout(syncTimers.get(windowId));
    syncTimers.delete(windowId);
  },
  async windowClosed(windowId) {
    registry.windowClosing(windowId);
    await registry.ready();
    delete session.links[windowId];
    delete session.candidates[windowId];
    session.notices = session.notices.filter((n) => n.window_id !== windowId);
    await writeSession();
    closingWindows.delete(windowId);
    registry.onChange([]);
  },
};

export default registry;
