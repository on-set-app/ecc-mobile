import { AUTH_ROUTES } from './auth-routes';
import { authStackAccess, authStackScreen, resetSessionAction } from './auth-stack-access';
import { SIGNED_IN_GATE_HREF } from './route-access';

const last = (route: string) => route.split('/').pop();

describe('which /auth screen is opening', () => {
  it('knows the name step and the reset screen by their last segment', () => {
    expect(authStackScreen(last(AUTH_ROUTES.Name))).toBe('name');
    expect(authStackScreen(last(AUTH_ROUTES.ResetPassword))).toBe('reset');
    expect(authStackScreen(last(AUTH_ROUTES.SignIn))).toBe('other');
    expect(authStackScreen(undefined)).toBe('other');
  });
});

describe('who may see the /auth screens', () => {
  it('waits for the session', () => {
    expect(authStackAccess({ statusOnArrival: 'loading', screen: 'reset' })).toEqual({ kind: 'wait' });
  });

  it.each(['name', 'reset', 'other'] as const)('lets a signed-out user see %s', (screen) => {
    expect(authStackAccess({ statusOnArrival: 'signed-out', screen })).toEqual({ kind: 'allow' });
  });

  it('sends a signed-in arrival to the gate', () => {
    expect(authStackAccess({ statusOnArrival: 'signed-in', screen: 'other' })).toEqual({
      kind: 'redirect',
      href: SIGNED_IN_GATE_HREF,
    });
  });

  it('lets a signed-in account onto the name step (the gate sends it there)', () => {
    expect(authStackAccess({ statusOnArrival: 'signed-in', screen: 'name' })).toEqual({ kind: 'allow' });
  });

  it('asks before a reset link signs a live session out, never dropping the link silently', () => {
    expect(authStackAccess({ statusOnArrival: 'signed-in', screen: 'reset' })).toEqual({
      kind: 'confirmResetSignOut',
    });
  });
});

describe("a reset's session", () => {
  it('is stored only while signed out', () => {
    expect(resetSessionAction('signed-out')).toBe('store');
    expect(resetSessionAction('signed-in')).toBe('keepCurrent');
  });
});
