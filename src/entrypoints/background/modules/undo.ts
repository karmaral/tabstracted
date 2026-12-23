import settings from './settings';

/**
 * Reopens tabs that were closed from Tabstracted.
 *
 * They're opened again from their URL. `sessions.restore()` also brings back
 * their history, but having that permission from the start would change the
 * install warning to reading history "on all your signed-in devices". So it's
 * optional, and behind a setting. Asking for it later doesn't show a prompt.
 */

export const HISTORY_PERMISSION: Browser.permissions.Permissions = { permissions: ['sessions'] };

const SESSION_KEY = 'undo_stack';
const MAX_ENTRIES = 20;

interface ClosedTab {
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
  window_id: number;
  tabs: ClosedTab[];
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

async function reopen({ window_id: windowId, tabs }: UndoEntry) {
  /** Groups that had to be created again: old id -> new id */
  const recreated = new Map<number, number>();
  const withHistory = await keepsHistory();
  const [active] = await browser.tabs.query({ windowId, active: true });

  // In order, so that every tab lands on its original index
  for (const { url, index, pinned, group } of tabs) {
    try {
      let id = withHistory ? await restoreWithHistory(url) : null;
      if (id === null) {
        id = (await browser.tabs.create({ windowId, url, index, pinned, active: false })).id!;
      } else {
        await browser.tabs.update(id, { pinned });
        await browser.tabs.move(id, { windowId, index });
      }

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

  // Restoring a session switches to it
  if (withHistory && active?.id) await browser.tabs.update(active.id, { active: true });
}

const undo = {
  /**
   * Call it before closing the tabs, which must be in the same window.
   * Returns what's needed to offer undoing it.
   */
  async recordClosing(tabIds: number[]) {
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

    await change((stack) => {
      stack.push(entry);
      stack.splice(0, stack.length - MAX_ENTRIES);
    });
    return {
      undo_id: entry.id,
      window_id: windowId,
      title: tabs[0].title ?? '',
      amount: tabs.length,
    };
  },
  /** Undoes a given closing, or the window's last one. Returns whether there was any. */
  async run(windowId: number, id?: string) {
    const entry = await change((stack) => {
      const index = stack.findLastIndex((e) => e.window_id === windowId && (!id || e.id === id));
      return index === -1 ? null : stack.splice(index, 1)[0];
    });
    if (entry) await reopen(entry);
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
