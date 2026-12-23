export interface UserSettings {
  display: {
    hide_pinned_tabs: boolean;
  };
  notices: {
    ungroup_last_tab: boolean;
    ungroup: boolean;
    self_close: boolean;
  };
  debug: {
    /** Shows browser ids and indexes in the tab list. */
    show_ids: boolean;
  };
}

export interface SettingsModule {
  /** Current values. Await `ready` first. */
  cache: UserSettings;
  /** Called after a setting changes. */
  onChange(): void;
  /** Loads the stored values, on top of the defaults. */
  ready(): Promise<void>;
  update(group: string, key: string, value: unknown): Promise<void>;
}
