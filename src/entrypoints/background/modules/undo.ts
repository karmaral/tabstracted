/**
 * Reopens tabs that were closed from Tabstracted.
 *
 * `sessions.restore()` would also bring back their history, but its permission
 * makes the browser warn about reading history on all signed-in devices.
 */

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

async function reopen({ window_id: windowId, tabs }: UndoEntry) {
  /** Groups that had to be created again: old id -> new id */
  const recreated = new Map<number, number>();

  // In order, so that every tab lands on its original index
  for (const { url, index, pinned, group } of tabs) {
    try {
      const { id } = await browser.tabs.create({ windowId, url, index, pinned, active: false });
      if (!group) continue;

      const groupId = recreated.get(group.id) ?? group.id;
      if (await groupExists(groupId, windowId)) {
        await browser.tabs.group({ tabIds: id!, groupId });
        await browser.tabs.move(id!, { index });
      } else {
        const newId = await browser.tabs.group({ tabIds: id!, createProperties: { windowId } });
        const { title, color, collapsed } = group;
        await browser.tabGroups.update(newId, { title, color, collapsed });
        recreated.set(group.id, newId);
      }
    } catch (err) {
      console.log(err);
    }
  }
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
    return { id: entry.id, windowId, title: tabs[0].title ?? '', amount: tabs.length };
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
  forgetWindow(windowId: number) {
    return change((stack) => {
      const kept = stack.filter((e) => e.window_id !== windowId);
      stack.splice(0, stack.length, ...kept);
    });
  },
};

export default undo;
