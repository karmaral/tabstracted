import { expect, it } from 'vitest';
import { isInSites } from '../../src/lib/site-list';

it('matches the site and its subdomains', () => {
  expect(isInSites('https://bank.com/account', 'bank.com')).toBe(true);
  expect(isInSites('https://my.bank.com/', 'bank.com')).toBe(true);
  expect(isInSites('https://bank.com/', 'my.bank.com')).toBe(false);
  expect(isInSites('https://notbank.com/', 'bank.com')).toBe(false);
});

it('accepts entries however they are written', () => {
  const sites = '\n  https://www.Example.com/some/path \n*.other.org\nlocalhost:3000';
  expect(isInSites('https://example.com/', sites)).toBe(true);
  expect(isInSites('https://a.other.org/', sites)).toBe(true);
  expect(isInSites('http://localhost:8080/', sites)).toBe(true);
});

it('ignores an empty list and invalid URLs', () => {
  expect(isInSites('https://example.com/', '\n \n')).toBe(false);
  expect(isInSites('', 'example.com')).toBe(false);
});
