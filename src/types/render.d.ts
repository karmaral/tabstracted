import type { Tab, Group } from '$types/models';

export interface TabRenderData {
  guid?: string;
  /** The id, assigned by the browser */
  id: number;
  /** The group id, assigned by the browser */
  group_id: number;
  window_id: number;
  index: number;
  title: string;
  url: string;
  favicon_url: string;
  pinned: boolean;
  suspended: boolean;
  muted: boolean;
}

export interface GroupRenderData {
  guid?: string;
  id: number;
  window_id: number;
  title: string;
  index_span: [first: number, last: number];
  collapsed_ui: boolean;
  collapsed_browser: boolean;
  color: Browser.tabGroups.Color;
  tabs_amount: number;
  tab_ids: number[];
}

export interface WindowRenderData {
  id: number;
  title: string;
}

export interface WorkspaceListRenderData {
  guid: string;
  title: string;
  /** The window it's open in */
  window_id: number | null;
  tabs: number;
  groups: number;
}
/** A saved workspace the current window might be. */
export interface WorkspaceCandidate {
  guid: string;
  title: string;
  /** Saved tabs that aren't open in the window. */
  missing: number;
}
/** Something to tell the user in a toast. */
export type Notice =
  /** The window was matched to its workspace without asking. */
  | { type: 'relinked'; window_id: number; title: string; dropped: number }
  /** Not tied to a window, any page can show it. */
  | { type: 'save_failed'; window_id: null }
  | { type: 'tabs_closed'; window_id: number; undo_id: string; title: string; amount: number }
  /** To another workspace */
  | { type: 'tabs_moved'; window_id: number; undo_id: string; title: string; amount: number };

export interface WorkspaceRenderData {
  /** Null while the window isn't saved as a workspace */
  guid: string | null;
  title: string;
  tabs: TabRenderData[];
  /** Pinned tabs left out of `tabs` because of the user's settings */
  hidden_tabs: number;
  groups: GroupRenderData[];
}
export interface RenderData {
  current_workspace: WorkspaceRenderData;
  workspace_list: WorkspaceListRenderData[];
  candidates: WorkspaceCandidate[];
}

export interface RenderModule {
  queue: [];
  lastUpdate: number | null
  workspaceList(): WorkspaceListRenderData[];
  serializeTabData(tabs: Browser.tabs.Tab[] | Tab[]): Tab[];
  tabList(tabs: Tab[]): TabRenderData[];
  serializeGroupData(groups: Browser.tabGroups.TabGroup[]): Group[];
  groupList(groups: Group[], tabs: Tab[]): GroupRenderData[];
  createRenderData(windowId: number): Promise<RenderData>;
  updateRenderData(windowId: number): Promise<void>
  updateSettings(): Promise<void>;
  updateWorkspaceList(): Promise<void>;
  announceNotices(): Promise<void>;
  showNow(notice: Notice & { window_id: number }): Promise<void>;
  announceUndone(windowId: number): Promise<void>;
  announceSaveRecovered(): Promise<void>;
  sendNotices(windowId: number): Promise<void>;
  createWindowsRenderData(): Promise<WindowRenderData[]>;
  updateWindowsRenderData(): Promise<void>
}
