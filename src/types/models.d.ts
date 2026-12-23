import type { GUID } from '$types/background/primitives';

/* Saved data. Holds no browser ids, order is given by the arrays. */

export interface SavedTab {
  type: 'tab';
  url: string;
  title: string;
  favicon_url?: string;
  pinned: boolean;
}

export interface SavedGroup {
  type: 'group';
  title: string;
  color: Browser.tabGroups.Color;
  collapsed: boolean;
  tabs: SavedTab[];
}

export type WorkspaceItem = SavedTab | SavedGroup;

export interface Workspace {
  guid: GUID;
  title: string;
  created_at: number;
  updated_at: number;
  items: WorkspaceItem[];
}

/* Live data, as read from the browser */

export interface Group {
  id: number;
  window_id: number;
  attributes: GroupAttributes;
};

export interface GroupAttributes {
  title?: string;
  color: Browser.tabGroups.Color;
  collapsed?: boolean;
  collapsed_browser: boolean;
};

export interface Tab {
  id: number;
  index: number;
  group_id?: number;
  window_id?: number;
  attributes: TabAttributes;
}

export interface TabAttributes {
  title?: string | undefined;
  url?: string | undefined;
  favicon_url?: string | undefined;
  pinned?: boolean;
  suspended?: boolean;
  muted?: boolean;
  [key: string]: unknown;
}
