import { describe, expect, it } from 'vitest';
import { compare, matchWindows } from '../../src/entrypoints/background/modules/match';
import type { SavedTab, Workspace } from '../../src/types/models';

const urls = (prefix: string, amount: number, host = 'x.com') => (
  Array.from({ length: amount }, (_, i) => `https://${host}/${prefix}${i}`)
);

const workspace = (guid: string, tabUrls: string[]): Workspace => ({
  guid,
  title: guid,
  created_at: 0,
  updated_at: 0,
  items: tabUrls.map((url): SavedTab => ({ type: 'tab', url, title: '', pinned: false })),
});

describe('compare', () => {
  it('is 1 for the same tabs, in any order and ignoring the hash', () => {
    expect(compare(['https://x.com/a#1', 'https://x.com/b'], ['https://x.com/b', 'https://x.com/a#2']))
      .toEqual({ score: 1, missing: 0 });
  });

  it('counts duplicates once per occurrence', () => {
    const url = 'https://x.com/a';
    expect(compare([url], [url, url]).missing).toBe(1);
  });

  it('ignores blank and new-tab pages', () => {
    expect(compare(['chrome://newtab/'], ['chrome://newtab/']).score).toBe(0);
    expect(compare([], []).score).toBe(0);
  });
});

describe('matchWindows', () => {
  it('links a clear match without asking', () => {
    const saved = workspace('A', [...urls('a', 8), ...urls('q', 2, 'y.com')]);
    const { links, candidates } = matchWindows([{ id: 1, urls: urls('a', 10) }], [saved]);
    expect(links[1]).toMatchObject({ guid: 'A', missing: 2 });
    expect(candidates).toEqual({});
  });

  it('asks when only half matches', () => {
    const saved = workspace('A', [...urls('a', 5), ...urls('q', 5, 'y.com')]);
    const { links, candidates } = matchWindows([{ id: 1, urls: urls('a', 10) }], [saved]);
    expect(links).toEqual({});
    expect(candidates[1]).toMatchObject([{ guid: 'A', missing: 5 }]);
  });

  it('leaves unrelated windows alone, even on the same site', () => {
    const result = matchWindows([{ id: 1, urls: urls('a', 5) }], [workspace('A', urls('b', 5))]);
    expect(result).toEqual({ links: {}, candidates: {} });
  });

  it('asks when two workspaces are the same', () => {
    const { links, candidates } = matchWindows(
      [{ id: 1, urls: urls('a', 5) }],
      [workspace('A', urls('a', 5)), workspace('B', urls('a', 5))],
    );
    expect(links).toEqual({});
    expect(candidates[1]).toHaveLength(2);
  });

  it('asks when two windows fit one workspace', () => {
    const { links, candidates } = matchWindows(
      [{ id: 1, urls: urls('a', 5) }, { id: 2, urls: urls('a', 5) }],
      [workspace('A', urls('a', 5))],
    );
    expect(links).toEqual({});
    expect(Object.keys(candidates)).toEqual(['1', '2']);
  });

  it('prefers exact matches between similar workspaces', () => {
    const similar = [...urls('a', 4), ...urls('b', 1)];
    const { links } = matchWindows(
      [{ id: 1, urls: urls('a', 5) }, { id: 2, urls: similar }],
      [workspace('A', urls('a', 5)), workspace('B', similar)],
    );
    expect(links[1].guid).toBe('A');
    expect(links[2].guid).toBe('B');
  });
});
