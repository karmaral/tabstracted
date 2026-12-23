export async function createHubTab(): Promise<Browser.tabs.Tab> {
  const url = browser.runtime.getURL('/tabstracted.html');
  const tab = await browser.tabs.create({ url });
  return tab;
}

export function isEmpty(obj: any): boolean {
  for (const x in obj) return false;
  return true;
}

export function GUID(): string {
  return crypto.randomUUID();
}


export function asArray(items: unknown) {
  return Array.isArray(items) ? items : [items];
}

export function isKeyOf<T extends Object>(key: PropertyKey, obj: T): key is keyof T {
  return key in obj;
}