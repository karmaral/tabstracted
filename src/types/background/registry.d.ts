import type { GUID } from '$types/background/primitives';
import type { Workspace, WorkspaceItem } from '$types/models';
import type { Notice, TabRenderData, WorkspaceCandidate } from '$types/render';

/** Everything that depends on browser ids, so it only holds until a restart. */
export interface RegistrySession {
  /** Whether open windows were already matched since the browser started. */
  relinked: boolean;
  /** window id -> the workspace that lives in it */
  links: Record<number, GUID>;
  /** window id -> workspaces it could be, waiting for the user to decide */
  candidates: Record<number, { guid: GUID; missing: number }[]>;
  /** Waiting for a page to show them */
  notices: Notice[];
  /** Windows still being filled with their saved tabs, so they can't be synced yet */
  opening: number[];
}

export interface RegistryModule {
  /** Called after changes, with the windows whose own workspace changed. */
  onChange(windowIds: number[]): void;
  /** Called when there's something to tell the user. */
  onNotice(): void;
  /** Called when saving works again after failing. */
  onSaveRecovered(): void;
  /** Loads the stored data. Await it before using anything else. */
  ready(): Promise<void>;
  list(): Workspace[];
  getByWindow(windowId: number): Workspace | null;
  /** Completes tabs that haven't loaded with what the workspace knows about them. */
  fillInTabs(windowId: number, tabs: TabRenderData[]): TabRenderData[];
  getCandidates(windowId: number): WorkspaceCandidate[];
  /** The notices meant for a window's page. Each one is only given once. */
  takeNotices(windowId: number): Promise<Notice[]>;
  saveNew(windowId: number, title?: string): Promise<void>;
  /** Opens a new window that is already an empty workspace. Returns its id. */
  createBlank(): Promise<number>;
  /** Adds to a workspace that isn't open. Returns whether it could be saved. */
  append(guid: GUID, items: WorkspaceItem[]): Promise<boolean>;
  hasSavedTab(guid: GUID, url: string): boolean;
  /** Removes the last one with that URL, from a workspace that isn't open. */
  removeSavedTab(guid: GUID, url: string): Promise<void>;
  /** Deletes a workspace and closes its window, if only our own page is left in it. */
  discardIfEmpty(guid: GUID): Promise<void>;
  rename(guid: GUID, title: string): Promise<void>;
  /** The window a workspace is open in. */
  findWindow(guid: GUID): number | null;
  focus(guid: GUID): Promise<void>;
  /** Opens it in a new window, or focuses the one it's already in. */
  open(guid: GUID): Promise<void>;
  /** Closes its window. The workspace stays saved. */
  close(guid: GUID): Promise<void>;
  /** Deletes the saved workspace. Its window stays open. */
  remove(guid: GUID): Promise<void>;
  /** Links the window to one of its candidates, or to none with `null`. */
  resolveCandidates(windowId: number, guid: GUID | null): Promise<void>;
  /** Saves the window's workspace once its tabs stop changing. */
  scheduleSync(windowId: number): void;
  tabOpened(windowId: number): void;
  windowOpened(windowId: number): Promise<void>;
  windowClosing(windowId: number): void;
  windowClosed(windowId: number): Promise<void>;
}
