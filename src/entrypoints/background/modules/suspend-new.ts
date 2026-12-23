/** Without a title by then, it's suspended anyway. */
const TITLE_WAIT = 1500;
/** Pages that don't answer are left loading. */
const GIVE_UP = 60000;

/**
 * Suspends tabs that were just opened, as soon as it's possible.
 *
 * Chrome can't open a tab already suspended, and one that's suspended before its
 * page starts to arrive forgets its URL and stays blank for good. So it waits
 * for that, and a bit more for the title.
 */
export function createSuspender() {
  const waiting = new Map<number, ReturnType<typeof setTimeout>>();
  /** Suspending changes the id of a tab: old id -> new id */
  const replaced = new Map<number, number>();

  function forget(id: number) {
    clearTimeout(waiting.get(id));
    waiting.delete(id);
  }

  async function suspend(id: number) {
    if (!waiting.has(id)) return;
    forget(id);
    try {
      const tab = await browser.tabs.get(id);
      if (tab.active || !tab.url) return;
      const suspended = await browser.tabs.discard(id);
      if (suspended?.id) replaced.set(id, suspended.id);
    } catch {
      // Closed meanwhile
    }
  }

  function check(tab: Browser.tabs.Tab) {
    const id = tab.id!;
    // There's no URL until the page starts to arrive
    if (!waiting.has(id) || !tab.url) return;
    if (tab.status === 'complete' || hasRealTitle(tab.title, tab.url)) {
      suspend(id);
    } else {
      clearTimeout(waiting.get(id));
      waiting.set(id, setTimeout(() => suspend(id), TITLE_WAIT));
    }
  }

  const onUpdated = (_id: number, _info: unknown, tab: Browser.tabs.Tab) => check(tab);
  // Visited before its turn, so it's wanted
  const onActivated = ({ tabId }: { tabId: number }) => forget(tabId);
  browser.tabs.onUpdated.addListener(onUpdated);
  browser.tabs.onActivated.addListener(onActivated);
  browser.tabs.onRemoved.addListener(forget);
  setTimeout(() => {
    browser.tabs.onUpdated.removeListener(onUpdated);
    browser.tabs.onActivated.removeListener(onActivated);
    browser.tabs.onRemoved.removeListener(forget);
    waiting.forEach((timer) => clearTimeout(timer));
    waiting.clear();
  }, GIVE_UP);

  return {
    async add(id: number) {
      waiting.set(id, setTimeout(() => forget(id), GIVE_UP));
      // It could have changed before it was added
      const tab = await browser.tabs.get(id).catch(() => null);
      if (tab) check(tab);
    },
    currentId: (id: number) => replaced.get(id) ?? id,
  };
}

/** Until a page has a title, browsers use its address. */
export function hasRealTitle(title: string | undefined, url: string) {
  return Boolean(title) && !url.includes(title!);
}
