import { Roles } from '../shared/enums';
import { PRODUCER_PROJECTS_ROUTE } from './producer-onboarding-flow';
import {
  ACCOUNT_TAB_HREF,
  homeHrefForRole,
  PRODUCER_HOME_HREF,
  TALENT_HOME_HREF,
  resolveRouteAccess,
  resolveSignedOutScreenAccess,
  sessionStatusOnArrival,
  SIGNED_IN_GATE_HREF,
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
    ).toEqual({ kind: 'redirect', href: '/(tabs)/projects', reason: 'wrong-role' });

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
    // A talent screen may have a closer producer equivalent than Projects.
    expect(
      resolveRouteAccess({
        status: 'signed-in',
        role: Roles.PRODUCER,
        roleConfirmed: true,
        requiredRole: Roles.TALENT,
        wrongRoleHref: '/(tabs)/bookings',
      }),
    ).toEqual({ kind: 'redirect', href: '/(tabs)/bookings', reason: 'wrong-role' });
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
  it('lands talent on Home (Today)', () => {
    expect(homeHrefForRole(Roles.TALENT)).toBe('/(tabs)/hub');
    expect(homeHrefForRole(Roles.TALENT)).toBe(TALENT_HOME_HREF);
  });

  it('lands a producer on Projects, their first tab, not on Account', () => {
    expect(homeHrefForRole(Roles.PRODUCER)).toBe('/(tabs)/projects');
    expect(homeHrefForRole(Roles.PRODUCER)).toBe(PRODUCER_HOME_HREF);
    expect(homeHrefForRole(Roles.PRODUCER)).not.toBe(ACCOUNT_TAB_HREF);
  });

  it('is the tab under Create project at the end of producer sign-up', () => {
    expect(PRODUCER_HOME_HREF).toBe(PRODUCER_PROJECTS_ROUTE);
  });

  it('lands a session with neither role on the tab both roles have', () => {
    // Me lives at /me, not `/` — `/` is the root gate, so a reload on Me
    // used to bounce through it to Home.
    expect(homeHrefForRole(null)).toBe('/(tabs)/me');
    expect(homeHrefForRole(undefined)).toBe(ACCOUNT_TAB_HREF);
    expect(homeHrefForRole('ADMIN' as never)).toBe(ACCOUNT_TAB_HREF);
  });

  // The role each home tab's own guard requires, written out here rather
  // than derived from homeHrefForRole: app/(tabs)/hub/index.tsx exports
  // withTalentRoute(HubScreen), app/(tabs)/projects/index.tsx exports
  // withProducerRoute(ProjectsTab), and app/(tabs)/me/index.tsx has no role guard.
  const HOME_GUARDS = [
    { href: '/(tabs)/hub', requiredRole: Roles.TALENT },
    { href: '/(tabs)/projects', requiredRole: Roles.PRODUCER },
    { href: '/(tabs)/me', requiredRole: null },
  ] as const;

  it.each([
    ['talent', Roles.TALENT],
    ['producer', Roles.PRODUCER],
    ['neither role', null],
  ] as const)('the %s home passes its own guard instead of bouncing again', (_name, role) => {
    const home = HOME_GUARDS.find((entry) => entry.href === homeHrefForRole(role));
    expect(home).toBeDefined();
    expect(
      resolveRouteAccess({
        status: 'signed-in',
        role,
        roleConfirmed: true,
        requiredRole: home?.requiredRole,
      }),
    ).toEqual({ kind: 'allow' });
  });
});

describe('resolveSignedOutScreenAccess (/intro, /auth/*)', () => {
  it('waits while the session is still hydrating', () => {
    expect(resolveSignedOutScreenAccess('loading')).toEqual({ kind: 'wait' });
  });

  it('renders for a signed-out arrival', () => {
    expect(resolveSignedOutScreenAccess('signed-out')).toEqual({ kind: 'allow' });
  });

  it('sends a signed-in arrival (a deep link) to the root gate', () => {
    expect(SIGNED_IN_GATE_HREF).toBe('/');
    expect(resolveSignedOutScreenAccess('signed-in')).toEqual({
      kind: 'redirect',
      href: SIGNED_IN_GATE_HREF,
    });
  });
});

describe('sessionStatusOnArrival', () => {
  it('latches the first settled status', () => {
    expect(sessionStatusOnArrival('loading', 'loading')).toBe('loading');
    expect(sessionStatusOnArrival('loading', 'signed-out')).toBe('signed-out');
    expect(sessionStatusOnArrival('loading', 'signed-in')).toBe('signed-in');
  });

  it('ignores the sign-in that happens on the screen itself', () => {
    // Completion navigates away on its own (enterSignedIn); a redirect here
    // would race it.
    expect(sessionStatusOnArrival('signed-out', 'signed-in')).toBe('signed-out');
    expect(resolveSignedOutScreenAccess(sessionStatusOnArrival('signed-out', 'signed-in'))).toEqual(
      { kind: 'allow' },
    );
  });

  it('keeps redirecting an arrival that was signed in', () => {
    expect(sessionStatusOnArrival('signed-in', 'signed-out')).toBe('signed-in');
  });
});
