import { keepPreviews, savePreview } from '$lib/preview-store';
import { isInSites } from '$lib/site-list';
import settings from './settings';

/**
 * Thumbnails for the tab list. Browsers can only capture the tab that's on
 * screen, so each tab is captured when the user is on it.
 *
 * Off by default: capturing needs access to all sites, which is only requested
 * when the setting is turned on.
 */

const WIDTH = 320;
const QUALITY = 0.7;
/** Lets the page render, and stays under the browser's limit of 2 captures per second. */
const CAPTURE_DELAY = 700;
const PRUNE_DELAY = 10000;

export const PREVIEW_PERMISSION = { origins: ['<all_urls>'] };

const captureTimers = new Map<number, ReturnType<typeof setTimeout>>();
let pruneTimer: ReturnType<typeof setTimeout> | undefined;

async function isEnabled() {
  await settings.ready();
  return settings.cache.display.show_previews;
}

function isIgnored(url: string) {
  return isInSites(url, settings.cache.display.previews_ignored_sites);
}

async function getActiveTab(windowId: number) {
  const [tab] = await browser.tabs.query({ windowId, active: true });
  return tab;
}

async function shrink(dataUrl: string) {
  const original = await (await fetch(dataUrl)).blob();
  const image = await createImageBitmap(original);
  const height = Math.round(image.height * (WIDTH / image.width));

  const canvas = new OffscreenCanvas(WIDTH, height);
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, WIDTH, height);
  image.close();

  return canvas.convertToBlob({ type: 'image/webp', quality: QUALITY });
}

async function capture(windowId: number) {
  if (!await isEnabled()) return;
  try {
    const tab = await getActiveTab(windowId);
    if (!tab?.url?.startsWith('http') || tab.incognito || tab.status !== 'complete') return;
    if (isIgnored(tab.url)) return;

    const dataUrl = await browser.tabs.captureVisibleTab(windowId, { format: 'jpeg', quality: 80 });

    // It could have captured the next tab, if the user switched meanwhile
    const after = await getActiveTab(windowId);
    if (after?.id !== tab.id || after.url !== tab.url) return;

    const image = await shrink(dataUrl);
    // Changing the settings clears what doesn't apply, don't add to it afterwards
    if (!await isEnabled() || isIgnored(tab.url)) return;
    await savePreview(tab.url, image);
    previews.schedulePrune();
  } catch {
    // Minimized windows and protected pages can't be captured
  }
}

const previews = {
  scheduleCapture(windowId: number) {
    clearTimeout(captureTimers.get(windowId));
    captureTimers.set(windowId, setTimeout(() => {
      captureTimers.delete(windowId);
      capture(windowId);
    }, CAPTURE_DELAY));
  },
  /** Drops the previews of pages that aren't open anymore. */
  schedulePrune() {
    clearTimeout(pruneTimer);
    pruneTimer = setTimeout(async () => {
      if (!await isEnabled()) return;
      const tabs = await browser.tabs.query({});
      const urls = new Set(tabs.map((t) => t.url || t.pendingUrl || ''));
      await keepPreviews((url) => urls.has(url));
    }, PRUNE_DELAY);
  },
  /** Deletes what's no longer wanted, and gives the permission back once it's turned off. */
  async applySetting() {
    if (await isEnabled()) {
      await keepPreviews((url) => !isIgnored(url));
      return;
    }
    await keepPreviews(() => false);
    if (await browser.permissions.contains(PREVIEW_PERMISSION)) {
      await browser.permissions.remove(PREVIEW_PERMISSION);
    }
  },
  /** The user can also take the permission away from the browser's own settings. */
  async onPermissionRemoved() {
    if (await isEnabled() && !await browser.permissions.contains(PREVIEW_PERMISSION)) {
      await settings.update('display', 'show_previews', false);
    }
  },
};

export default previews;
