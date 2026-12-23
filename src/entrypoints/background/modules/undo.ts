import registry from './registry';
import settings from './settings';

/**
 * Brings back tabs that were closed from Tabstracted, or moved to a workspace.
 *
 * Closed ones are opened again from their URL. `sessions.restore()` also brings back
 * their history, but having that permission from the start would change the
 * install warning to reading history "on all your signed-in devices". So it's
 * optional, and behind a setting. Asking for it later doesn't show a prompt.
 */

export const HISTORY_PERMISSION: Browser.permissions.Permissions = { permissions: ['sessions'] };

const SESSION_KEY = 'undo_stack';
const MAX_ENTRIES = 20;

interface LostTab {
  id: number;
  url: string;
  index: number;
  pinned: boolean;
  group?: {
    id: number;
    title?: string;
    color: Browser.tabGroups.TabGroup['color'];
    collapsed: boolean;
  };
}

interface UndoEntry {
  id: string;
  /** Where they were, and where they come back to */
  window_id: number;
  tabs: LostTab[];
  /** Set when they were moved to a workspace, instead of closed */
  moved?: {
    guid: string;
    /** The workspace was made for them, so it goes away too */
    created: boolean;
  };
}

/** Changes run one after another, so quick ones don't overwrite each other. */
let queue: Promise<unknown> = Promise.resolve();

function change<T>(action: (stack: UndoEntry[]) => T): Promise<T> {
  const result = queue.then(async () => {
    const stored = await browser.storage.session.get(SESSION_KEY);
    const stack = (stored[SESSION_KEY] as UndoEntry[] | undefined) ?? [];
    const value = action(stack);
    await browser.storage.session.set({ [SESSION_KEY]: stack });
    return value;
  });
  queue = result.catch(() => void 0);
  return result;
}

async function groupExists(groupId: number, windowId: number) {
  try {
    return (await browser.tabGroups.get(groupId)).windowId === windowId;
  } catch {
    return false;
  }
}

async function keepsHistory() {
  await settings.ready();
  return settings.cache.behavior.undo_keeps_history
    && browser.permissions.contains(HISTORY_PERMISSION);
}

/** Null if the browser doesn't remember the tab, it only keeps the last 25. */
async function restoreWithHistory(url: string) {
  try {
    const recent = await browser.sessions.getRecentlyClosed();
    const sessionId = recent.find((s) => s.tab?.url === url)?.tab?.sessionId;
    if (!sessionId) return null;
    return (await browser.sessions.restore(sessionId)).tab?.id ?? null;
  } catch {
    return null;
  }
}

async function openAgain(tab: LostTab, windowId: number, withHistory: boolean) {
  const { url, index, pinned } = tab;
  const restored = withHistory ? await restoreWithHistory(url) : null;
  return restored
    ?? (await browser.tabs.create({ windowId, url, index, pinned, active: false })).id!;
}

/** Finds a moved tab wherever it is now. Null if it isn't in the workspace anymore. */
async function takeBack(tab: LostTab, windowId: number, guid: string, withHistory: boolean) {
  const alive = await browser.tabs.get(tab.id).catch(() => null);
  if (alive && alive.windowId !== windowId) return tab.id;

  // The workspace could have been opened or closed in between
  const workspaceWindow = registry.findWindow(guid);
  if (workspaceWindow !== null) {
    const inWorkspace = await browser.tabs.query({ windowId: workspaceWindow });
    return inWorkspace.findLast((t) => t.url === tab.url)?.id ?? null;
  }

  if (!registry.hasSavedTab(guid, tab.url)) return null;
  const id = await openAgain(tab, windowId, withHistory);
  // Only once it's open here, so it can't be lost
  await registry.removeSavedTab(guid, tab.url);
  return id;
}

async function bringBack({ window_id: windowId, tabs, moved }: UndoEntry) {
  await registry.ready();
  /** Groups that had to be created again: old id -> new id */
  const recreated = new Map<number, number>();
  const withHistory = await keepsHistory();
  const [active] = await browser.tabs.query({ windowId, active: true });

  // In order, so that every tab lands on its original index
  for (const tab of tabs) {
    const { index, pinned, group } = tab;
    try {
      const id = moved
        ? await takeBack(tab, windowId, moved.guid, withHistory)
        : await openAgain(tab, windowId, withHistory);
      if (id === null) continue;
      await browser.tabs.move(id, { windowId, index });
      await browser.tabs.update(id, { pinned });
      await browser.tabs.move(id, { index });

      if (group) {
        const groupId = recreated.get(group.id) ?? group.id;
        if (await groupExists(groupId, windowId)) {
          await browser.tabs.group({ tabIds: id, groupId });
          await browser.tabs.move(id, { index });
        } else {
          const newId = await browser.tabs.group({ tabIds: id, createProperties: { windowId } });
          const { title, color, collapsed } = group;
          await browser.tabGroups.update(newId, { title, color, collapsed });
          recreated.set(group.id, newId);
        }
      }
    } catch (err) {
      console.log(err);
    }
  }

  if (moved?.created) await registry.discardIfEmpty(moved.guid);
  // Restoring a session switches to it
  if (active?.id) await browser.tabs.update(active.id, { active: true });
}

const undo = {
  /**
   * What's needed to bring the tabs back. Call it before closing or moving them,
   * and `record` after. They must be in the same window.
   */
  async describe(tabIds: number[]): Promise<{ entry: UndoEntry; title: string } | null> {
    const results = await Promise.allSettled(tabIds.map((id) => browser.tabs.get(id)));
    const tabs = results
      .flatMap((r) => r.status === 'fulfilled' ? [r.value] : [])
      .sort((a, b) => a.index - b.index);
    if (!tabs.length) return null;

    const windowId = tabs[0].windowId;
    const groups = await browser.tabGroups.query({ windowId });
    const entry: UndoEntry = {
      id: crypto.randomUUID(),
      window_id: windowId,
      tabs: tabs.map((tab) => {
        const group = groups.find((g) => g.id === tab.groupId);
        return {
          id: tab.id!,
          url: tab.url || tab.pendingUrl || '',
          index: tab.index,
          pinned: tab.pinned,
          group: group && {
            id: group.id,
            title: group.title,
            color: group.color,
            collapsed: group.collapsed,
          },
        };
      }),
    };
    return { entry, title: tabs[0].title ?? '' };
  },
  record(entry: UndoEntry) {
    return change((stack) => {
      stack.push(entry);
      stack.splice(0, stack.length - MAX_ENTRIES);
    });
  },
  /** Undoes a given entry, or the window's last one. Returns whether there was any. */
  async run(windowId: number, id?: string) {
    const entry = await change((stack) => {
      const index = stack.findLastIndex((e) => e.window_id === windowId && (!id || e.id === id));
      return index === -1 ? null : stack.splice(index, 1)[0];
    });
    if (entry) await bringBack(entry);
    return entry !== null;
  },
  /** Gives the permission back when the setting is turned off. */
  async applySetting() {
    await settings.ready();
    if (settings.cache.behavior.undo_keeps_history) return;
    if (await browser.permissions.contains(HISTORY_PERMISSION)) {
      await browser.permissions.remove(HISTORY_PERMISSION);
    }
  },
  /** The user can also take the permission away from the browser's own settings. */
  async onPermissionRemoved() {
    await settings.ready();
    if (settings.cache.behavior.undo_keeps_history
      && !await browser.permissions.contains(HISTORY_PERMISSION)) {
      await settings.update('behavior', 'undo_keeps_history', false);
    }
  },
  forgetWindow(windowId: number) {
    return change((stack) => {
      const kept = stack.filter((e) => e.window_id !== windowId);
      stack.splice(0, stack.length, ...kept);
    });
  },
};

export default undo;
