import { describeNavState } from './nav-trace';

describe('describeNavState', () => {
  it('stars the focused route and nests navigators', () => {
    expect(
      describeNavState({
        index: 1,
        routes: [
          { name: '(tabs)', state: { index: 0, routes: [{ name: 'hub' }, { name: 'me' }] } },
          { name: 'notification-primer' },
        ],
      }),
    ).toBe('(tabs)[hub*,me] notification-primer*');
  });

  it('reads an unknown state as a dash', () => {
    expect(describeNavState(undefined)).toBe('-');
  });
});
