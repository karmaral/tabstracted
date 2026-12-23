import type { ExtensionActionMessage } from '$types';
import type {
  GroupRenderData,
  RenderModule,
  TabRenderData,
  WindowRenderData,
  WorkspaceListRenderData,
  WorkspaceRenderData,
} from '$types/render';
import type { Tab, TabAttributes, Group, GroupAttributes } from '$types/models';
import settings from './settings';
import registry from './registry';
import { workspaceTabs } from './match';

/** Fails when no Tabstracted page is open to receive it, which is fine. */
async function send(message: ExtensionActionMessage) {
  try {
    await browser.runtime.sendMessage(message);
  } catch {}
}


const render: RenderModule = {
  queue: [],
  lastUpdate: null,
  workspaceList() {
    return registry.list().map((w) => ({
      guid: w.guid,
      title: w.title,
      window_id: registry.findWindow(w.guid),
      tabs: workspaceTabs(w).length,
      groups: w.items.filter((item) => item.type === 'group').length,
    }));
  },
  serializeTabData(tabs) {
    const result: Tab[] = [];

    for (const tab of tabs) {
      const tabEntry: Tab = {
        id: tab.id!,
        index: tab.index,
        attributes: {} as TabAttributes,
      };

      if ('url' in tab) { // tab is Browser.tabs.Tab
        tabEntry.group_id = tab.groupId;
        tabEntry.window_id = tab.windowId;
        tabEntry.attributes.pinned = tab.pinned;
        tabEntry.attributes.title = tab.title;
        tabEntry.attributes.url = tab.url;
        tabEntry.attributes.favicon_url = tab.favIconUrl
        tabEntry.attributes.pinned = tab.pinned;
        tabEntry.attributes.suspended = tab.discarded;
        tabEntry.attributes.muted = tab.mutedInfo?.muted ?? false;
      }
      else if ('attributes' in tab) { // tab is Tab
        Object.assign(tabEntry, tab);
      }

      result.push(tabEntry);
    }

    return result;
  },
  tabList(tabs) {
    const tabList = [] as TabRenderData[];

    for (const tab of tabs) {
      const tabData: TabRenderData = {
        id: tab.id,
        index: tab.index,
        title: tab.attributes.title as string,
        url: tab.attributes.url as string,
        favicon_url: tab.attributes.favicon_url as string,
        pinned: tab.attributes.pinned as boolean,
        suspended: tab.attributes.suspended as boolean,
        muted: tab.attributes.muted as boolean,
        group_id: tab.group_id as number,
        window_id: tab.window_id as number,
        guid: '',
      };

      tabList.push(tabData);
    }

    return tabList;
  },
  serializeGroupData(groups) {
    const result: Group[] = [];

    for (const group of groups) {
      const groupEntry: Group = {
        id: group.id!,
        window_id: group.windowId,
        attributes: {
          title: group.title,
          color: group.color,
          collapsed_browser: group.collapsed,
        } as GroupAttributes,
      };
      result.push(groupEntry);
    }

    return result;
  },
  groupList(groups, tabs) {
    // TODO setting: mirror group collapsed state in UI
    const mirrorCollapsed: boolean = false;

    const groupMap: Record<number, Tab[]> = {};
    tabs.forEach((tab) => {
      const key = tab.group_id as number;
      if (!groupMap.hasOwnProperty(key)) {
        groupMap[key] = [tab];
        return;
      }
      groupMap[key].push(tab);
    });

    const groupList = [] as GroupRenderData[];
    for (const group of groups) {
      const groupTabs = groupMap[group.id];
      const groupData: GroupRenderData = {
        id: group.id,
        window_id: group.window_id,
        title: group.attributes.title as string,
        collapsed_browser: group.attributes.collapsed_browser,
        collapsed_ui: mirrorCollapsed,
        color: group.attributes.color,
        tabs_amount: groupTabs.length,
        tab_ids: groupTabs.map((t) => t.id),
        index_span: [groupTabs[0].index, groupTabs.at(-1)!.index],
      };

      groupList.push(groupData);
    }

    return groupList;
  },
  async createRenderData(windowId) {
    await Promise.all([registry.ready(), settings.ready()]);
    const workspace = registry.getByWindow(windowId);

    const browserTabs = await browser.tabs.query({ windowId });
    const browserGroups = await browser.tabGroups.query({ windowId });

    const serializedTabs = render.serializeTabData(browserTabs);
    const visibleTabs = settings.cache.display.hide_pinned_tabs
      ? serializedTabs.filter((t) => !t.attributes.pinned)
      : serializedTabs;
    const tabs = render.tabList(visibleTabs);

    const serializedGroups = render.serializeGroupData(browserGroups);
    const groups = render.groupList(serializedGroups, serializedTabs);

    const current_workspace: WorkspaceRenderData = {
      guid: workspace?.guid ?? null,
      title: workspace?.title ?? 'Unsaved Workspace', // TODO: i18n this string
      tabs,
      hidden_tabs: serializedTabs.length - visibleTabs.length,
      groups,
    };

    return {
      current_workspace,
      workspace_list: render.workspaceList(),
      candidates: registry.getCandidates(windowId),
    };
  },
  // throttleRenderUpdate(windowId) {
  //   if (!render.last_update) {
      // render.last_update = Date.now();
  //     render.updateRenderData(windowId);
  //     return;
  //   }

  //   const MIN_REFRESH_INTERVAL = 50;
  //   const incoming = Date.now();
  //   render.queue.push(incoming);

  //   if (incoming - render.last_update < MIN_REFRESH_INTERVAL) {
  //     setTimeout(render.throttleRenderUpdate, MIN_REFRESH_INTERVAL);
  //     return;
  //   }
  //   render.last_update = Date.now();
  //   render.updateRenderData(windowId);
  // },
  async updateRenderData(windowId) {
    const data = await render.createRenderData(windowId);
    const updateData = {
      action: 'update:render',
      payload: {
        data,
        target_window_id: windowId,
      }
    }
    await send(updateData);
  },
  async updateSettings() {
    await settings.ready();
    await send({
      action: 'update:settings',
      payload: { data: settings.cache },
    });
  },
  async updateWorkspaceList() {
    await registry.ready();
    await send({
      action: 'update:workspace_list',
      payload: { data: render.workspaceList() },
    });
  },
  /** Pages answer by requesting theirs, so nothing is lost if none is open. */
  async announceNotices() {
    await send({ action: 'update:notices_available', payload: {} });
  },
  /** Only useful right after closing, so unlike other notices it isn't queued. */
  async offerUndo({ id, windowId, title, amount }) {
    await send({
      action: 'update:notices',
      payload: {
        data: [{ type: 'tabs_closed', window_id: windowId, undo_id: id, title, amount }],
        target_window_id: windowId,
      },
    });
  },
  async announceUndone(windowId) {
    await send({ action: 'update:undone', payload: { target_window_id: windowId } });
  },
  /** Goes to every page, any of them could be showing the error. */
  async announceSaveRecovered() {
    await send({ action: 'update:save_recovered', payload: {} });
  },
  async sendNotices(windowId) {
    await registry.ready();
    const notices = await registry.takeNotices(windowId);
    if (!notices.length) return;
    await send({
      action: 'update:notices',
      payload: { data: notices, target_window_id: windowId },
    });
  },
  async createWindowsRenderData() {
    const allWindows = await browser.windows.getAll({
      windowTypes: ['normal'],
      populate: true,
    });

    const renderData: WindowRenderData[] = []; 
    allWindows.forEach(w => {
      if (!w.tabs || !w.tabs.length) return;
      const id = w.id ?? -1;
      const labelTab = w.tabs.filter((t) => t.active)[0] || w.tabs.at(-1);
      // The title is empty until the page starts loading
      const title = labelTab.title || labelTab.pendingUrl || labelTab.url || 'New Window';
      renderData.push({ id, title });
    });

    return renderData;
  },
  async updateWindowsRenderData() {
    const data = await render.createWindowsRenderData();
    const updateData = {
      action: 'update:windows',
      payload: { data }
    };
    await send(updateData);
  }
}

export default render;
