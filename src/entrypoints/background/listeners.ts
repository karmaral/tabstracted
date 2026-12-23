import previews from './modules/previews';
import registry from './modules/registry';
import settingsModule from './modules/settings';
import renderModule from './modules/render';
import tabsModule from './modules/tabs';
import transfer from './modules/transfer';
import undo from './modules/undo';
import tabstracted from './tabstracted';
import { createHubTab } from '$libB/utils';

async function closeTabs(ids: number[]) {
  const closed = await undo.recordClosing(ids);
  await browser.tabs.remove(ids);
  if (closed) renderModule.showNow({ type: 'tabs_closed', ...closed });
}

async function onActionClicked() {
  try {
    await createHubTab();
  } catch (e) {
    console.log('Error: ', e);
  }
}

async function onTabUpdated(tabId: number, changeInfo: Browser.tabs.OnUpdatedInfo, tab: Browser.tabs.Tab) {
  if (changeInfo.status === 'loading') return;

  registry.scheduleSync(tab.windowId);
  renderModule.updateRenderData(tab.windowId);
  // TODO: the skeleton loading could be called from here

  // Windows are labelled after their active tab
  if (tab.active) {
    if (changeInfo.status === 'complete') previews.scheduleCapture(tab.windowId);
    renderModule.updateWindowsRenderData();
  }
}

function onTabActivated(activeInfo: { tabId: number; windowId: number }) {
  previews.scheduleCapture(activeInfo.windowId);
  renderModule.updateWindowsRenderData();
}

function onTabCreated(tab: Browser.tabs.Tab) {
  registry.tabOpened(tab.windowId);
}

function onTabMoved(tabId: number, moveInfo: Browser.tabs.OnMovedInfo) {
  registry.scheduleSync(moveInfo.windowId);
  renderModule.updateRenderData(moveInfo.windowId);
}

function onTabDetached(tabId: number, detachInfo: Browser.tabs.OnDetachedInfo) {
  registry.scheduleSync(detachInfo.oldWindowId);
  renderModule.updateRenderData(detachInfo.oldWindowId);
}

function onTabAttached(tabId: number, attachInfo: Browser.tabs.OnAttachedInfo) {
  registry.scheduleSync(attachInfo.newWindowId);
  renderModule.updateRenderData(attachInfo.newWindowId);
}

function onTabRemoved(tabId: number, removeInfo: Browser.tabs.OnRemovedInfo) {
  previews.schedulePrune();
  if (removeInfo.isWindowClosing) {
    registry.windowClosing(removeInfo.windowId);
    return;
  }
  registry.scheduleSync(removeInfo.windowId);
  renderModule.updateRenderData(removeInfo.windowId);
}

function onGroupUpdated(group: Browser.tabGroups.TabGroup) {
  registry.scheduleSync(group.windowId);
  renderModule.updateRenderData(group.windowId);
}

function onWindowCreated(window: Browser.windows.Window) {
  registry.windowOpened(window.id!);
  renderModule.updateWindowsRenderData();
  return;
}

function onWindowRemoved(windowId: number) {
  registry.windowClosed(windowId);
  undo.forgetWindow(windowId);
  renderModule.updateWindowsRenderData();
  return;
}


async function onStorageChanged(
  changes: { [key: string]: Browser.storage.StorageChange },
  namespace: 'sync' | 'local' | 'managed' | 'session'
) {
  if (namespace === 'local') {
    return;
  }
}

async function onMessage(message: any, sender: Browser.runtime.MessageSender, sendResponse: (response?: any) => void) {
  let response: unknown;
  const { payload, action } = message;
  switch (action) {
    case 'hub.tab.close':
      await closeTabs([payload.tab_id]);
      break;
    case 'hub.tab.close_batch':
      await closeTabs(payload.tab_ids);
      response = true;
      break;
    case 'hub.tab.switch_to':
      browser.tabs.update(payload.tab_id, { active: true });
      break;
    case 'hub.tab.reorder':
      await browser.tabs.move(payload.tab_id, { index: payload.new_pos });
      response = true;
      break;
    case 'hub.tab.reorder_batch':
      await browser.tabs.move(payload.tab_ids, { index: payload.new_pos });
      response = true;
      break;
    case 'hub.tab.arrange':
      await transfer.arrange(payload.tab_ids, payload.after, payload.start, payload.group_id);
      response = true;
      break;
    case 'hub.tab.move_to_workspace': {
      await registry.ready();
      const { workspace_id: guid, window_id: windowId } = payload;
      const amount = await transfer.toWorkspace(guid, payload.tab_ids, payload.group_id);
      const title = registry.list().find((w) => w.guid === guid)?.title;
      if (amount && title) {
        renderModule.showNow({ type: 'tabs_moved', window_id: windowId, title, amount });
      }
      response = true;
      break;
    }
    case 'hub.tab.move_to_new_workspace':
      await registry.ready();
      await transfer.toNewWorkspace(payload.tab_ids, payload.group_id);
      response = true;
      break;
    case 'hub.tab.move_to_window':
      tabsModule.moveToWindow(payload.tab_id, payload.window_id);
      break;
    case 'hub.tab.move_to_window_batch':
      await tabsModule.moveToWindow(payload.tab_ids, payload.window_id);
      response = true;
      break;
    case 'hub.tab.suspend':
      tabsModule.suspend(payload.tab_id);
      break;
    case 'hub.tab.suspend_batch':
      await tabsModule.suspend(payload.tab_ids);
      response = true;
      break;
    case 'hub.tab.mute':
      await tabsModule.mute(payload.tab_id, payload.muted);
      response = true;
      break;
    case 'hub.tab.mute_batch':
      await tabsModule.mute(payload.tab_ids, payload.muted);
      response = true;
      break;
    case 'hub.tab.group':
      await tabsModule.group(payload.group_id, payload.tab_id);
      response = true;
      break;
    case 'hub.tab.group_batch':
      await tabsModule.group(payload.group_id, payload.tab_ids);
      response = true;
      break;
    case 'hub.tab.ungroup':
      await browser.tabs.ungroup(payload.tab_id);
      response = true;
      break;
    case 'hub.tab.ungroup_batch':
      await browser.tabs.ungroup(payload.tab_ids);
      response = true;
      break;
    case 'hub.group.reorder':
      await tabsModule.reorderGroup(payload.group_id, payload.new_pos)
      response = true;
      break;
    case 'hub.group.rename':
      await tabsModule.renameGroup(payload.group_id, payload.title);
      response = true;
      break;
    case 'hub.group.collapse':
      browser.tabGroups.update(payload.group_id, {
        collapsed: payload.toggle
      });
      break;
    case 'hub.storage.request_init':
      await tabstracted.init();
      renderModule.updateSettings();
      renderModule.updateRenderData(payload.window_id);
      renderModule.updateWindowsRenderData();
      renderModule.sendNotices(payload.window_id);
      break;
    case 'hub.notices.request':
      await renderModule.sendNotices(payload.window_id);
      break;
    case 'hub.render.request_update':
        renderModule.updateRenderData(payload.window_id);
      break;
    case 'hub.workspace.save_new':
      await registry.ready();
      await registry.saveNew(payload.window_id, payload.title);
      response = true;
      break;
    case 'hub.workspace.resolve_candidates':
      await registry.ready();
      await registry.resolveCandidates(payload.window_id, payload.workspace_id);
      response = true;
      break;
    case 'hub.workspace.new_blank':
      await registry.ready();
      await registry.createBlank();
      response = true;
      break;
    case 'hub.workspace.open':
      break;
    case 'hub.workspace.open_new_window':
      await registry.ready();
      await registry.open(payload.workspace_id);
      response = true;
      break;
    case 'hub.workspace.delete':
      await registry.ready();
      await registry.remove(payload.workspace_id);
      response = true;
      break;
    case 'hub.workspace.deactivate':
      await registry.ready();
      await registry.close(payload.workspace_id);
      response = true;
      break;
    case 'hub.workspace.switch_to':
      await registry.ready();
      await registry.focus(payload.workspace_id);
      response = true;
      break;
    case 'hub.workspace.rename':
      await registry.ready();
      await registry.rename(payload.workspace_id, payload.title);
      response = true;
      break;
    case 'hub.undo':
      if (await undo.run(payload.window_id, payload.undo_id)) {
        renderModule.announceUndone(payload.window_id);
      }
      response = true;
      break;
    case 'settings.update':
      await settingsModule.ready();
      await settingsModule.update(payload.category, payload.key, payload.value);
      response = true;
      break;
    default:
      break;
  }

  return { response };
}


export function addListeners() {
  registry.onChange = (windowIds) => {
    renderModule.updateWorkspaceList();
    windowIds.forEach((id) => renderModule.updateRenderData(id));
  };

  settingsModule.onChange = async () => {
    previews.applySetting();
    undo.applySetting();
    renderModule.updateSettings();
    const windows = await browser.windows.getAll({ windowTypes: ['normal'] });
    windows.forEach((w) => renderModule.updateRenderData(w.id!));
  };

  registry.onNotice = () => renderModule.announceNotices();
  registry.onSaveRecovered = () => renderModule.announceSaveRecovered();

  // Wakes the background up on startup, so windows get matched to their workspaces
  browser.runtime.onStartup.addListener(() => registry.ready());

  browser.tabs.onCreated.addListener(onTabCreated);
  browser.tabs.onUpdated.addListener(onTabUpdated);
  browser.tabs.onActivated.addListener(onTabActivated);
  browser.tabs.onMoved.addListener(onTabMoved);
  browser.tabs.onDetached.addListener(onTabDetached);
  browser.tabs.onAttached.addListener(onTabAttached);
  browser.tabs.onRemoved.addListener(onTabRemoved);

  browser.tabGroups.onUpdated.addListener(onGroupUpdated);

  browser.windows.onCreated.addListener(onWindowCreated, { windowTypes: ['normal'] });
  browser.windows.onRemoved.addListener(onWindowRemoved, { windowTypes: ['normal'] });

  browser.storage.onChanged.addListener(onStorageChanged);

  browser.runtime.onMessage.addListener(onMessage);

  browser.permissions.onRemoved.addListener(() => {
    previews.onPermissionRemoved();
    undo.onPermissionRemoved();
  });

  browser.action.onClicked.addListener(onActionClicked);
}
