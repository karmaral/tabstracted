<script lang="ts">
  import type { TabRenderData } from '$types/render';
  import type { MenuOption } from '$types';
  import { selectedTabs, allWindows, currentWorkspace, menuState, userSettings } from '$states';
  import { closeTab, switchToTab, moveToWindow, suspendTab, muteTab, groupTab } from '$libF/middleware.svelte';
  import { ellipsis } from '$libF/utils';
  import { Item } from '$features/content-view';
  import { renderListState } from './states.svelte';
  // import { dropAnimation } from '$features/ui/sortable';
  import { Checkbox } from '$features/ui'

  import { XMark } from '@steeze-ui/heroicons';
  import tabItemOptions from './tab-item-options';
  import { fallbackGroupTitle } from './tab-group-options';

  const fallbackSvg = `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="#aeaeae" >
    <path fill-rule="evenodd" d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-1.5 0a6.5 6.5 0 1 1-11-4.69v.447a3.5 3.5 0 0 0 1.025 2.475L8.293 10 8 10.293a1 1 0 0 0 0 1.414l1.06 1.06a1.5 1.5 0 0 1 .44 1.061v.363a1 1 0 0 0 .553.894l.276.139a1 1 0 0 0 1.342-.448l1.454-2.908a1.5 1.5 0 0 0-.281-1.731l-.772-.772a1 1 0 0 0-1.023-.242l-.384.128a.5.5 0 0 1-.606-.25l-.296-.592a.481.481 0 0 1 .646-.646l.262.131a1 1 0 0 0 .447.106h.188a1 1 0 0 0 .949-1.316l-.068-.204a.5.5 0 0 1 .149-.538l1.44-1.234A6.492 6.492 0 0 1 16.5 10Z" clip-rule="evenodd" />
  </svg>
  `;
  const fallbackSrcSVG = `data:image/svg+xml;utf8,${encodeURIComponent(fallbackSvg)}`;


  interface Props {
    data: TabRenderData;
    sortableIndex: number;
    sortableGroup?: string;
    sortableDisabled?: boolean;
    isPickedUp?: boolean;
    isDropping?: boolean;
  };
  let {
    data,
    sortableIndex,
    sortableGroup = 'root',
    sortableDisabled = false,
    isPickedUp = false,
    isDropping = false,
  }: Props = $props();

  let id = $derived(data.id);
  let suspended = $derived(data.suspended);
  let index = $derived(data.index);
  let title = $derived(data.title);
  let src = $derived(`${data.favicon_url || ''}`);

  let selected =  $derived(selectedTabs.array.includes(id));
  /** Goes along with another tab that's being dragged */
  let companion = $derived(
    !isPickedUp && renderListState.dragging
    && renderListState.draggedIds.length > 1 && renderListState.draggedIds.includes(id)
  );
  let tabStates: Record<string, boolean> = $derived({ selected, suspended, companion });

  let classes = $derived.by(() => {
    const keys = Object.keys(tabStates);
    return keys.filter((cl: string) => tabStates[cl]).join(' ');
  });

  let options: MenuOption[] = $derived.by(syncOptions);

  const isRoot = $derived(data.group_id === -1);
  const accept: [string, ...string[]] = $derived.by(() => {
    if (isRoot) {
      return ['tab', 'group'];
    }
    return ['tab'];

  });


  const actions = [
    {
      id: 'close',
      label: 'Close',
      callback: handleClose,
      iconSource: XMark,
    }
  ];


  const optionCallbacks: Record<string, (...args: any[]) => unknown> = {
    'add_to_group': (groupId: number) => handleAddToGroup(groupId),
    'new_group': () => handleAddToGroup(-1),
    'move_to_window': (windowId: number) => handleMoveToWindow(windowId),
    'new_window': () => handleMoveToWindow(-1),
    'close': handleClose,
    'suspend': handleSuspend,
    'mute': handleMute,
    'copy_link': handleCopyLink,
  };

  /** Live targets (windows or groups) for the submenus, minus the one this tab is already in. */
  function getTargets(source: MenuOption['children_source']) {
    if (source === 'window') {
      return allWindows.value.filter((w) => w.id !== data.window_id);
    }
    if (source === 'group') {
      return currentWorkspace.value.groups
        .filter((g) => g.id !== data.group_id)
        .map((g) => ({ id: g.id, title: g.title || fallbackGroupTitle }));
    }
    return null;
  }

  function syncOptions() {
    const syncedOptions = tabItemOptions.map((obj) => ({...obj }));

    syncedOptions.forEach((opt, i) => {
      const optId = opt.id as string;
      const targets = getTargets(opt.children_source);
      if (targets) {
        opt.children = targets.map((w) => {
          const optionCallback = optionCallbacks.hasOwnProperty(optId) ? optionCallbacks[optId] : undefined;
          const result: MenuOption = {
            type: 'entry',
            id: w.id.toString(),
            label: w.title,
            callback: () => optionCallback?.(w.id),
          };
          return result;
        });

        
        if (tabItemOptions[i].children) {
          const initial: MenuOption[] = tabItemOptions[i].children.map((initialOpt) => {
            const initialOptId = initialOpt.id as string;
            const optionCallback = optionCallbacks.hasOwnProperty(initialOptId) ? optionCallbacks[initialOptId] : undefined;
            if (optionCallback) {
              return {
                ...initialOpt,
                callback: () => optionCallback(),
              };
            }
            return { ...initialOpt };
          });

          opt.children.push(...initial);
        }
      }

      if (!opt.children?.length) {
        const optionCallback = optionCallbacks.hasOwnProperty(optId) ? optionCallbacks[optId] : undefined;
        if (optionCallback) {
          opt.callback = optionCallback;
        }
      }

      if (opt.id === 'mute' && data.muted) {
        opt.label = 'Unmute';
      }

      if (opt.id === 'suspend') {
        if (tabStates.suspended)
          opt.disabled = true;
      }
    });
    return syncedOptions;
  }

  async function handleClose() {
    // TODO: Add pause render sync + interface with sortable

    renderListState.pauseDataSync = true;

    // update visually
    const list = isRoot ? renderListState.root : renderListState.groups[data.group_id];
    const index = list?.findIndex(item => item.id === id) ?? -1;
    if (index !== -1) list.splice(index, 1);

    closeTab(data);

    if (selected) {
      selectedTabs.remove(id);
    }
    menuState?.closeAction();

    // wait for animation before resync
    // await sleep(dropAnimation.duration!);
    renderListState.pauseDataSync = false;
  }

  function handleSuspend() {
    suspendTab(id);
    menuState?.closeAction();
  }

  function handleMute() {
    muteTab(id, !data.muted);
    menuState?.closeAction();
  }

  function handleCopyLink() {
    navigator.clipboard.writeText(data.url);
    menuState?.closeAction();
  }

  function handleAddToGroup(groupId: number) {
    groupTab(id, groupId);
    menuState?.closeAction();
  }

  function handleSwitchTo(ev: MouseEvent) {
    // const item = document.querySelector(`li.item[data-id="${id}"]`);
    // if (item && item.classList.contains('muuri-item-releasing')) return;
    switchToTab({...data, id});
    ev.stopPropagation();
  }

  function handleSelect() {
    selectedTabs.toggle(id);
  }

  function handleAuxClick(ev: MouseEvent) {
    handleClose();
  }

  function handleMoveToWindow(windowId: number) {
    moveToWindow(id, windowId);
    menuState?.closeAction();
  }
</script>

<Item
  {id}
  {sortableIndex}
  type="tab"
  sortableAccepts={accept}
  {sortableDisabled}
  {sortableGroup}
  {isPickedUp}
  {isDropping}
  classList={['tab-item', classes]}
  {options}
  {actions}
  onClick={handleSelect}
  onAuxClick={handleAuxClick}
>
  <Checkbox {selected} onSelect={handleSelect} draggable={true} />
  <img class="tab-icon" src={src || fallbackSrcSVG} alt="">
  {#if userSettings.value.debug.show_ids}
    <span class="debug-label pointer-target">[{data.index}]</span>
  {/if}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div 
    class="tab-title tab-switch-to ui-btn"
    onclick={handleSwitchTo}
    role="button"
    tabindex="0"
  >
    {title}
  </div>
</Item>
