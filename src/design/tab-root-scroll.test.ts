import { namesTabRootList } from './tab-root-scroll';

describe('namesTabRootList', () => {
  it('names the list on an iOS tab root when the binary has the view', () => {
    expect(namesTabRootList({ platform: 'ios', inNativeTab: true, hasNativeView: true })).toBe(true);
  });

  it('leaves a pushed screen alone (its clear bar insets the page itself)', () => {
    expect(namesTabRootList({ platform: 'ios', inNativeTab: false, hasNativeView: true })).toBe(false);
  });

  it('leaves Android and web alone', () => {
    expect(namesTabRootList({ platform: 'android', inNativeTab: true, hasNativeView: true })).toBe(false);
    expect(namesTabRootList({ platform: 'web', inNativeTab: true, hasNativeView: true })).toBe(false);
  });

  it('renders the list as it is in a binary built before the native view', () => {
    expect(namesTabRootList({ platform: 'ios', inNativeTab: true, hasNativeView: false })).toBe(false);
  });
});
