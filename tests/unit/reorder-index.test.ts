import { describe, expect, it } from 'vitest';
import {
  computeReorderIndex,
  computeSelectionDrop,
  computeTabDropIndex,
} from '../../src/entrypoints/tabstracted/features/content-view/tabs/reorder-index';
import type { GroupRenderData, TabRenderData } from '../../src/types/render';

const tab = (id: number, index: number) => ({ id, index }) as TabRenderData;
const group = (id: number, tabs: TabRenderData[]) => ({
  id,
  tab_ids: tabs.map((t) => t.id),
  index_span: [tabs[0].index, tabs.at(-1)!.index],
}) as GroupRenderData;

// Strip: 1 [2 3 4] 5 6, where 100 is the group
const children = [tab(2, 1), tab(3, 2), tab(4, 3)];
const root = [tab(1, 0), group(100, children), tab(5, 4), tab(6, 5)];
const groupChildren = { 100: children };

/** What the browser does with the index: the tab is removed first, then inserted. */
function move(strip: number[], ids: number[], index: number) {
  const rest = strip.filter((id) => !ids.includes(id));
  return [...rest.slice(0, index), ...ids, ...rest.slice(index)];
}
const strip = [1, 2, 3, 4, 5, 6];

describe('computeReorderIndex', () => {
  it('moves a tab past a whole group', () => {
    expect(move(strip, [1], computeReorderIndex(root, 1, 1))).toEqual([2, 3, 4, 1, 5, 6]);
  });

  it('moves a tab to the top and to the bottom', () => {
    expect(move(strip, [6], computeReorderIndex(root, 6, 0))).toEqual([6, 1, 2, 3, 4, 5]);
    expect(move(strip, [1], computeReorderIndex(root, 1, 3))).toEqual([2, 3, 4, 5, 6, 1]);
  });

  it('moves a group as a block', () => {
    expect(move(strip, [2, 3, 4], computeReorderIndex(root, 100, 2))).toEqual([1, 5, 2, 3, 4, 6]);
  });

  it('counts from the first visible tab, when pinned ones are hidden', () => {
    const shifted = [tab(1, 2), tab(5, 3), tab(6, 4)];
    expect(computeReorderIndex(shifted, 6, 0)).toBe(2);
  });
});

describe('computeTabDropIndex', () => {
  const drop = (movedTabId: number, destContainer: 'root' | number, destInner: number) => (
    move(strip, [movedTabId], computeTabDropIndex({
      root, groupChildren, movedTabId, destContainer, destInner,
    }))
  );

  it('reorders inside a group', () => {
    expect(drop(2, 100, 2)).toEqual([1, 3, 4, 2, 5, 6]);
    expect(drop(4, 100, 0)).toEqual([1, 4, 2, 3, 5, 6]);
  });

  it('takes a tab into a group', () => {
    expect(drop(6, 100, 1)).toEqual([1, 2, 6, 3, 4, 5]);
    expect(drop(1, 100, 0)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('takes a tab out of a group', () => {
    expect(drop(3, 'root', 0)).toEqual([3, 1, 2, 4, 5, 6]);
    expect(drop(3, 'root', 2)).toEqual([1, 2, 4, 3, 5, 6]);
  });

  it('skips a group that the move leaves empty', () => {
    const single = [tab(2, 1)];
    const index = computeTabDropIndex({
      root: [tab(1, 0), group(100, single), tab(5, 2)],
      groupChildren: { 100: single },
      movedTabId: 2,
      destContainer: 'root',
      destInner: 2,
    });
    expect(move([1, 2, 5], [2], index)).toEqual([1, 2, 5]);
  });
});

describe('computeSelectionDrop', () => {
  const drop = (movedTabId: number, movedIds: number[], destContainer: 'root' | number, destInner: number) => (
    computeSelectionDrop({ root, groupChildren, movedTabId, destContainer, destInner }, movedIds)
  );

  it('goes after the tab above the grabbed one', () => {
    expect(drop(1, [1, 6], 'root', 2).after).toBe(5);
    expect(drop(5, [5, 6], 'root', 1).after).toBe(1);
  });

  it('skips tabs that are being moved too', () => {
    // 6 lands after 5, which moves along
    expect(drop(6, [5, 6], 'root', 3).after).toBe(4);
    expect(drop(2, [2, 3], 100, 2).after).toBe(4);
  });

  it('goes first when nothing is above', () => {
    expect(drop(6, [5, 6], 'root', 0)).toEqual({ after: null, start: 0 });
    expect(drop(5, [1, 5], 'root', 1).after).toBeNull();
  });

  it('starts after hidden pinned tabs', () => {
    const shifted = [tab(1, 2), tab(5, 3)];
    expect(computeSelectionDrop({
      root: shifted, groupChildren: {}, movedTabId: 5, destContainer: 'root', destInner: 0,
    }, [5])).toEqual({ after: null, start: 2 });
  });
});
