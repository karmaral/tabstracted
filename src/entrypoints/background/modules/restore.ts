import type { SavedTab, WorkspaceItem } from '$types/models';
import { sleep } from '$lib/utils';
import settings from './settings';
import { createSuspender } from './suspend-new';

/** Opening many tabs in one go makes the browser hang for a moment. */
const STAGGER = 100;

/** Opens the saved tabs and groups in the window, in order. */
export async function restoreItems(windowId: number, items: WorkspaceItem[]) {
  await settings.ready();
  const suspender = settings.cache.behavior.load_on_visit ? createSuspender() : null;
  let index = 0;

  async function openTab(tab: SavedTab) {
    if (index) await sleep(STAGGER);
    try {
      const { id, active } = await browser.tabs.create({
        windowId,
        index,
        url: tab.url,
        pinned: tab.pinned,
        active: index === 0,
      });
      index++;
      if (!active) await suspender?.add(id!);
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

    // Grouped from the first one, so the rest open in their place
    let groupId: number | null = null;
    for (const tab of item.tabs) {
      const opened = await openTab(tab);
      if (opened === null) continue;
      try {
        const tabIds = suspender?.currentId(opened) ?? opened;
        if (groupId === null) {
          groupId = await browser.tabs.group({ tabIds, createProperties: { windowId } });
          await browser.tabGroups.update(groupId, { title: item.title, color: item.color });
        } else {
          await browser.tabs.group({ tabIds, groupId });
        }
      } catch (err) {
        // The tab, or the whole group, was closed while the others opened
        console.log(err);
      }
    }
    if (groupId !== null && item.collapsed) {
      await browser.tabGroups.update(groupId, { collapsed: true }).catch(() => void 0);
    }
  }

  return index;
}
