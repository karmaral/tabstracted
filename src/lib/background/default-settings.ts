import type { UserSettings } from '$types/background/settings';

const userSettings: UserSettings = {
  display: {
    hide_pinned_tabs: true,
  },
  // Not used yet
  notices: {
    ungroup_last_tab: true,
    ungroup: true,
    self_close: true,
  },
  debug: {
    show_ids: false,
  },
}

export default userSettings;
