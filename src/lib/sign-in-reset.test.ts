jest.mock('../store/session', () => ({ clearSession: jest.fn() }));
jest.mock('@react-navigation/native', () => ({
  CommonActions: { reset: (payload: unknown) => ({ type: 'RESET', payload }) },
}));

import type { NavigationAction } from '@react-navigation/native';

import { enterSignedIn, rootStack, type NavigatorLike } from './sign-out';

function nav(routeNames: string[], parent?: NavigatorLike) {
  const dispatched: NavigationAction[] = [];
  const self: NavigatorLike & { dispatched: NavigationAction[] } = {
    dispatched,
    getParent: () => parent,
    getState: () => ({ key: `stack-${routeNames[0]}`, type: 'stack', routeNames, routeKeySeq: 4 }),
    dispatch: (action) => {
      dispatched.push(action);
    },
  };
  return self;
}

const router = { replace: jest.fn() } as unknown as Parameters<typeof enterSignedIn>[1];

// expo-router's tree: __root container > root Stack (index, welcome, auth, …) > auth Stack.
function tree() {
  const container = nav(['__root']);
  const root = nav(['index', 'welcome', 'auth', '(tabs)'], container);
  const auth = nav(['login', 'signup', 'verify'], root);
  return { container, root, auth };
}

describe('enterSignedIn', () => {
  it('finds the root Stack, not the expo-router container above it', () => {
    const { root, auth } = tree();
    expect(rootStack(auth)).toBe(root);
    expect(rootStack(root)).toBe(root);
  });

  it('resets the root Stack to the gate alone', () => {
    const { container, root, auth } = tree();
    enterSignedIn(auth, router);
    expect(auth.dispatched).toHaveLength(0);
    expect(container.dispatched).toHaveLength(0);
    expect(root.dispatched).toEqual([
      expect.objectContaining({
        type: 'RESET',
        payload: {
          key: 'stack-index',
          type: 'stack',
          routeNames: ['index', 'welcome', 'auth', '(tabs)'],
          routeKeySeq: 5,
          index: 0,
          routes: [{ key: 'index-signed-in-5', name: 'index' }],
          stale: false,
        },
      }),
    ]);
  });

  it('falls back to replacing with the gate if no navigator owns it', () => {
    enterSignedIn(nav(['login']), router);
    expect(router.replace).toHaveBeenCalledWith('/');
  });
});
