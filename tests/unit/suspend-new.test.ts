import { expect, it } from 'vitest';
import { hasRealTitle } from '../../src/entrypoints/background/modules/suspend-new';

it('tells a title from the address shown in its place', () => {
  const url = 'https://www.example.com/some/page';
  expect(hasRealTitle('Some page', url)).toBe(true);
  expect(hasRealTitle('www.example.com/some/page', url)).toBe(false);
  expect(hasRealTitle(url, url)).toBe(false);
  expect(hasRealTitle('', url)).toBe(false);
  expect(hasRealTitle(undefined, url)).toBe(false);
});
