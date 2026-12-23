<script lang="ts">
  import type { ComponentProps, Snippet } from 'svelte';
  import { DragDropProvider, DragOverlay } from '@dnd-kit/svelte';
  import { isSortable } from '@dnd-kit/svelte/sortable';
  import { RestrictToWindow } from '@dnd-kit/dom/modifiers';
  import { currentWorkspace, menuState, selectedTabs } from '$states';
  import {
    arrangeTabs,
    groupTab,
    moveToNewWorkspace,
    moveToWorkspace,
    reorderGroup,
    reorderTab,
    ungroupTab,
  } from '$libF/middleware.svelte';
  import { sleep } from '$lib/utils';
  import { sensors } from '$features/ui/sortable';
  import { TabItem, TabGroup } from '$features/content-view/tabs';
  import { renderListState } from '$features/content-view/tabs/states.svelte';
  import {
    computeReorderIndex,
    computeSelectionDrop,
    computeTabDropIndex,
  } from '$features/content-view/tabs/reorder-index';
  import DragCard from './DragCard.svelte';

  /**
   * Everything a tab or group can be dragged to: the tab list, and the
   * workspaces in the sidebar. See docs/drag-and-drop.md
   */

  type DragDropProviderProps = ComponentProps<typeof DragDropProvider>;

  // Must match the DragOverlay `dropAnimation` duration below. The render list is
  // held frozen until the drop animation finishes; resyncing mid-animation would
  // destroy/recreate the element dnd-kit is still animating, orphaning a stuck
  // placeholder (ghost).
  const DROP_ANIMATION_MS = 250;

  interface Props {
    children: Snippet;
  };
  let { children }: Props = $props();

  let tabs = $derived(currentWorkspace.value.tabs ?? []);
  let groups = $derived(currentWorkspace.value.groups ?? []);

  /** Over the sidebar the row would cover the workspaces, so a small card replaces it. */
  let pointer: { x: number; y: number } | null = $state(null);
  let isOverSidebar: boolean = $state(false);
  /** Dropped on a workspace: the row must not fly back to the list. */
  let isGone: boolean = $state(false);

  function handlePointerMove(ev: PointerEvent) {
    if (!renderListState.dragging) return;
    pointer = { x: ev.clientX, y: ev.clientY };
    const sidebar = document.querySelector('.sidebar')?.getBoundingClientRect();
    isOverSidebar = Boolean(sidebar && ev.clientX < sidebar.right);
  }

  const handleDragStart: DragDropProviderProps['onDragStart'] = (ev) => {
    const source = ev.operation.source;
    if (!source) return;
    menuState?.closeAction();
    isGone = false;
    isOverSidebar = false;

    const id = source.id as number;
    if (source.type === 'group') {
      renderListState.draggedIds = tabs.filter((t) => t.group_id === id).map((t) => t.id);
    } else {
      // Grabbing a selected tab takes the whole selection
      const selection = selectedTabs.array;
      renderListState.draggedIds = selection.includes(id)
        ? tabs.filter((t) => selection.includes(t.id)).map((t) => t.id)
        : [id];
    }
    renderListState.dragging = true;
  }

  const handleDragEnd: DragDropProviderProps['onDragEnd'] = async (ev) => {
    const draggedIds = $state.snapshot(renderListState.draggedIds);
    renderListState.dragging = false;

    const { source, target } = ev.operation;
    // When it's canceled dnd-kit puts everything back by itself
    if (ev.canceled || !isSortable(source)) return;

    const id = source.id as number;
    const isGroup = source.type === 'group';

    if (target?.type === 'workspace' || target?.type === 'new-workspace') {
      isGone = true;
      const groupId = isGroup ? id : undefined;
      const guid = target.data.guid as string | undefined;
      selectedTabs.clear();
      await persist(true, () => (
        guid ? moveToWorkspace(guid, draggedIds, groupId) : moveToNewWorkspace(draggedIds, groupId)
      ));
      return;
    }

    const { initialGroup, group, initialIndex, index } = source.sortable;
    // Nothing changed
    if (initialGroup === group && initialIndex === index) return;

    // Resolve the backend operation from the CURRENT (pre-move) render state.
    // The target browser index is expressed relative to the other tabs, so it
    // stays valid across a subsequent group/ungroup call (those move only the
    // dragged tab).
    const { root, groups: groupChildren } = renderListState;
    const fromRoot = initialGroup === 'root';
    const toRoot = group === 'root';
    const destContainer = toRoot ? 'root' : parseGroupId(group);

    if (!isGroup && draggedIds.length > 1) {
      // Pinned tabs can't be mixed with the others
      const isPinned = tabs.find((t) => t.id === id)?.pinned;
      const movedIds = draggedIds.filter((i) => tabs.find((t) => t.id === i)?.pinned === isPinned);
      const { after, start } = computeSelectionDrop({
        root, groupChildren, movedTabId: id, destContainer, destInner: index,
      }, movedIds);
      await persist(true, () => (
        arrangeTabs(movedIds, after, start, destContainer === 'root' ? null : destContainer)
      ));
      return;
    }

    if (fromRoot && toRoot) {
      const targetIndex = computeReorderIndex(root, id, index);
      await persist(false, () => (
        isGroup ? reorderGroup(id, targetIndex) : reorderTab(id, targetIndex)
      ));
      return;
    }

    const targetIndex = computeTabDropIndex({
      root, groupChildren, movedTabId: id, destContainer, destInner: index,
    });
    await persist(true, async () => {
      if (!fromRoot && toRoot) {
        await ungroupTab(id);
      } else if (group !== initialGroup) {
        await groupTab(id, destContainer as number);
      }
      await reorderTab(id, targetIndex);
    });
  }

  /**
   * @param remount dnd-kit moves the dragged element between containers. When it
   * doesn't stay where it was, the list is rebuilt on the next sync to drop it.
   */
  async function persist(remount: boolean, action: () => Promise<void>) {
    if (remount) renderListState.remountAfterSync = true;
    renderListState.pauseDataSync = true;
    try {
      await action();
    } finally {
      // Keep the list frozen until the drop animation settles, then resync from
      // the backend echo — resyncing mid-animation orphans a ghost placeholder.
      await sleep(DROP_ANIMATION_MS);
      renderListState.pauseDataSync = false;
    }
  }

  /** 'group-44' -> 44 */
  function parseGroupId(sortableGroup: string | number | undefined): number {
    return Number(String(sortableGroup).replace('group-', ''));
  }
</script>

<svelte:window onpointermovecapture={handlePointerMove} />

<DragDropProvider
  {sensors}
  modifiers={[RestrictToWindow]}
  onDragStart={handleDragStart}
  onDragEnd={handleDragEnd}
>
  {@render children()}

  <DragOverlay dropAnimation={{ duration: DROP_ANIMATION_MS }}>
    {#snippet children(source)}
      {@const amount = renderListState.draggedIds.length}
      <div class="dragged" class:hidden={isGone || (isOverSidebar && renderListState.dragging)}>
        {#if source.type === 'tab'}
          {@const itemData = tabs.find((t) => t.id === source.id)}
          {#if itemData}
            <div class:stack={amount > 1}>
              <TabItem
                data={itemData}
                sortableIndex={0}
                isPickedUp
                isDropping={source.status === 'dropping'}
              />
            </div>
            {#if amount > 1}
              <span class="amount">{amount} tabs</span>
            {/if}
          {/if}
        {:else}
          {@const itemData = groups.find((g) => g.id === source.id)}
          {#if itemData}
            <TabGroup
              data={itemData}
              sortableIndex={0}
              isPickedUp
              isDropping={source.status === 'dropping'}
              childrenData={$state.snapshot(tabs.filter((t) => t.group_id === source.id))}
            />
          {/if}
        {/if}
      </div>
    {/snippet}
  </DragOverlay>
</DragDropProvider>

{#if renderListState.dragging && isOverSidebar && pointer}
  <DragCard {...pointer} amount={renderListState.draggedIds.length} />
{/if}

<style>
  .dragged {
    position: relative;
  }
  .hidden {
    visibility: hidden;
  }
  .hidden :global(*) {
    visibility: hidden;
  }
  /* The rest of the selection, under the tab that was grabbed */
  .stack {
    box-shadow:
      5px 5px 0 -1px var(--theme-color-main-bg),
      5px 5px 0 0 hsl(0 0% 0% / .2),
      10px 10px 0 -1px var(--theme-color-main-bg),
      10px 10px 0 0 hsl(0 0% 0% / .15);
  }
  .amount {
    position: absolute;
    top: -.6rem;
    right: -.6rem;
    z-index: 2;
    padding: .15rem .5rem;
    border-radius: 1rem;
    font-size: .75rem;
    color: white;
    background: rgb(0 120 200);
  }
</style>
