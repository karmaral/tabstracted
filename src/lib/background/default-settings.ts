const userSettings = {
  display: {
    hide_pinned_tabs: {
      value: true,
      label: browser.i18n.getMessage('setting__hide_pinned_tabs'),
    }
  },
  notices: {
    ungroup_last_tab: {
      value: true,
      label: browser.i18n.getMessage('setting__notice_ungroup_last_tab'),
    },
    ungroup_last_tab: {
      value: true,
      label: browser.i18n.getMessage('setting__notice_ungroup'),
    },
    self_close: {
      value: true,
      label: browser.i18n.getMessage('setting__notice_self_close'),
    }
  }
}

export default userSettings;
