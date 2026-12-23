<script lang="ts">
  import type { MenuOption } from '$types';
  import type { WorkspaceListRenderData } from '$types/render';
  import { createDroppable } from '@dnd-kit/svelte';
  import { pointerIntersection } from '@dnd-kit/collision';
  import { CollisionPriority } from '@dnd-kit/abstract';
  import { EllipsisVertical } from '@steeze-ui/heroicons';
  import { EditableTitle } from '$features/ui';
  import { AlertDialog } from '$features/ui/dialog';
  import { MenuTrigger } from '$features/ui/menu';
  import { menuState } from '$states';
  import {
    deactivateWorkspace,
    deleteWorkspace,
    openWorkspaceNewWindow,
    renameWorkspace,
    switchToWorkspace,
  } from '$libF/middleware.svelte';
  import workspaceItemOptions from './workspace-item-options';

  interface Props {
    data: WorkspaceListRenderData;
    active?: boolean;
  };
  let {
    data,
    active = false,
  }: Props = $props();

  let title = $derived(data.title);
  let isOpen = $derived(data.window_id !== null);
  let titleRef: ReturnType<typeof EditableTitle> | undefined = $state();
  let confirmingDelete: boolean = $state(false);

  const droppable = createDroppable({
    get id() { return `workspace-${data.guid}`; },
    type: 'workspace',
    accept: ['tab', 'group'],
    get data() { return { guid: data.guid }; },
    // The tabs are already here
    get disabled() { return active; },
    // Only when the pointer is on it, and then over anything in the tab list
    collisionDetector: pointerIntersection,
    collisionPriority: CollisionPriority.Highest,
  });

  const optionCallbacks: Record<string, () => void> = {
    'switch_to': () => switchToWorkspace(data.guid),
    'open_new_window': () => openWorkspaceNewWindow(data.guid),
    'rename': () => titleRef?.edit(),
    'close': () => deactivateWorkspace(data.guid),
    'delete': () => { confirmingDelete = true; },
  };

  let options: MenuOption[] = $derived.by(() => {
    const hidden = isOpen ? ['open_new_window'] : ['switch_to', 'close'];
    if (active) hidden.push('switch_to');

    return workspaceItemOptions
      .filter((opt) => !hidden.includes(opt.id ?? ''))
      .map((opt) => ({
        ...opt,
        callback: () => {
          menuState.closeAction();
          optionCallbacks[opt.id!]?.();
        },
      }));
  });

  function handleRename(newVal: string): void {
    renameWorkspace(data.guid, newVal);
  }

</script>

<div
  class="workspace-item"
  class:active
  class:drop-target={droppable.isDropTarget}
  {@attach droppable.attach}
>
  <div class="content">
    <div class="title">
      <EditableTitle {title} renameAction={handleRename} bind:this={titleRef} />
      <span class="info">{data.tabs} tab{data.tabs === 1 ? '' : 's'}{isOpen ? ' · open' : ''}</span>
    </div>
    <MenuTrigger
      buttonClass="workspace-menu-btn btn"
      icon={EllipsisVertical}
      iconSize="1rem"
      entries={options}
    />
  </div>
</div>

<AlertDialog
  bind:open={confirmingDelete}
  title="Delete “{data.title}”?"
  confirmLabel="Delete"
  onConfirm={() => deleteWorkspace(data.guid)}
>
  Its saved tabs will be gone for good.
  {#if isOpen}The window it's in stays open.{/if}
</AlertDialog>

<style>
  .workspace-item {
    padding: 1em;
    padding-left: 2em;
    font-weight: 500;
    border-bottom: 1px solid;
  }
  .workspace-item:hover {
    background-color: rgb(255 255 255 / 15%);
  }
  .workspace-item.active {
    border-left: 1em solid white;
  }
  .workspace-item.drop-target {
    background-color: oklch(from var(--theme-color-accent) .95 .04 h);
    box-shadow: inset 0 0 0 2px var(--theme-color-accent);
  }
  .content {
    display: flex;
    align-items: center;
    gap: .5rem;
    justify-content: space-between;
    width: 100%;
  }
  .title { min-width: 0; overflow-wrap: anywhere; }
  .info { font-size: .8em; }
  .content :global(.workspace-menu-btn) {
    flex-shrink: 0;
    padding: .125rem;
  }
</style>
