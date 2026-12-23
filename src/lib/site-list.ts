/** "https://www.Example.com/path" -> "example.com" */
function normalize(entry: string) {
  return entry.trim().toLowerCase()
    .replace(/^[a-z-]+:\/\//, '')
    .replace(/^(www\.|\*\.)/, '')
    .replace(/[/:?#].*$/, '');
}

/** Whether the URL is in one of the sites (one per line), or in a subdomain of one. */
export function isInSites(url: string, sites: string) {
  let host: string;
  try {
    host = new URL(url).hostname;
  } catch {
    return false;
  }
  return sites.split('\n').map(normalize).filter(Boolean)
    .some((site) => host === site || host.endsWith(`.${site}`));
}
