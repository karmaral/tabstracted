/** The settings shown in the window. Each needs a default in default-settings.ts */
const sections = [
  {
    group: 'display',
    title: browser.i18n.getMessage('settings__display'),
    entries: [
      { key: 'hide_pinned_tabs', label: browser.i18n.getMessage('setting__hide_pinned_tabs') },
    ],
  },
  {
    group: 'debug',
    title: browser.i18n.getMessage('settings__debug'),
    entries: [
      { key: 'show_ids', label: browser.i18n.getMessage('setting__show_ids') },
    ],
  },
] as const;

export default sections;
