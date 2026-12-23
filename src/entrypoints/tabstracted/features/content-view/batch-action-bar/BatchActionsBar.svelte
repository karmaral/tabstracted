<script lang="ts">
  import { tick } from 'svelte';
  import { fly } from 'svelte/transition';
  import { Check, EllipsisVertical, MinusSmall, Moon, XMark, SpeakerWave, SpeakerXMark } from '@steeze-ui/heroicons';
  import { Icon } from '@steeze-ui/svelte-icon';
  import type { ActionOption, MenuOption } from '$types';
  import { allWindows, currentWindowId, currentWorkspace, currentView, selectedTabs, menuState } from '$states';
  import { batchCloseTabs, batchGroupTabs, batchMoveToWindow, batchMuteTabs, batchSuspendTabs } from '$libF/middleware.svelte';
  import { sleep } from '$lib/utils';
  import { MenuTrigger } from '$features/ui/menu';

  import { tabItemOptions } from '$features/content-view/tabs';
  import { fallbackGroupTitle } from '$features/content-view/tabs/tab-group-options';

  const optionCallbacks: Record<string, () => unknown> = {
    'close': handleClose,
    'suspend': handleSuspend,
    'mute': handleMute,
    'new_group': () => handleAddToGroup(-1),
    'new_window': () => handleMoveToWindow(-1),
  };

  function withCallback(opt: MenuOption): MenuOption {
    const action = opt.id ? optionCallbacks[opt.id] : undefined;
    if (!action) return { ...opt };
    return {
      ...opt,
      callback: () => {
        menuState.closeAction();
        return action();
      },
    };
  }

  function getWindowOptions(): MenuOption[] {
    return allWindows.value
      .filter((w) => w.id !== currentWindowId.value)
      .map((w) => ({
        type: 'entry',
        id: w.id.toString(),
        label: w.title,
        callback: () => {
          menuState.closeAction();
          return handleMoveToWindow(w.id);
        },
      }));
  }

  function getGroupOptions(): MenuOption[] {
    return currentWorkspace.value.groups.map((g) => ({
      type: 'entry',
      id: g.id.toString(),
      label: g.title || fallbackGroupTitle,
      callback: () => {
        menuState.closeAction();
        return handleAddToGroup(g.id);
      },
    }));
  }

  let options: MenuOption[] = $derived.by(() => {
    return tabItemOptions
      .filter(opt => !opt.single_only)
      .map(opt => {
      const live = withCallback(opt);
      if (opt.children) {
        live.children = opt.children.map(withCallback);
        if (opt.children_source === 'window') {
          live.children.unshift(...getWindowOptions());
        }
        if (opt.children_source === 'group') {
          live.children.unshift(...getGroupOptions());
        }
      }
      const label = opt.id === 'mute' && allMuted ? 'Unmute' : opt.label;
      live.label = `${label} (${selected})`;
      return live;
    });
  });

  let selected = $derived(selectedTabs.array.length);
  let allMuted = $derived(
    currentWorkspace.value.tabs
      .filter((t) => selectedTabs.array.includes(t.id))
      .every((t) => t.muted)
  );
  let allSelected = $derived(selectedTabs.array.length === currentWorkspace.value.tabs.length);
  


  let iconSize = '1.4em';
  let ref: HTMLDivElement = $state(document.createElement('div'));

  let menuTriggerRef: HTMLButtonElement = $state(document.createElement('button'));

  const actions: ActionOption[] = $derived([
    {
      id: 'mute',
      label: allMuted ? 'Unmute' : 'Mute',
      callback: handleMute,
      iconSource: allMuted ? SpeakerWave : SpeakerXMark,
    },
    {
      id: 'suspend',
      label: 'Suspend',
      callback: handleSuspend,
      iconSource: Moon,
    },
    {
      id: 'close',
      label: 'Close',
      callback: handleClose,
      iconSource: XMark,
    },
  ]);

  function handleSelectAll() {
    if (allSelected) {
      handleClearSelection();
      return;
    }
    if (currentView.value === 'tab') {
      const allTabs = currentWorkspace.value.tabs.map((t) => t.id);
      selectedTabs.add(allTabs);
    }
  }

  function handleClearSelection() {
    if (currentView.value === 'tab') {
      selectedTabs.clear();
    }
  }

  async function handleClose() {
    if (currentView.value === 'tab') {
      await batchCloseTabs(selectedTabs.array);
    }
      await tick();
      await sleep(100); // this avoids the de-sync of items getting deselected before being cleared
      handleClearSelection();
  }

  function handleSuspend() {
    batchSuspendTabs(selectedTabs.array);
		handleClearSelection();
  }

  async function handleMoveToWindow(windowId: number) {
    const ids = selectedTabs.array;
    handleClearSelection();
    await batchMoveToWindow(ids, windowId);
  }

  function handleMute() {
    batchMuteTabs(selectedTabs.array, !allMuted);
    handleClearSelection();
  }

  async function handleAddToGroup(groupId: number) {
    const ids = selectedTabs.array;
    handleClearSelection();
    await batchGroupTabs(ids, groupId);
  }

  function deselectHandler(ev: MouseEvent) {
    if (!selected) return;
    const tgt = ev.target as Element;
    if (ref?.contains(tgt as Node)) return;
    if (menuState?.element?.contains(tgt as Node)) return;

    const { classList } = tgt;

    for (const token of classList) {
      if (['pointer-target','ignore-selection-cancel'].includes(token)) {
        return;
      }
    }

    // TODO: don't clear if clicking anywhere and menu is currently open
    handleClearSelection();
  }
  document.addEventListener('click', deselectHandler);

  function handleContextMenu(ev: MouseEvent) {
    if (!menuTriggerRef) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    menuTriggerRef.click();
  }

</script>

<div 
  class="batch-actions-bar"
  class:visible={selected}
  role="button"
  tabindex="0"
  oncontextmenu={handleContextMenu}
  bind:this={ref}
>
  <div class="selection-count">
    <button
      class="action-btn select-box"
      class:all={allSelected}
      onclick={handleSelectAll}
    >
      <Icon
        src={allSelected ? Check : MinusSmall}
        size="1em"
        stroke-width={3}
      />
      <Icon
        src={allSelected ? XMark : Check}
        size="1em"
        stroke-width={3}
        class="hover"
      />
    </button>
    <span>{selected} selected</span>
  </div>
  <div class="actions">
    {#each actions as action}
      <button class="action-btn"
        onclick={(ev) => action.callback?.(ev)}
      >
        <Icon src={action.iconSource} size={iconSize} />
      </button>
    {/each}
    <MenuTrigger
      buttonClass="action-btn"
      icon={EllipsisVertical}
      {iconSize}
      entries={options}
      bind:ref={menuTriggerRef}
    />
  </div>
</div>

<style lang="scss">
  .batch-actions-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: .6rem;
    box-shadow: 0 -0.1em 1em rgb(0 0 0 / 15%);
    background: var(--theme-color-main-bg);
    border: 1px solid gainsboro;
    min-width: var(--layout-min-item-width);
    /* width: calc(100% - var(--layout-content-view-padding) * 2 - var(--layout-main-view-gap)); */
    width: 100%;
    max-width: var(--layout-max-item-width);
    font-size: .9rem;
    user-select: none;
    position: relative;
    z-index: 8;
    visibility: hidden;

    &.visible {
      visibility: visible;
    }
    & :global(.action-btn) {
      all: unset;
      cursor: pointer;
      user-select: none;
      font-size: inherit;
      font-family: inherit;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: .3em;

      &:hover {
        background-color: rgb(0 0 0 / 5%);
      }
     }
  }

  .selection-count {
    position: relative;
    display: flex;
    align-items: center;

    span {
      padding-inline: .5em;
    }
  }

  /* This is smelly, should probably
    Refactor into multiple-case SelectBox component
    This would be useful for the TabGroup as well
  */
  .batch-actions-bar .select-box {
    border: 1px solid rgb(0 0 0 / 33%);

    :global(svg.hover) {
      display: none;
    }

    &:hover :global(svg.hover) {
      display: block;
    }

    &:hover :global(svg:first-of-type) {
      display: none;
    }
  }

  .actions {
    display: flex;
  }

</style>
