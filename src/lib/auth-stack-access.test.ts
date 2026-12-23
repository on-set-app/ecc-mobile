import { AUTH_ROUTES } from './auth-routes';
import { authStackAccess, authStackScreen } from './auth-stack-access';
import { SIGNED_IN_GATE_HREF } from './route-access';

const last = (route: string) => route.split('/').pop();

describe('which /auth screen is opening', () => {
  it('knows the name step by its last segment', () => {
    expect(authStackScreen(last(AUTH_ROUTES.Name))).toBe('name');
    expect(authStackScreen(last(AUTH_ROUTES.ResetPassword))).toBe('password');
    expect(authStackScreen(last(AUTH_ROUTES.Forgot))).toBe('password');
    expect(authStackScreen(last(AUTH_ROUTES.SignIn))).toBe('other');
    expect(authStackScreen(undefined)).toBe('other');
  });
});

describe('who may see the /auth screens', () => {
  it('waits for the session', () => {
    expect(authStackAccess({ statusOnArrival: 'loading', screen: 'other', noNameOnArrival: false })).toEqual({
      kind: 'wait',
    });
  });

  it.each(['name', 'password', 'other'] as const)('lets a signed-out user see %s', (screen) => {
    expect(authStackAccess({ statusOnArrival: 'signed-out', screen, noNameOnArrival: false })).toEqual({
      kind: 'allow',
    });
  });

  it('lets a signed-in account change its password (Forgot and Reset password)', () => {
    expect(authStackAccess({ statusOnArrival: 'signed-in', screen: 'password', noNameOnArrival: false })).toEqual({
      kind: 'allow',
    });
  });

  it('sends any other signed-in arrival to the gate', () => {
    expect(authStackAccess({ statusOnArrival: 'signed-in', screen: 'other', noNameOnArrival: true })).toEqual({
      kind: 'redirect',
      href: SIGNED_IN_GATE_HREF,
    });
  });

  it('lets a signed-in account with no name onto the name step (the gate sends it there)', () => {
    expect(authStackAccess({ statusOnArrival: 'signed-in', screen: 'name', noNameOnArrival: true })).toEqual({
      kind: 'allow',
    });
  });

  it('sends an account that has a name to the gate, so a deep link cannot reopen the step', () => {
    expect(authStackAccess({ statusOnArrival: 'signed-in', screen: 'name', noNameOnArrival: false })).toEqual({
      kind: 'redirect',
      href: SIGNED_IN_GATE_HREF,
    });
  });
});
