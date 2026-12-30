import { Roles } from '../shared/enums';
import { PRODUCER_PROJECTS_ROUTE } from './producer-onboarding-flow';
import {
  isRetiredTapeNoticeType,
  isRetiredTapeRoute,
  RETIRED_TAPES_ROUTE,
  retiredTapeLanding,
  TALENT_APPLICATIONS_ROUTE,
} from './retired-tape-routes';
import { homeHrefForRole } from './route-access';

// The app's tsconfig has no Node types; Jest runs this under Node, so the
// module it reads files with is typed here, narrowly (as in notice-route.test).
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

describe('retiredTapeLanding', () => {
  it('opens the talent applications list for a talent', () => {
    expect(TALENT_APPLICATIONS_ROUTE).toBe('/my-applications');
    expect(retiredTapeLanding(Roles.TALENT)).toBe(TALENT_APPLICATIONS_ROUTE);
  });

  it('opens Projects, where applicants are reviewed, for a producer', () => {
    expect(retiredTapeLanding(Roles.PRODUCER)).toBe(PRODUCER_PROJECTS_ROUTE);
  });

  it('sends any other account to its own home', () => {
    expect(retiredTapeLanding(Roles.ADMIN)).toBe(homeHrefForRole(Roles.ADMIN));
    expect(retiredTapeLanding(null)).toBe(homeHrefForRole(null));
    expect(retiredTapeLanding(undefined)).toBe(homeHrefForRole(undefined));
  });

  it('lands on screens that exist', () => {
    expect(existsSync(join(APP, '(tabs)', 'applications.tsx'))).toBe(true);
    expect(existsSync(join(APP, '(tabs)', 'projects', 'index.tsx'))).toBe(true);
  });
});

describe('isRetiredTapeRoute', () => {
  it.each([
    '/tapes',
    '/tapes/',
    '/tapes?tab=requests',
    '/tapes/record/r1',
    '/tapes/review/r1',
    '/tape-requests',
    '/tape-requests/r1',
    '/tape-requests/sides/r1',
    '/(tabs)/tapes',
  ])('matches %s', (route) => {
    expect(isRetiredTapeRoute(route)).toBe(true);
  });

  it.each(['/tapes-x', '/tape-requestsx/r1', '/applications/a1', '/(tabs)/applications', 'tapes', ''])(
    'leaves %s alone',
    (route) => {
      expect(isRetiredTapeRoute(route)).toBe(false);
    },
  );

  it('is false for anything that is not a string', () => {
    for (const value of [null, undefined, 42, {}, []]) expect(isRetiredTapeRoute(value)).toBe(false);
  });
});

describe('isRetiredTapeNoticeType', () => {
  it.each(['TAPE_REQUESTED', 'TAPE_SUBMITTED', 'TAPE_DECLINED', 'TAPE_CANCELLED', 'TAPE_SOMETHING_NEW'])(
    'matches %s',
    (type) => {
      expect(isRetiredTapeNoticeType(type)).toBe(true);
    },
  );

  it.each(['BOOKING_ISSUED', 'APPLICATION_TAPE', 'tape_requested', '', null, undefined, 7])(
    'leaves %s alone',
    (type) => {
      expect(isRetiredTapeNoticeType(type)).toBe(false);
    },
  );
});

// There are no screen render tests in this app, so the source is the contract
// (as in modal-routes.test): each old tape URL must resolve to a redirect.
describe('the retired tape route files', () => {
  const REDIRECTS = [
    ['tapes', 'index.tsx'],
    ['tapes', '[...rest].tsx'],
    ['tape-requests', 'index.tsx'],
    ['tape-requests', '[...rest].tsx'],
  ];

  it.each(REDIRECTS)('app/%s/%s only renders the redirect', (dir, file) => {
    const path = join(APP, dir, file);
    expect(existsSync(path)).toBe(true);
    expect(readFileSync(path, 'utf8')).toMatch(/export default RetiredTapeRedirect;/);
  });

  it('keeps the notice target and removes the old screens', () => {
    expect(RETIRED_TAPES_ROUTE).toBe('/tapes');
    expect(existsSync(join(APP, '(tabs)', 'tapes.tsx'))).toBe(false);
    expect(existsSync(join(APP, 'tapes', 'record'))).toBe(false);
    expect(existsSync(join(APP, 'tapes', 'review'))).toBe(false);
    expect(existsSync(join(APP, 'tape-requests', '[id].tsx'))).toBe(false);
    expect(existsSync(join(APP, 'tape-requests', 'sides'))).toBe(false);
  });
});
