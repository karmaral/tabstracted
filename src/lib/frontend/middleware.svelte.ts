import { browser } from 'wxt/browser';
import type { ExtensionActionMessage } from '$types';
import type { Notice, RenderData, TabRenderData, WindowRenderData } from '$types/render';
import {
  currentWindowId,
  allWindows,
  renderData,
  selectedTabs,
  userSettings,
  waitingMode,
  storageLoaded,
} from '$states';
import { dismissSaveError, dismissUndo, showNotice } from '$libF/notices';

// abstraction interface for dealing with background.js

function handleRenderUpdate(windowId: number, updatedRenderData: RenderData): void {
  if (windowId !== currentWindowId.value) return;

  renderData.current_workspace = updatedRenderData.current_workspace;
  renderData.workspace_list = updatedRenderData.workspace_list;
  renderData.candidates = updatedRenderData.candidates;
}

function handleWindowsRenderUpdate(data: WindowRenderData[]) {
	allWindows.value = data;
}

function handleRenderMessage(
	message: ExtensionActionMessage,
	sender: Browser.runtime.MessageSender,
	sendResponse: (response?: any) => void
) {
  switch (message.action) {
    case 'update:render':
      handleRenderUpdate(message.payload.target_window_id, message.payload.data);
      break;
		case 'update:windows':
			handleWindowsRenderUpdate(message.payload.data);
			break;
    case 'update:workspace_list':
      renderData.workspace_list = message.payload.data;
      break;
    case 'update:settings':
      userSettings.value = message.payload.data;
      // It could include tabs that are now hidden
      selectedTabs.clear();
      break;
    case 'update:notices_available':
      requestNotices();
      break;
    case 'update:notices':
      if (message.payload.target_window_id === currentWindowId.value) {
        message.payload.data.forEach((notice: Notice) => showNotice(notice, undo));
      }
      break;
    case 'update:undone':
      if (message.payload.target_window_id === currentWindowId.value) dismissUndo();
      break;
    case 'update:save_recovered':
      dismissSaveError();
      break;
    case 'set:waiting_mode':
      waitingMode.value = message.payload.state;
      break;
  }
}

export async function init() {
  browser.runtime.onMessage.addListener(handleRenderMessage);

  const window = await browser.windows.getCurrent();
  const { id } = window;
  currentWindowId.value = id as number;

  await browser.runtime.sendMessage({
    action: 'hub.storage.request_init',
		payload: {
			window_id: id,
		},
  });
}

function requestNotices() {
  browser.runtime.sendMessage({
    action: 'hub.notices.request',
    payload: {
      window_id: currentWindowId.value,
    },
  });
}

export async function refresh() {
	if (!storageLoaded.value) return;
  const id = currentWindowId.value;

  await browser.runtime.sendMessage({
    action: 'hub.render.request_update',
		payload: {
			window_id: id,
		}
  });
}


/* TABS */
export async function closeTab(tab: TabRenderData): Promise<void> {
	// if (tab.id === Tabstracted) modal: wow, really? Pool of ironic messages.
	// wow, really? 
	// Oh how the tabs have turned
	// Well this is awkward.
	// Are you sure you want to do this? 
	// Double checking. You are closing the tab-closer
  await browser.runtime.sendMessage({
    action: 'hub.tab.close',
		payload: {
			tab_id: tab.id,
		},
  });
}

export async function batchCloseTabs(ids: number[]): Promise<void> {
	await browser.runtime.sendMessage({
		action: 'hub.tab.close_batch',
		payload: {
			tab_ids: ids
		},
	});
}

export function switchToTab(tab: TabRenderData) {
	browser.runtime.sendMessage({
		action: 'hub.tab.switch_to',
		payload: {
			tab_id: tab.id,
		},
	});
}

export async function reorderTab(tabId: number, newPos: number) {
  await browser.runtime.sendMessage({
    action: 'hub.tab.reorder',
		payload: {
			tab_id: tabId,
			new_pos: newPos,
		},
  });
}

export function moveToWindow(tabId: number, windowId: number) {
	browser.runtime.sendMessage({
		action: 'hub.tab.move_to_window',
		payload: {
			tab_id: tabId,
			window_id: windowId,
		},
	});
}

export async function batchMoveToWindow(tabIds: number[], windowId: number) {
	await browser.runtime.sendMessage({
		action: 'hub.tab.move_to_window_batch',
		payload: {
			tab_ids: tabIds,
			window_id: windowId,
		},
	});
}

export function suspendTab(tabId: number) {
  browser.runtime.sendMessage({
    action: 'hub.tab.suspend',
		payload: {
			tab_id: tabId,
		},
  });
}

export async function batchSuspendTabs(ids: number[]): Promise<void> {
  await browser.runtime.sendMessage({
    action: 'hub.tab.suspend_batch',
		payload: {
			tab_ids: ids,
		},
  });
}


export async function muteTab(tabId: number, muted: boolean) {
  await browser.runtime.sendMessage({
    action: 'hub.tab.mute',
    payload: {
      tab_id: tabId,
      muted,
    },
  });
}

export async function batchMuteTabs(ids: number[], muted: boolean) {
  await browser.runtime.sendMessage({
    action: 'hub.tab.mute_batch',
    payload: {
      tab_ids: ids,
      muted,
    },
  });
}


/* GROUPS */
export async function groupTab(id: number, groupId: number) {
  await browser.runtime.sendMessage({
    action: 'hub.tab.group',
    payload: {
      tab_id: id,
      group_id: groupId,
    },
  });
}

export async function batchGroupTabs(ids: number[], groupId: number) {
  await browser.runtime.sendMessage({
    action: 'hub.tab.group_batch',
    payload: {
      tab_ids: ids,
      group_id: groupId,
    },
  });
}

export async function ungroupTab(id: number) {
  await browser.runtime.sendMessage({
    action: 'hub.tab.ungroup',
    payload: {
      tab_id: id,
    },
  });
}

export async function batchUngroupTabs(ids: number[]) {
  await browser.runtime.sendMessage({
    action: 'hub.tab.ungroup_batch',
		payload: {
			tab_ids: ids,
		},
  });
}

/** Puts the tabs together after another one, see `transfer.arrange` */
export async function arrangeTabs(
  ids: number[],
  after: number | null,
  start: number,
  groupId: number | null,
) {
  await browser.runtime.sendMessage({
    action: 'hub.tab.arrange',
    payload: {
      tab_ids: ids,
      after,
      start,
      group_id: groupId,
    },
  });
}

/** @param groupId Set when the tabs are a whole group */
export async function moveToWorkspace(guid: string, ids: number[], groupId?: number) {
  await browser.runtime.sendMessage({
    action: 'hub.tab.move_to_workspace',
    payload: {
      workspace_id: guid,
      tab_ids: ids,
      group_id: groupId,
      window_id: currentWindowId.value,
    },
  });
}

export async function moveToNewWorkspace(ids: number[], groupId?: number) {
  await browser.runtime.sendMessage({
    action: 'hub.tab.move_to_new_workspace',
    payload: {
      tab_ids: ids,
      group_id: groupId,
    },
  });
}

export async function reorderGroup(groupId: number, newPos: number) {
  await browser.runtime.sendMessage({
    action: 'hub.group.reorder',
		payload: {
			group_id: groupId,
			new_pos: newPos,
		},
  });
}

export async function renameGroup(groupId: number, title: string) {
  await browser.runtime.sendMessage({
    action: 'hub.group.rename',
    payload: {
      group_id: groupId,
      title,
    },
  });
}

export function collapseGroup(groupId: number, toggle: boolean) {
  browser.runtime.sendMessage({
    action: 'hub.group.collapse',
		payload: {
			group_id: groupId,
			toggle,
		},
  });
}


/* WORKSPACES */
export async function saveNewWorkspace(title?: string) {
  await browser.runtime.sendMessage({
    action: 'hub.workspace.save_new',
    payload: {
      window_id: currentWindowId.value,
      title,
    },
  });
}

/** Answers which saved workspace this window is, `null` for none of them. */
export async function resolveCandidates(id: string | null) {
  await browser.runtime.sendMessage({
    action: 'hub.workspace.resolve_candidates',
    payload: {
      window_id: currentWindowId.value,
      workspace_id: id,
    },
  });
}

export function newBlankWorkspace() {
	browser.runtime.sendMessage({
		action: 'hub.workspace.new_blank',
		payload: {},
	});
}

export function openWorkspace(id: string) {
	browser.runtime.sendMessage({
		action: 'hub.workspace.open',
		payload: {
			workspace_id: id,
		},
	});
}

export function openWorkspaceNewWindow(id: string) {
	browser.runtime.sendMessage({
		action: 'hub.workspace.open_new_window',
		payload: {
			workspace_id: id,
		},
	});
}

export function deleteWorkspace(id: string) {
	browser.runtime.sendMessage({
		action: 'hub.workspace.delete',
		payload: {
			workspace_id: id
		},
	});
}

/** Closes the workspace's window, it stays saved. */
export function deactivateWorkspace(id: string) {
	browser.runtime.sendMessage({
		action: 'hub.workspace.deactivate',
		payload: {
			workspace_id: id
		},
	});
}

export function renameWorkspace(id: string, newTitle: string) {
	browser.runtime.sendMessage({
		action: 'hub.workspace.rename',
		payload: {
			workspace_id: id,
			title: newTitle
		},
	});
}

export function switchToWorkspace(id: string): void {
	browser.runtime.sendMessage({
		action: 'hub.workspace.switch_to',
		payload: {
			workspace_id: id
		}
	});
}

/* MISC */
export function updateUserSettings(category: string, key: string, value: unknown) {
  browser.runtime.sendMessage({
    action: 'settings.update',
    payload: {
      category,
      key,
      value,
    },
  });
}

/** Undoes the window's last action, or a specific one. */
export function undo(id?: string) {
  browser.runtime.sendMessage({
    action: 'hub.undo',
    payload: {
      window_id: currentWindowId.value,
      undo_id: id,
    },
  });
}
