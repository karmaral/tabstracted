import type { UserSettings } from '$types/background/settings';

const userSettings: UserSettings = {
  display: {
    hide_pinned_tabs: true,
    show_previews: false,
    previews_ignored_sites: '',
  },
  behavior: {
    undo_keeps_history: false,
    load_on_visit: false,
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
