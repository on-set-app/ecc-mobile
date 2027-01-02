import {
  bellRowRoute,
  noticeRoute,
  pushTapRoute,
  RETIRED_APPLICATIONS_TAB_ROUTE,
  RETIRED_CALENDAR_ROUTE,
  PRIVACY_ROUTE,
  RETIRED_PLAN_LANDING,
  RETIRED_PLAN_ROUTE,
  RETIRED_SHARE_VISIBILITY_ROUTE,
  RETIRED_SAVED_SEARCH_NOTICE_TYPE,
  RETIRED_SAVED_SEARCHES_ROUTE,
  RETIRED_SAVED_SEARCHES_SEGMENT_ROUTE,
  SAVED_ROLES_ROUTE,
} from './notice-route';
import { INVITE_FRIENDS_ROUTE } from './referral-routes';
import { RETIRED_TAPES_ROUTE } from './retired-tape-routes';
import {
  VERIFY_IDENTITY_ROUTE,
  VERIFY_IDENTITY_START_ROUTE,
  VERIFY_PRODUCER_IDENTITY_ROUTE,
  VERIFY_PRODUCER_ROUTE,
  VERIFY_PRODUCER_SUBMIT_ROUTE,
} from './verification-routes';

// The app's tsconfig has no Node types; Jest runs this under Node, so the two
// modules it reads files with are typed here, narrowly (as in modal-routes.test).
interface FsLike {
  existsSync(path: string): boolean;
  readFileSync(path: string, encoding: 'utf8'): string;
}
interface PathLike {
  join(...parts: string[]): string;
}
declare const __dirname: string;
declare function require(id: 'fs'): FsLike;
declare function require(id: 'path'): PathLike;
const { existsSync, readFileSync } = require('fs');
const { join } = require('path');

const APP = join(__dirname, '..', '..', 'app');

describe('the verification notice routes are a wire contract', () => {
  it('keeps the strings the server and round-3 builds use', () => {
    expect(VERIFY_PRODUCER_ROUTE).toBe('/verify-producer');
    expect(VERIFY_IDENTITY_ROUTE).toBe('/verify-identity');
  });

  // There are no screen render tests in this app, so the source is the
  // contract (as in modal-routes.test): the notice route must resolve to the
  // status page and the form must live behind it.
  it.each([
    [VERIFY_PRODUCER_ROUTE, VERIFY_PRODUCER_SUBMIT_ROUTE],
    [VERIFY_IDENTITY_ROUTE, VERIFY_IDENTITY_START_ROUTE],
    [VERIFY_PRODUCER_ROUTE, VERIFY_PRODUCER_IDENTITY_ROUTE],
  ])('%s is the status page and %s is the form behind it', (statusRoute, formRoute) => {
    expect(existsSync(join(APP, `${statusRoute}.tsx`))).toBe(false);
    const status = readFileSync(join(APP, statusRoute, 'index.tsx'), 'utf8');
    expect(status).toMatch(/\bVerificationStatusScreen\b/);
    expect(existsSync(join(APP, `${formRoute}.tsx`))).toBe(true);
    expect(formRoute.startsWith(`${statusRoute}/`)).toBe(true);
  });
});

describe('noticeRoute', () => {
  it.each([VERIFY_PRODUCER_ROUTE, VERIFY_IDENTITY_ROUTE])('opens the status page for %s', (route) => {
    expect(noticeRoute(route)).toBe(route);
  });

  it('never opens a verification form from a notice', () => {
    expect(noticeRoute(VERIFY_PRODUCER_SUBMIT_ROUTE)).toBe(VERIFY_PRODUCER_ROUTE);
    expect(noticeRoute(VERIFY_IDENTITY_START_ROUTE)).toBe(VERIFY_IDENTITY_ROUTE);
    expect(noticeRoute(VERIFY_PRODUCER_IDENTITY_ROUTE)).toBe(VERIFY_PRODUCER_ROUTE);
    expect(noticeRoute(`${VERIFY_PRODUCER_ROUTE}?kind=REFERENCE`)).toBe(VERIFY_PRODUCER_ROUTE);
    expect(noticeRoute(`${VERIFY_IDENTITY_ROUTE}/`)).toBe(VERIFY_IDENTITY_ROUTE);
  });

  it('opens Edit project or the project page for the retired project editing routes', () => {
    expect(noticeRoute('/projects/p1/logistics?mode=edit')).toBe('/projects/p1/edit');
    expect(noticeRoute('/projects/new?id=p1')).toBe('/projects/p1/edit');
    expect(noticeRoute('/projects/p1/settings')).toBe('/projects/p1');
    expect(noticeRoute('/projects/p1/roles')).toBe('/projects/p1');
    expect(noticeRoute('/projects/p1')).toBe('/projects/p1');
  });

  it('passes every other route through untouched', () => {
    expect(noticeRoute('/bookings/b1')).toBe('/bookings/b1');
    expect(noticeRoute('/threads/t1?focus=1')).toBe('/threads/t1?focus=1');
    expect(noticeRoute('/verify-producer-old')).toBe('/verify-producer-old');
  });

  // The Calendar screen was removed (2026-12-12) but the backend did not
  // change, and old notices stay in the bell: its route must land somewhere.
  describe('the retired calendar route', () => {
    const TALENT_HOME = '/(tabs)/hub';

    it('is the string old notices carry, and no screen answers it any more', () => {
      expect(RETIRED_CALENDAR_ROUTE).toBe('/calendar');
      expect(existsSync(join(APP, 'calendar.tsx'))).toBe(false);
      expect(existsSync(join(APP, 'calendar', 'index.tsx'))).toBe(false);
    });

    it('lands on a screen that exists: the talent Home', () => {
      expect(existsSync(join(APP, '(tabs)', 'hub', 'index.tsx'))).toBe(true);
      expect(noticeRoute('/calendar')).toBe(TALENT_HOME);
      expect(noticeRoute('/calendar?day=2026-12-20')).toBe(TALENT_HOME);
      expect(noticeRoute('/calendar/2026-12-20')).toBe(TALENT_HOME);
    });

    it('does the same from a push tap and from a bell row', () => {
      expect(pushTapRoute({ type: 'SHOOT_REMINDER', actionRoute: '/calendar' })).toBe(TALENT_HOME);
      expect(bellRowRoute({ actionRoute: '/calendar' })).toBe(TALENT_HOME);
    });

    it('leaves routes that merely start with the same letters alone', () => {
      expect(noticeRoute('/calendar-sync')).toBe('/calendar-sync');
    });
  });

  // The talent bar lost its Applications tab (Today · Roles · Messages ·
  // Profile): the list is a pushed screen now, reached from Roles.
  describe('the retired Applications tab route', () => {
    it('opens My applications, a screen that exists', () => {
      expect(RETIRED_APPLICATIONS_TAB_ROUTE).toBe('/(tabs)/applications');
      expect(existsSync(join(APP, 'my-applications', 'index.tsx'))).toBe(true);
      expect(noticeRoute('/(tabs)/applications')).toBe('/my-applications');
      expect(bellRowRoute({ actionRoute: '/(tabs)/applications' })).toBe('/my-applications');
    });

    it('keeps the segment an invitations notice asks for', () => {
      expect(noticeRoute('/(tabs)/applications?segment=invitations')).toBe(
        '/my-applications?segment=invitations',
      );
      expect(pushTapRoute({ actionRoute: '/(tabs)/applications?segment=invitations' })).toBe(
        '/my-applications?segment=invitations',
      );
    });

    it('leaves the old route file registered (NativeTabs then shows the first tab)', () => {
      expect(existsSync(join(APP, '(tabs)', 'applications.tsx'))).toBe(true);
    });
  });

  // The tab bar is NativeTabs: a route in app/(tabs) with no tab is never
  // shown (it opens the first tab), so the old redirect routes are rewritten
  // to where their redirect went.
  describe('routes of the tab folder that are not tabs', () => {
    it('opens My applications for the bare /applications, keeping its query', () => {
      expect(noticeRoute('/applications')).toBe('/my-applications');
      expect(noticeRoute('/applications?segment=invitations')).toBe('/my-applications?segment=invitations');
    });

    it('opens each role’s applications for the old Bookings tab, through the role-neutral redirect', () => {
      expect(RETIRED_TAPES_ROUTE).toBe('/tapes');
      expect(existsSync(join(APP, 'tapes', 'index.tsx'))).toBe(true);
      expect(noticeRoute('/(tabs)/bookings')).toBe(RETIRED_TAPES_ROUTE);
      expect(noticeRoute('/bookings')).toBe(RETIRED_TAPES_ROUTE);
      expect(pushTapRoute({ actionRoute: '/(tabs)/bookings' })).toBe(RETIRED_TAPES_ROUTE);
      expect(bellRowRoute({ actionRoute: '/(tabs)/bookings?folder=past' })).toBe(RETIRED_TAPES_ROUTE);
    });

    it('opens Me for the old /(tabs) and /(tabs)/index', () => {
      expect(existsSync(join(APP, '(tabs)', 'me', 'index.tsx'))).toBe(true);
      expect(noticeRoute('/(tabs)')).toBe('/(tabs)/me');
      expect(noticeRoute('/(tabs)/index')).toBe('/(tabs)/me');
      expect(pushTapRoute({ actionRoute: '/(tabs)/index' })).toBe('/(tabs)/me');
    });

    it('leaves a single application or booking, and the real tabs, alone', () => {
      expect(noticeRoute('/applications/a1')).toBe('/applications/a1');
      expect(noticeRoute('/bookings/b1')).toBe('/bookings/b1');
      expect(noticeRoute('/bookings/b1?tab=call')).toBe('/bookings/b1?tab=call');
      for (const tab of ['/(tabs)/hub', '/(tabs)/explore', '/(tabs)/projects', '/(tabs)/me']) {
        expect(noticeRoute(tab)).toBe(tab);
      }
    });
  });

  // Plans are hidden (Pro will be sold through the app stores later): the
  // plan screens are gone and their routes only redirect to Settings.
  describe('the retired plan routes', () => {
    it('open Settings, a screen that exists', () => {
      expect(RETIRED_PLAN_ROUTE).toBe('/plan');
      expect(RETIRED_PLAN_LANDING).toBe('/settings');
      expect(existsSync(join(APP, 'settings.tsx'))).toBe(true);
      for (const route of ['/plan', '/plan?from=notice', '/plan/confirm?plan=PRO', '/plan/updated']) {
        expect(noticeRoute(route)).toBe('/settings');
        expect(pushTapRoute({ actionRoute: route })).toBe('/settings');
        expect(bellRowRoute({ actionRoute: route })).toBe('/settings');
      }
    });

    it('leaves other routes that start the same way alone', () => {
      expect(noticeRoute('/planner')).toBe('/planner');
    });

    it('leaves the old routes answering, as redirects, for links that skip this fold', () => {
      expect(existsSync(join(APP, 'plan', 'index.tsx'))).toBe(true);
      expect(existsSync(join(APP, 'plan', '[...rest].tsx'))).toBe(true);
      expect(existsSync(join(APP, 'plan', 'confirm.tsx'))).toBe(false);
      expect(existsSync(join(APP, 'plan', 'updated.tsx'))).toBe(false);
    });
  });

  // The trust checks page was retired with the profile redesign.
  describe('the retired trust checks page', () => {
    it("opens My profile, or the talent's profile it named", () => {
      expect(noticeRoute('/trust-checks')).toBe('/(tabs)/me');
      expect(pushTapRoute({ actionRoute: '/trust-checks?id=t1' })).toBe('/profiles/talent/t1');
      expect(bellRowRoute({ actionRoute: '/trust-checks' })).toBe('/(tabs)/me');
    });

    it('leaves the old route answering, as a redirect, for links that skip this fold', () => {
      expect(existsSync(join(APP, 'trust-checks.tsx'))).toBe(true);
    });
  });

  // Share & visibility was folded into Privacy & security.
  describe('the retired share & visibility route', () => {
    it('opens Privacy & security, a screen that exists', () => {
      expect(RETIRED_SHARE_VISIBILITY_ROUTE).toBe('/share-visibility');
      expect(PRIVACY_ROUTE).toBe('/privacy');
      expect(existsSync(join(APP, 'privacy.tsx'))).toBe(true);
      expect(existsSync(join(APP, 'share-visibility.tsx'))).toBe(true);
      for (const route of ['/share-visibility', '/share-visibility?from=notice']) {
        expect(noticeRoute(route)).toBe('/privacy');
        expect(pushTapRoute({ actionRoute: route })).toBe('/privacy');
        expect(bellRowRoute({ actionRoute: route })).toBe('/privacy');
      }
    });
  });

  it('has nowhere to go without a route', () => {
    for (const value of [null, undefined, '', 42, {}]) expect(noticeRoute(value)).toBeNull();
  });
});

// Self-tapes were removed (2026-12-18) but the backend still sends tape
// notices, and old ones stay in the bell. They open the role-neutral /tapes
// redirect, which picks Applications by role (retired-tape-routes).
describe('retired tape notices', () => {
  const TAPE_TYPES = ['TAPE_REQUESTED', 'TAPE_SUBMITTED', 'TAPE_DECLINED', 'TAPE_CANCELLED', 'TAPE_FOO'];
  const ANY_ROUTES = [null, '/tape-requests/r1', '/applications/a1', '/my-applications/a1'];

  it.each(TAPE_TYPES)('a %s push opens the tape redirect whatever its route', (type) => {
    for (const actionRoute of ANY_ROUTES) {
      expect(pushTapRoute({ type, actionRoute, subjectId: 'r1' })).toBe(RETIRED_TAPES_ROUTE);
    }
  });

  it.each(TAPE_TYPES)('a %s bell row opens the tape redirect whatever its route', (type) => {
    for (const actionRoute of ANY_ROUTES) {
      expect(bellRowRoute({ type, actionRoute })).toBe(RETIRED_TAPES_ROUTE);
    }
  });

  it.each([
    '/tape-requests/r1',
    '/tape-requests/sides/r1',
    '/tapes/record/r1',
    '/tapes/review/r1',
    '/(tabs)/tapes',
    '/tapes',
  ])('an old tape route %s opens the tape redirect, with or without a type', (actionRoute) => {
    expect(noticeRoute(actionRoute)).toBe(RETIRED_TAPES_ROUTE);
    expect(pushTapRoute({ actionRoute })).toBe(RETIRED_TAPES_ROUTE);
    expect(bellRowRoute({ type: 'APPLICATION_SHORTLISTED', actionRoute })).toBe(RETIRED_TAPES_ROUTE);
  });

  it('leaves other routes untouched', () => {
    expect(noticeRoute('/applications/a1')).toBe('/applications/a1');
    expect(noticeRoute('/tapes-archive')).toBe('/tapes-archive');
    expect(bellRowRoute({ type: 'BOOKING_ISSUED', actionRoute: '/bookings/b1' })).toBe('/bookings/b1');
  });
});

// Saved searches were removed (talents keep Saved roles). Old notices stay
// in the bell and old links exist: each opens Saved roles.
describe('retired saved-search notices and links', () => {
  it('are the strings old notices and builds carry', () => {
    expect(RETIRED_SAVED_SEARCH_NOTICE_TYPE).toBe('SAVED_SEARCH_MATCH');
    expect(RETIRED_SAVED_SEARCHES_ROUTE).toBe('/saved-searches');
    expect(RETIRED_SAVED_SEARCHES_SEGMENT_ROUTE).toBe('/saved?seg=searches');
  });

  it('land on Saved roles, a screen that exists', () => {
    expect(SAVED_ROLES_ROUTE).toBe('/saved');
    expect(existsSync(join(APP, 'saved.tsx'))).toBe(true);
  });

  it('a SAVED_SEARCH_MATCH push or bell row opens Saved roles whatever its route', () => {
    for (const actionRoute of [null, '/saved?seg=searches', '/saved-searches/edit?id=s1', '/(tabs)/explore']) {
      expect(pushTapRoute({ type: 'SAVED_SEARCH_MATCH', actionRoute })).toBe('/saved');
      expect(bellRowRoute({ type: 'SAVED_SEARCH_MATCH', subjectType: 'saved_search', subjectId: 's1', actionRoute })).toBe(
        '/saved',
      );
    }
  });

  it.each(['/saved?seg=searches', '/saved-searches', '/saved-searches/edit', '/saved-searches/edit?id=s1'])(
    'an old saved-search route %s opens Saved roles, with or without a type',
    (actionRoute) => {
      expect(noticeRoute(actionRoute)).toBe('/saved');
      expect(pushTapRoute({ actionRoute })).toBe('/saved');
      expect(bellRowRoute({ type: 'ROLE_MATCHED', actionRoute })).toBe('/saved');
    },
  );

  it('leaves Saved roles and look-alike routes alone', () => {
    expect(noticeRoute('/saved')).toBe('/saved');
    expect(noticeRoute('/saved-talent')).toBe('/saved-talent');
    expect(noticeRoute('/saved-searches-archive')).toBe('/saved-searches-archive');
  });

  it('keeps the old routes answering with a redirect, for links that skip this fold', () => {
    expect(existsSync(join(APP, 'saved-searches', 'edit.tsx'))).toBe(false);
    for (const file of ['index.tsx', '[...rest].tsx']) {
      const source = readFileSync(join(APP, 'saved-searches', file), 'utf8');
      expect(source).toMatch(/\bRetiredSavedSearchRedirect\b/);
    }
  });
});

describe('pushTapRoute (push tap)', () => {
  it.each([
    ['VERIFICATION_APPROVED', VERIFY_PRODUCER_ROUTE],
    ['VERIFICATION_REJECTED', VERIFY_PRODUCER_ROUTE],
    ['VERIFICATION_APPROVED', VERIFY_IDENTITY_ROUTE],
    ['VERIFICATION_REJECTED', VERIFY_IDENTITY_ROUTE],
    // Round 4 set 2: the approval is about to run out, or has.
    ['PRODUCER_VERIFICATION_EXPIRING', VERIFY_PRODUCER_ROUTE],
    ['PRODUCER_VERIFICATION_EXPIRED', VERIFY_PRODUCER_ROUTE],
    // The route decides, not the type: one this build has never heard of still opens.
    ['PRODUCER_VERIFICATION_SOMETHING_NEW', VERIFY_PRODUCER_ROUTE],
  ])('%s with actionRoute %s opens the status page', (type, actionRoute) => {
    expect(pushTapRoute({ type, actionRoute, subjectId: 'v1', subjectType: 'VERIFICATION' })).toBe(actionRoute);
  });

  it('ignores a payload without a usable route', () => {
    expect(pushTapRoute(undefined)).toBeNull();
    expect(pushTapRoute(null)).toBeNull();
    expect(pushTapRoute('x')).toBeNull();
    expect(pushTapRoute({})).toBeNull();
    expect(pushTapRoute({ actionRoute: null })).toBeNull();
  });
});

describe('bellRowRoute (notifications list row)', () => {
  it.each([VERIFY_PRODUCER_ROUTE, VERIFY_IDENTITY_ROUTE])('a verification row opens %s', (actionRoute) => {
    expect(bellRowRoute({ actionRoute })).toBe(actionRoute);
  });

  it('a row without a route goes nowhere', () => {
    expect(bellRowRoute({ actionRoute: null })).toBeNull();
  });
});

// Talent referral program (docs/referral/CONTRACT.md §6): the seat-earned
// notice opens Invite friends, from a push tap and from a bell row.
describe('REFERRAL_SEAT_EARNED', () => {
  it('opens Invite friends, a screen that exists', () => {
    expect(INVITE_FRIENDS_ROUTE).toBe('/invite-friends');
    expect(existsSync(join(APP, 'invite-friends.tsx'))).toBe(true);
  });

  it('from a push tap that carries the route', () => {
    expect(pushTapRoute({ actionRoute: INVITE_FRIENDS_ROUTE, seatsLeft: 4 })).toBe(INVITE_FRIENDS_ROUTE);
  });

  it('from a push tap or a bell row that only carries the type', () => {
    expect(pushTapRoute({ type: 'REFERRAL_SEAT_EARNED', actionRoute: null })).toBe(INVITE_FRIENDS_ROUTE);
    expect(bellRowRoute({ type: 'REFERRAL_SEAT_EARNED', actionRoute: null })).toBe(INVITE_FRIENDS_ROUTE);
  });

  it('whatever route the server named for it', () => {
    expect(bellRowRoute({ type: 'REFERRAL_SEAT_EARNED', actionRoute: '/me/referrals' })).toBe(
      INVITE_FRIENDS_ROUTE,
    );
  });

  it('leaves other types to their route', () => {
    expect(bellRowRoute({ type: 'BOOKING_ISSUED', actionRoute: '/bookings/b1' })).toBe('/bookings/b1');
  });
});

// Round 4 set 3 (SET3-CONTRACT §4.4): the neutral "no longer available"
// notice opens the producer's project from its actionRoute; no type mapping.
describe('TALENT_UNAVAILABLE', () => {
  it('opens the project, a screen that exists', () => {
    expect(existsSync(join(APP, 'projects', '[id]', 'index.tsx'))).toBe(true);
    expect(bellRowRoute({ type: 'TALENT_UNAVAILABLE', actionRoute: '/projects/p1' })).toBe('/projects/p1');
    expect(pushTapRoute({ type: 'TALENT_UNAVAILABLE', actionRoute: '/projects/p1' })).toBe('/projects/p1');
  });
});

// UX phase B6: the team notices open screens this build has, from their
// actionRoute alone.
describe('project team notices', () => {
  it('PROJECT_TEAM_INVITE opens the invitations', () => {
    expect(existsSync(join(APP, 'project-invites.tsx'))).toBe(true);
    expect(bellRowRoute({ type: 'PROJECT_TEAM_INVITE', actionRoute: '/project-invites' })).toBe('/project-invites');
    expect(pushTapRoute({ type: 'PROJECT_TEAM_INVITE', actionRoute: '/project-invites' })).toBe('/project-invites');
  });

  it('PROJECT_TEAM_JOINED opens the project team', () => {
    expect(existsSync(join(APP, 'projects', '[id]', 'team.tsx'))).toBe(true);
    expect(bellRowRoute({ type: 'PROJECT_TEAM_JOINED', actionRoute: '/projects/p1/team' })).toBe('/projects/p1/team');
  });
});

// ecc-backend #33: some notices carry a User id as subjectId. A notice is
// routed by actionRoute (or a known type) only, so a User id can never be
// turned into a profile route.
describe('notices never route by subjectId', () => {
  const userId = 'usr_123';

  it('ignores subjectType "profile" (talent or producer is not said)', () => {
    const notice = { type: 'PROFILE_VIEWED', subjectType: 'profile', subjectId: userId, actionRoute: null };
    expect(bellRowRoute(notice)).toBeNull();
    expect(pushTapRoute(notice)).toBeNull();
  });

  it('routes REFERRAL_SEAT_EARNED to Invite friends, never by its subjectId', () => {
    const notice = { type: 'REFERRAL_SEAT_EARNED', subjectType: 'profile', subjectId: userId, actionRoute: null };
    expect(bellRowRoute(notice)).toBe(INVITE_FRIENDS_ROUTE);
    expect(pushTapRoute(notice)).toBe(INVITE_FRIENDS_ROUTE);
  });

  it('routes ROLE_MATCHED by its actionRoute, not its application subject', () => {
    const notice = { type: 'ROLE_MATCHED', subjectType: 'application', subjectId: 'role_1', roleId: 'role_1' };
    expect(bellRowRoute({ ...notice, actionRoute: '/roles/role_1' })).toBe('/roles/role_1');
    expect(bellRowRoute({ ...notice, actionRoute: null })).toBeNull();
    expect(pushTapRoute({ ...notice, actionRoute: '/roles/role_1' })).toBe('/roles/role_1');
    expect(pushTapRoute(notice)).toBeNull();
  });

  it('never builds a profile route on its own', () => {
    for (const type of ['ROLE_MATCHED', 'REFERRAL_SEAT_EARNED', 'TALENT_UNAVAILABLE', undefined]) {
      const route = noticeRoute(undefined, type);
      expect(route === null || !route.startsWith('/profiles/')).toBe(true);
    }
  });
});

// Simplification step 2 (ecc-backend #41): to a producer whose booking a
// talent's block cancelled. Opens the application, never says why.
describe('PRODUCER_BOOKING_CANCELLED', () => {
  const type = 'PRODUCER_BOOKING_CANCELLED';

  it('opens the server’s route, a screen that exists', () => {
    expect(existsSync(join(APP, 'applications', '[id].tsx'))).toBe(true);
    expect(bellRowRoute({ type, actionRoute: '/applications/a1' })).toBe('/applications/a1');
    expect(pushTapRoute({ type, actionRoute: '/applications/a1' })).toBe('/applications/a1');
  });

  it('falls back to the application when the server named no route', () => {
    expect(pushTapRoute({ type, applicationId: 'a1' })).toBe('/applications/a1');
    expect(bellRowRoute({ type, actionRoute: null, subjectType: 'application', subjectId: 'a1' })).toBe(
      '/applications/a1',
    );
  });

  it('builds no route from another subject, or for another type', () => {
    expect(bellRowRoute({ type, actionRoute: null, subjectType: 'booking', subjectId: 'b1' })).toBeNull();
    expect(pushTapRoute({ type: 'BOOKING_CANCELLED', applicationId: 'a1' })).toBeNull();
    expect(pushTapRoute({ type, applicationId: '' })).toBeNull();
  });
});
