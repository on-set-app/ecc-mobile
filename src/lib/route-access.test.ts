import { Roles } from '../shared/enums';
import {
  homeHrefForRole,
  resolveRouteAccess,
  ROLE_PICKER_HREF,
  SIGNED_OUT_HREF,
} from './route-access';

describe('resolveRouteAccess', () => {
  it('waits while the session is still hydrating', () => {
    // Redirecting here would bounce every signed-in user off their own deep
    // link on every cold start.
    expect(resolveRouteAccess({ status: 'loading', requiredRole: Roles.TALENT })).toEqual({
      kind: 'wait',
    });
  });

  it('sends a signed-out deep link to welcome (T-11)', () => {
    expect(resolveRouteAccess({ status: 'signed-out' })).toEqual({
      kind: 'redirect',
      href: SIGNED_OUT_HREF,
      reason: 'signed-out',
    });
  });

  it('sends a signed-out deep link to welcome even on a role-scoped screen', () => {
    expect(
      resolveRouteAccess({ status: 'signed-out', requiredRole: Roles.PRODUCER }),
    ).toEqual({ kind: 'redirect', href: SIGNED_OUT_HREF, reason: 'signed-out' });
  });

  it('allows any signed-in user through a screen with no role requirement', () => {
    expect(
      resolveRouteAccess({ status: 'signed-in', role: Roles.PRODUCER, roleConfirmed: true }),
    ).toEqual({ kind: 'allow' });
  });

  it('allows the role the screen belongs to', () => {
    expect(
      resolveRouteAccess({
        status: 'signed-in',
        role: Roles.TALENT,
        roleConfirmed: true,
        requiredRole: Roles.TALENT,
      }),
    ).toEqual({ kind: 'allow' });
  });

  it('sends the other role to their own home instead of "Insufficient role" (V-08)', () => {
    expect(
      resolveRouteAccess({
        status: 'signed-in',
        role: Roles.PRODUCER,
        roleConfirmed: true,
        requiredRole: Roles.TALENT,
      }),
    ).toEqual({ kind: 'redirect', href: '/(tabs)/me', reason: 'wrong-role' });

    expect(
      resolveRouteAccess({
        status: 'signed-in',
        role: Roles.TALENT,
        roleConfirmed: true,
        requiredRole: Roles.PRODUCER,
      }),
    ).toEqual({ kind: 'redirect', href: '/(tabs)/hub', reason: 'wrong-role' });
  });

  it('prefers a screen-supplied landing for the other role', () => {
    // A talent screen may have a closer producer equivalent than Me.
    expect(
      resolveRouteAccess({
        status: 'signed-in',
        role: Roles.PRODUCER,
        roleConfirmed: true,
        requiredRole: Roles.TALENT,
        wrongRoleHref: '/(tabs)/projects',
      }),
    ).toEqual({ kind: 'redirect', href: '/(tabs)/projects', reason: 'wrong-role' });
  });

  it('sends an unconfirmed account type to the picker before anything else', () => {
    // The role is whatever the JWT was minted with; it must not be trusted to
    // pick a home until the user has actually confirmed it.
    expect(
      resolveRouteAccess({
        status: 'signed-in',
        role: Roles.TALENT,
        roleConfirmed: false,
        requiredRole: Roles.TALENT,
      }),
    ).toEqual({ kind: 'redirect', href: ROLE_PICKER_HREF, reason: 'role-unconfirmed' });
  });

  it('treats an absent roleConfirmed as confirmed', () => {
    // Older stored token pairs predate the flag; they are real sessions.
    expect(
      resolveRouteAccess({ status: 'signed-in', role: Roles.TALENT, requiredRole: Roles.TALENT }),
    ).toEqual({ kind: 'allow' });
  });
});

describe('homeHrefForRole', () => {
  it('lands talent on Home and everyone else on Me', () => {
    expect(homeHrefForRole(Roles.TALENT)).toBe('/(tabs)/hub');
    // Me lives at /me, not `/` — `/` is the root gate, so a reload on Me
    // used to bounce through it to Home.
    expect(homeHrefForRole(Roles.PRODUCER)).toBe('/(tabs)/me');
    expect(homeHrefForRole(null)).toBe('/(tabs)/me');
  });
});
