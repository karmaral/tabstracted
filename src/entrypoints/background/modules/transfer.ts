import registry, { isSaveable, toSavedTab } from './registry';

/** Moving tabs around, one or many at once. */

/** Tabs that still exist, in their window's order and without our own pages. */
async function getMovable(tabIds: number[]) {
  const results = await Promise.allSettled(tabIds.map((id) => browser.tabs.get(id)));
  return results
    .flatMap((r) => r.status === 'fulfilled' ? [r.value] : [])
    .filter(isSaveable)
    .sort((a, b) => a.index - b.index);
}

async function sendToWindow(tabs: Browser.tabs.Tab[], windowId: number, groupId?: number) {
  if (groupId !== undefined) {
    await browser.tabGroups.move(groupId, { windowId, index: -1 });
    return;
  }
  await browser.tabs.move(tabs.map((t) => t.id!), { windowId, index: -1 });
  // Pins don't make it to the other window
  for (const { id } of tabs.filter((t) => t.pinned)) {
    await browser.tabs.update(id!, { pinned: true });
  }
}

const transfer = {
  /**
   * Puts the tabs together, in the given order, right after another tab.
   * @param after Null to put them first, at `start`
   * @param groupId The group they end up in, null for none
   */
  async arrange(tabIds: number[], after: number | null, start: number, groupId: number | null) {
    if (!tabIds.length) return;
    const ids = tabIds as [number, ...number[]];
    if (groupId === null) await browser.tabs.ungroup(ids);
    else await browser.tabs.group({ tabIds: ids, groupId });

    // One at a time: moving several at once scatters them when going forward
    const { windowId } = await browser.tabs.get(ids[0]);
    let previous = after;
    for (const id of ids) {
      const others = (await browser.tabs.query({ windowId })).filter((t) => t.id !== id);
      const index = previous === null
        ? start
        : others.findIndex((t) => t.id === previous) + 1;
      await browser.tabs.move(id, { index });
      previous = id;
    }
  },
  /**
   * Moves the tabs to a workspace: to its window, or to its saved tabs if it's
   * closed. Returns how many were moved.
   * @param groupId Set when they're a whole group, to keep it
   */
  async toWorkspace(guid: string, tabIds: number[], groupId?: number) {
    const tabs = await getMovable(tabIds);
    if (!tabs.length) return 0;

    const windowId = registry.findWindow(guid);
    if (windowId === tabs[0].windowId) return 0;
    if (windowId !== null) {
      await sendToWindow(tabs, windowId, groupId);
      return tabs.length;
    }

    if (tabs.some((t) => t.incognito)) return 0;
    const savedTabs = tabs.map(toSavedTab);
    const group = groupId === undefined ? null : await browser.tabGroups.get(groupId);
    const isSaved = await registry.append(guid, group ? [{
      type: 'group',
      title: group.title ?? '',
      color: group.color as Browser.tabGroups.Color,
      collapsed: group.collapsed,
      tabs: savedTabs,
    }] : savedTabs);
    // They're only here until they're safe there
    if (!isSaved) return 0;
    await browser.tabs.remove(tabs.map((t) => t.id!));
    return tabs.length;
  },
  /** Opens a new workspace with the tabs, ready to be named. */
  async toNewWorkspace(tabIds: number[], groupId?: number) {
    const tabs = await getMovable(tabIds);
    if (!tabs.length || tabs.some((t) => t.incognito)) return;
    await sendToWindow(tabs, await registry.createBlank(), groupId);
  },
};

export default transfer;
