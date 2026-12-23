import type { SavedTab, Workspace } from '$types/models';

/**
 * Re-linking windows to saved workspaces.
 *
 * Browser window/tab ids don't survive a restart, so an open window is matched
 * to a workspace by how much their URLs overlap. Pure functions only.
 */

/** At or above this score a window is linked without asking. */
const AUTO_SCORE = 0.7;
/** How far ahead of the next one an option must be to be linked without asking, unless it's an exact match. */
const AUTO_MARGIN = 0.2;
/** Below this score the two are considered unrelated. */
const ASK_SCORE = 0.3;
/** What a tab is worth when only its host matches (e.g. it navigated, or was redirected). */
const HOST_WEIGHT = 0.25;

export interface OpenWindow {
  id: number;
  urls: string[];
}

export interface Candidate {
  guid: string;
  score: number;
  /** Saved tabs that aren't open in the window. */
  missing: number;
}

export interface MatchResult {
  /** window id -> its workspace, clear enough not to ask */
  links: Record<number, Candidate>;
  /** window id -> plausible workspaces, best first. Needs the user to decide. */
  candidates: Record<number, Candidate[]>;
}

export function workspaceTabs(workspace: Pick<Workspace, 'items'>): SavedTab[] {
  return workspace.items.flatMap((item) => item.type === 'group' ? item.tabs : [item]);
}

/** Blank and new-tab pages say nothing about a workspace, and aren't worth saving. */
export function isMeaningful(url: string) {
  return url !== '' && !/^(about:|(chrome|edge|brave|vivaldi|opera):\/\/(newtab|new-tab-page|startpage))/.test(url);
}

function withoutHash(url: string) {
  return url.split('#')[0];
}

function host(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return '';
  }
}

/** Removes the pairs both lists share. Duplicates count once per occurrence. */
function takeShared(a: string[], b: string[]) {
  const restB = [...b];
  const restA = a.filter((value) => {
    const i = value ? restB.indexOf(value) : -1;
    if (i === -1) return true;
    restB.splice(i, 1);
    return false;
  });
  return { shared: a.length - restA.length, restA, restB };
}

/** 1 when both hold the same tabs, 0 when they have nothing in common. */
export function compare(openUrls: string[], savedUrls: string[]) {
  const open = openUrls.filter(isMeaningful).map(withoutHash);
  const saved = savedUrls.filter(isMeaningful).map(withoutHash);
  if (!open.length || !saved.length) return { score: 0, missing: saved.length };

  const exact = takeShared(open, saved);
  const byHost = takeShared(exact.restA.map(host), exact.restB.map(host));
  const matched = exact.shared + byHost.shared * HOST_WEIGHT;

  return {
    score: (2 * matched) / (open.length + saved.length),
    missing: exact.restB.length,
  };
}

export function matchWindows(windows: OpenWindow[], workspaces: Workspace[]): MatchResult {
  const links: MatchResult['links'] = {};

  let pairs = windows.flatMap((w) => workspaces.map((ws) => ({
    windowId: w.id,
    guid: ws.guid,
    ...compare(w.urls, workspaceTabs(ws).map((t) => t.url)),
  }))).filter((p) => p.score >= ASK_SCORE).sort((a, b) => b.score - a.score);

  // Every link rules options out, which can settle what was ambiguous before
  const isClear = (score: number, otherScore: number) => (
    score - otherScore >= AUTO_MARGIN || (score === 1 && otherScore < 1)
  );
  let clear;
  do {
    clear = pairs.find((p) => p.score >= AUTO_SCORE && !pairs.some((other) => (
      other !== p
      && (other.windowId === p.windowId || other.guid === p.guid)
      && !isClear(p.score, other.score)
    )));
    if (clear) {
      const { windowId, guid, score, missing } = clear;
      links[windowId] = { guid, score, missing };
      pairs = pairs.filter((p) => p.windowId !== windowId && p.guid !== guid);
    }
  } while (clear);

  const candidates: MatchResult['candidates'] = {};
  for (const { windowId, guid, score, missing } of pairs) {
    (candidates[windowId] ??= []).push({ guid, score, missing });
  }

  return { links, candidates };
}
