import type { GroupRenderData, TabRenderData } from '$types/render';
import { clamp } from '$lib/utils';

export type DisplayItem = TabRenderData | GroupRenderData;

export function isGroupItem(item: DisplayItem): item is GroupRenderData {
  return 'index_span' in item;
}

/** Number of browser-tab slots a display item occupies (1 for a tab, N for a group). */
export function itemSize(item: DisplayItem): number {
  return isGroupItem(item) ? item.tab_ids.length : 1;
}

/** Lowest browser-tab index a display item occupies. */
export function itemStartIndex(item: DisplayItem): number {
  return isGroupItem(item) ? item.index_span[0] : item.index;
}

/**
 * Compute the browser-tab `index` to hand to `browser.tabs.move` when a
 * top-level display item is dropped at `destIndex` in the display list.
 *
 * `root` is the top-level display list (groups + ungrouped tabs) sorted by
 * browser index, with no gaps between visible tabs. `movedId` is the dragged
 * item's id and `destIndex` is its destination position within `root` (dnd-kit's
 * optimistic `source.sortable.index`).
 *
 * `tabs.move({ index })` interprets `index` as the position in the strip *after*
 * the moved tab(s) are removed and the remaining tabs collapse. So the target is
 * simply the number of tab-slots that precede the drop position among the other
 * items, offset by the strip's baseline (the first visible browser index, which
 * is non-zero when pinned tabs are hidden from the list).
 */
export function computeReorderIndex(
  root: DisplayItem[],
  movedId: number,
  destIndex: number,
): number {
  const rest = root.filter((it) => it.id !== movedId);
  if (rest.length === 0) return 0;

  const baseline = itemStartIndex(root[0]);

  const stop = clamp(destIndex, 0, rest.length);
  let precedingSlots = 0;
  for (let i = 0; i < stop; i++) {
    precedingSlots += itemSize(rest[i]);
  }
  return baseline + precedingSlots;
}

/**
 * Last browser-index tab id an item covers, excluding `movedTabId`. A tab is
 * itself; a group is its last remaining child. Returns null when the item covers
 * only the moved tab (e.g. a group being emptied by the move), so callers can
 * skip it when looking for a real predecessor.
 */
function lastTabId(
  item: DisplayItem,
  groupChildren: Record<number, TabRenderData[]>,
  movedTabId: number,
): number | null {
  if (!isGroupItem(item)) return item.id === movedTabId ? null : item.id;
  const kids = (groupChildren[item.id] ?? []).filter((k) => k.id !== movedTabId);
  return kids.length ? kids[kids.length - 1].id : null;
}

/** Browser-ordered tab ids for the whole strip (groups expanded into their children). */
function flattenTabs(
  root: DisplayItem[],
  groupChildren: Record<number, TabRenderData[]>,
): number[] {
  const flat: number[] = [];
  for (const item of root) {
    if (isGroupItem(item)) {
      for (const k of groupChildren[item.id] ?? []) flat.push(k.id);
    } else {
      flat.push(item.id);
    }
  }
  return flat;
}

export interface TabDropTarget {
  /** Current top-level display list, browser-ordered. */
  root: DisplayItem[];
  /** group id -> its child tabs, browser-ordered. */
  groupChildren: Record<number, TabRenderData[]>;
  /** The tab being moved. */
  movedTabId: number;
  /** Destination container: 'root' or a group id. */
  destContainer: 'root' | number;
  /** Destination index within that container (dnd-kit's group-relative inner index). */
  destInner: number;
}

/**
 * The tab that should sit immediately before the moved tab in the final order,
 * or null when it lands at the very front of the strip. `destInner` counts the
 * moved tab's own slot (dnd-kit's optimistic index within the container that
 * includes the dragged item), so the predecessor is item `destInner - 1` among
 * the container's *other* tabs.
 */
function predecessorTabId(t: TabDropTarget): number | null {
  const { root, groupChildren, movedTabId, destContainer, destInner } = t;

  if (destContainer === 'root') {
    if (destInner <= 0) return null;
    // Walk back from the item before the drop slot to the nearest real tab,
    // skipping items that cover only the moved tab (an emptied origin group).
    for (let i = Math.min(destInner, root.length) - 1; i >= 0; i--) {
      const tabId = lastTabId(root[i], groupChildren, movedTabId);
      if (tabId != null) return tabId;
    }
    return null;
  }

  const kids = (groupChildren[destContainer] ?? []).filter((k) => k.id !== movedTabId);
  if (destInner > 0 && kids.length) {
    return kids[clamp(destInner, 1, kids.length) - 1].id;
  }

  // Front of the group (or an empty group): predecessor is the last real tab
  // before the group's block at the top level.
  const groupPos = root.findIndex((it) => it.id === destContainer);
  for (let i = groupPos - 1; i >= 0; i--) {
    const tabId = lastTabId(root[i], groupChildren, movedTabId);
    if (tabId != null) return tabId;
  }
  return null;
}

/**
 * Compute the browser-tab `index` for `browser.tabs.move` when a single tab is
 * dropped into `destContainer` at `destInner`. Covers every tab-level move —
 * within a group, out to root (ungroup), root into a group, and group-to-group.
 *
 * It works in `tabs.move`'s collapse space: with the moved tab removed, find the
 * tab it should land after and count from the strip baseline. Because grouping /
 * ungrouping a tab moves only that tab (all others keep their order), this index
 * stays valid across a subsequent `group`/`ungroup` call.
 */
export function computeTabDropIndex(t: TabDropTarget): number {
  if (t.root.length === 0) return 0;
  const baseline = itemStartIndex(t.root[0]);

  const flatRest = flattenTabs(t.root, t.groupChildren).filter((id) => id !== t.movedTabId);
  const predId = predecessorTabId(t);
  const insertionPos = predId == null ? 0 : flatRest.indexOf(predId) + 1;
  return baseline + insertionPos;
}

/**
 * Where to put several tabs that are dragged as one, given where the grabbed one
 * was dropped: right after the `after` tab, or first, at `start`, if it's null.
 */
export function computeSelectionDrop(t: TabDropTarget, movedIds: number[]) {
  // The grabbed tab doesn't count for `destInner` if it's still in the root list
  const root = t.root.filter((item) => item.id !== t.movedTabId);
  const target = { ...t, root };

  const flat = flattenTabs(root, t.groupChildren).filter((id) => id !== t.movedTabId);
  const predecessor = predecessorTabId(target);
  const position = predecessor === null ? 0 : flat.indexOf(predecessor) + 1;

  return {
    after: flat.slice(0, position).findLast((id) => !movedIds.includes(id)) ?? null,
    start: itemStartIndex(t.root[0]),
  };
}
