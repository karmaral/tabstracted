import type { SettingsModule, UserSettings } from '$types/background/settings';
import defaultSettings from '$libB/default-settings';

const STORAGE_KEY = 'user_settings';

let loading: Promise<void> | undefined;

/** Sets the value only if it's a known setting of the right type. */
function assign(settings: UserSettings, group: string, key: string, value: unknown) {
  const target = settings[group as keyof UserSettings] as Record<string, unknown> | undefined;
  if (!target || !Object.hasOwn(target, key) || typeof target[key] !== typeof value) return false;
  target[key] = value;
  return true;
}

async function load() {
  const storage = await browser.storage.local.get(STORAGE_KEY);
  const stored = (storage[STORAGE_KEY] ?? {}) as Record<string, Record<string, any>>;

  for (const [group, entries] of Object.entries(stored)) {
    for (const [key, entry] of Object.entries(entries)) {
      // Older versions stored `{ value, label }`
      assign(settings.cache, group, key, entry?.value ?? entry);
    }
  }
}

const settings: SettingsModule = {
  cache: structuredClone(defaultSettings),
  onChange: () => void 0,
  ready() {
    loading ??= load();
    return loading;
  },
  async update(group, key, value) {
    if (!assign(settings.cache, group, key, value)) return;
    await browser.storage.local.set({ [STORAGE_KEY]: settings.cache });
    settings.onChange();
  },
}

export default settings;
