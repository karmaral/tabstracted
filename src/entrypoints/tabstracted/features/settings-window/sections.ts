interface Section {
  group: string;
  title: string;
  entries: {
    key: string;
    label: string;
    caption?: string;
    /** Checkbox by default */
    type?: 'text';
    placeholder?: string;
    /** Another setting of the group that must be on for this one to show */
    requires?: string;
    /** Requested when the setting is turned on, which only happens if it's granted. */
    permission?: Browser.permissions.Permissions;
  }[];
}

/** The settings shown in the window. Each needs a default in default-settings.ts */
const sections: Section[] = [
  {
    group: 'display',
    title: browser.i18n.getMessage('settings__display'),
    entries: [
      { key: 'hide_pinned_tabs', label: browser.i18n.getMessage('setting__hide_pinned_tabs') },
      {
        key: 'show_previews',
        label: browser.i18n.getMessage('setting__show_previews'),
        caption: browser.i18n.getMessage('setting__show_previews__caption'),
        // Given back by the background when it's turned off
        permission: { origins: ['<all_urls>'] },
      },
      {
        key: 'previews_ignored_sites',
        label: browser.i18n.getMessage('setting__previews_ignored_sites'),
        type: 'text',
        placeholder: 'mail.google.com\nmybank.com',
        requires: 'show_previews',
      },
    ],
  },
  {
    group: 'behavior',
    title: browser.i18n.getMessage('settings__behavior'),
    entries: [
      {
        key: 'load_on_visit',
        label: browser.i18n.getMessage('setting__load_on_visit'),
        caption: browser.i18n.getMessage('setting__load_on_visit__caption'),
      },
      {
        key: 'undo_keeps_history',
        label: browser.i18n.getMessage('setting__undo_keeps_history'),
        caption: browser.i18n.getMessage('setting__undo_keeps_history__caption'),
        permission: { permissions: ['sessions'] },
      },
    ],
  },
  {
    group: 'debug',
    title: browser.i18n.getMessage('settings__debug'),
    entries: [
      { key: 'show_ids', label: browser.i18n.getMessage('setting__show_ids') },
    ],
  },
];

export default sections;
