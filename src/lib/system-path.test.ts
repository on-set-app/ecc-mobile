import { linkRoute, redirectedSystemPath } from './system-path';

describe('linkRoute', () => {
  it('reads the route of a custom-scheme link', () => {
    expect(linkRoute('onset://plan')).toBe('/plan');
    expect(linkRoute('onset://roles/abc?tab=x')).toBe('/roles/abc?tab=x');
    expect(linkRoute('onset-dev://share-visibility')).toBe('/share-visibility');
  });
  it('drops the host of a web link', () => {
    expect(linkRoute('https://example.com/plan')).toBe('/plan');
    expect(linkRoute('https://example.com')).toBe('/');
  });
  it('keeps a bare path and refuses anything else', () => {
    expect(linkRoute('/saved-searches/edit')).toBe('/saved-searches/edit');
    expect(linkRoute('plan')).toBeNull();
  });
});

describe('redirectedSystemPath', () => {
  it('sends retired links straight to their landing', () => {
    expect(redirectedSystemPath('onset://plan')).toBe('/settings');
    expect(redirectedSystemPath('onset://plan/confirm')).toBe('/settings');
    expect(redirectedSystemPath('onset://share-visibility')).toBe('/privacy');
    expect(redirectedSystemPath('https://example.com/saved-searches')).toBe('/saved');
  });
  it('leaves every other link alone', () => {
    expect(redirectedSystemPath('onset://tapes')).toBeNull();
    expect(redirectedSystemPath('onset://roles/abc')).toBeNull();
    expect(redirectedSystemPath('onset://planner')).toBeNull();
    expect(redirectedSystemPath('onset://settings')).toBeNull();
  });
});
