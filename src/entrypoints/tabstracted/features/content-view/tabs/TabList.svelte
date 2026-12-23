<script lang="ts">
  import './tabs.scss';
  import { menuState } from '$states';
  import type { GroupRenderData, TabRenderData } from '$types/render';
  import { renderListState } from './states.svelte';
  import { reorderTab, reorderGroup, groupTab, ungroupTab } from '$libF/middleware.svelte';
  import { TabItem, TabGroup } from '.';
  import TabPreview from './TabPreview.svelte';
  import DragSelect from './DragSelect.svelte';
  import type { ComponentProps } from 'svelte';
  import { DragDropProvider, DragOverlay }  from '@dnd-kit/svelte';
  import { RestrictToWindow } from '@dnd-kit/dom/modifiers';
  import { Droppable, sensors, nestedListCollision } from '$features/ui/sortable';
  import { isSortable } from '@dnd-kit/svelte/sortable';
  import { computeReorderIndex, computeTabDropIndex } from './reorder-index';
  import { sleep } from '$lib/utils';

  type DragDropProviderProps = ComponentProps<typeof DragDropProvider>;

  // Must match the DragOverlay `dropAnimation` duration below. The render list is
  // held frozen until the drop animation finishes; resyncing mid-animation would
  // destroy/recreate the element dnd-kit is still animating, orphaning a stuck
  // placeholder (ghost).
  const DROP_ANIMATION_MS = 250;

  interface Props {
    tabs: TabRenderData[];
    groups: GroupRenderData[];
  };
  let {
    tabs,
    groups,
  }: Props = $props();

  let ungroupedTabs = $derived.by(() => {
    return tabs.filter((t) => t.group_id === -1);
  });

  // let renderList: (TabRenderData | GroupRenderData)[] = $state([]);
  // let pauseRenderListSync: boolean = $state(false);

  let listRef: HTMLUListElement = $state(document.createElement('ul'));

  let activeSortableItem: TabRenderData | GroupRenderData | null = $state(null);
  let activeInnerGroupSorting: number = $state(0);

  // Bumping this key remounts the item list, tearing down any DOM node dnd-kit
  // relocated across containers and committed (an orphan Svelte's keyed {#each}
  // can't reconcile). Requested after a cross-container drop, applied on the next
  // resync so the rebuild renders authoritative backend data.
  let listVersion: number = $state(0);
  let remountAfterSync = false;

  function updateRenderList() {
    const newList = [...groups, ...ungroupedTabs].sort((a, b) => {
      const aIdx = 'index_span' in a ? a.index_span[0] : a.index;
      const bIdx = 'index_span' in b ? b.index_span[0] : b.index;
      return aIdx - bIdx;
    });

    renderListState.root = newList;

    const groupRenderLists: Record<number, TabRenderData[]> = {};
    groups.forEach(group => {
      groupRenderLists[group.id] = tabs.filter(tab => tab.group_id === group.id);
    });
    renderListState.groups = groupRenderLists;

    if (remountAfterSync) {
      remountAfterSync = false;
      listVersion++;
    }
  }

  function maybeRefreshRenderList() {
    if (renderListState.pauseDataSync) {
      requestAnimationFrame(maybeRefreshRenderList);
    } else {
      updateRenderList();
    }
  }

  $effect(() => {
    if (tabs) {
      maybeRefreshRenderList();
    }
  });


  const handleDragStart: DragDropProviderProps['onDragStart'] = (ev) => {
    menuState?.closeAction();
    renderListState.dragging = true;
    activeSortableItem = renderListState.root.find(item => item.id === ev.operation.source?.id) || null;
  }

  const handleDragEnd: DragDropProviderProps['onDragEnd'] = async (ev) => {
    renderListState.dragging = false;
    const source = ev.operation.source;
    if (!isSortable(source)) return;

    const { initialGroup, group, initialIndex, index } = source.sortable;

    // Nothing changed
    if (initialGroup === group && initialIndex === index) return;

    const id = source.id as number;
    const fromRoot = initialGroup === 'root';
    const toRoot = group === 'root';

    // Resolve the backend operation from the CURRENT (pre-move) render state.
    // The target browser index is expressed relative to the other tabs, so it
    // stays valid across a subsequent group/ungroup call (those move only the
    // dragged tab).
    let persist: () => Promise<void>;
    if (fromRoot && toRoot) {
      const targetIndex = computeReorderIndex(renderListState.root, id, index);
      persist = source.type === 'group'
        ? () => reorderGroup(id, targetIndex)
        : () => reorderTab(id, targetIndex);
    } else {
      // Cross-container: dnd-kit relocates and commits the element into the
      // target container's DOM; remount the list on resync to drop that orphan.
      remountAfterSync = true;
      const destContainer = toRoot ? 'root' : parseGroupId(group);
      const targetIndex = computeTabDropIndex({
        root: renderListState.root,
        groupChildren: renderListState.groups,
        movedTabId: id,
        destContainer,
        destInner: index,
      });
      persist = async () => {
        if (!fromRoot && toRoot) {
          await ungroupTab(id);
        } else if (destContainer !== initialGroupId(initialGroup)) {
          await groupTab(id, destContainer as number);
        }
        await reorderTab(id, targetIndex);
      };
    }

    renderListState.pauseDataSync = true;
    try {
      await persist();
    } finally {
      // Keep the list frozen until the drop animation settles, then resync from
      // the backend echo — resyncing mid-animation orphans a ghost placeholder.
      await sleep(DROP_ANIMATION_MS);
      renderListState.pauseDataSync = false;
    }
  }

  /** 'group-44' -> 44, 'root' -> 'root' */
  function initialGroupId(sortableGroup: string | number | undefined): 'root' | number {
    return sortableGroup === 'root' ? 'root' : parseGroupId(sortableGroup);
  }

  /** 'group-44' -> 44 */
  function parseGroupId(sortableGroup: string | number | undefined): number {
    return Number(String(sortableGroup).replace('group-', ''));
  }

</script>

<DragDropProvider
  {sensors}
  modifiers={[RestrictToWindow]}
  onDragStart={handleDragStart}
  onDragEnd={handleDragEnd}
>
  {#key listVersion}
    <Droppable
      id="root"
      class="root sortable-list"
      tag="ul"
      collisionDetector={nestedListCollision}
    >
      {#each renderListState.root as item, index (item.id)}
        {#if 'url' in item}
          <TabItem
            data={item}
            sortableIndex={index}
          />
        {:else}
          {@const childrenData = renderListState.groups[item.id] ?? []}
          <TabGroup
            data={item}
            sortableIndex={index}
            {childrenData}
            sortableDisabled={activeInnerGroupSorting === item.id}
          />
        {/if}
      {/each}
    </Droppable>
  {/key}

  <DragOverlay
    dropAnimation={{ duration: 250 }}
  >
    {#snippet children(source)}
      {#if source.type === 'tab'}
        {@const itemData = tabs.find(t => t.id === source.id)!}
        <TabItem 
          data={itemData} 
          sortableIndex={0}
          isPickedUp
          isDropping={source.status === 'dropping'}
        />
      {:else}
        {@const itemData = groups.find(g => g.id === source.id)!}
        {@const childrenData = $state.snapshot(tabs.filter(t => t.group_id === activeSortableItem?.id))}
        <TabGroup
          data={itemData} 
          sortableIndex={0}
          isPickedUp
          isDropping={source.status === 'dropping'}
          {childrenData} 
        />
      {/if}
    {/snippet}
  </DragOverlay>

</DragDropProvider>

<TabPreview />
<DragSelect />

<style>
  :global(.sortable-list) {
    display: flex;
    flex-direction: column;
    margin-block: 0;
    padding-inline: 0;
    width: 100%;
    min-width: var(--layout-min-item-width);
    max-width: var(--layout-max-item-width);
    position: relative;
  }
  :global(ul.picked-up-wrapper) {
    padding: unset;
    margin: unset;
    box-shadow: 0 .75rem 2rem -.75rem hsl(0 0% 0% / .25);
  }
</style>
