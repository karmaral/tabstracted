<script lang="ts">
  import './tabs.scss';
  import type { GroupRenderData, TabRenderData } from '$types/render';
  import { renderListState } from './states.svelte';
  import { TabItem, TabGroup } from '.';
  import TabPreview from './TabPreview.svelte';
  import DragSelect from './DragSelect.svelte';
  import { Droppable, nestedListCollision } from '$features/ui/sortable';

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

  // Bumping this key remounts the item list, tearing down any DOM node dnd-kit
  // relocated across containers and committed (an orphan Svelte's keyed {#each}
  // can't reconcile). Requested through `remountAfterSync`, and applied on the
  // next resync so the rebuild renders authoritative backend data.
  let listVersion: number = $state(0);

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

    if (renderListState.remountAfterSync) {
      renderListState.remountAfterSync = false;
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
</script>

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
        <TabGroup
          data={item}
          sortableIndex={index}
          childrenData={renderListState.groups[item.id] ?? []}
        />
      {/if}
    {/each}
  </Droppable>
{/key}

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
