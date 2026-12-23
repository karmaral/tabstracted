import type { SavedTab, WorkspaceItem } from '$types/models';

/** Opens the saved tabs and groups in the window, in order. */
export async function restoreItems(windowId: number, items: WorkspaceItem[]) {
  let index = 0;

  async function openTab(tab: SavedTab) {
    try {
      const { id } = await browser.tabs.create({
        windowId,
        index,
        url: tab.url,
        pinned: tab.pinned,
        active: index === 0,
      });
      index++;
      return id!;
    } catch (err) {
      // Some URLs can't be opened by extensions
      console.log(err);
      return null;
    }
  }

  for (const item of items) {
    if (item.type === 'tab') {
      await openTab(item);
      continue;
    }

    const ids: number[] = [];
    for (const tab of item.tabs) {
      const id = await openTab(tab);
      if (id !== null) ids.push(id);
    }
    if (!ids.length) continue;

    const groupId = await browser.tabs.group({
      tabIds: ids as [number, ...number[]],
      createProperties: { windowId },
    });
    await browser.tabGroups.update(groupId, {
      title: item.title,
      color: item.color,
      collapsed: item.collapsed,
    });
  }

  return index;
}
