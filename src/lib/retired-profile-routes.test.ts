import { noticeRoute, pushTapRoute } from './notice-route';
import {
  OWN_PROFILE_ROUTE,
  PROFILE_COMPLETE_LANDING,
  RETIRED_PROFILE_COMPLETE_ROUTE,
  retiredProfileCompleteRouteLanding,
  retiredTrustChecksLanding,
  retiredTrustChecksRouteLanding,
} from './retired-profile-routes';

// The app's tsconfig has no Node types; Jest runs this under Node.
interface FsLike {
  readFileSync(path: string, encoding: 'utf8'): string;
}
interface PathLike {
  join(...parts: string[]): string;
}
declare const __dirname: string;
declare function require(id: 'fs'): FsLike;
declare function require(id: 'path'): PathLike;
const { readFileSync } = require('fs');
const { join } = require('path');

const ROOT = join(__dirname, '..', '..');

describe('the retired trust checks page', () => {
  it("opens the owner's own profile without an id", () => {
    expect(OWN_PROFILE_ROUTE).toBe('/(tabs)/me');
    expect(retiredTrustChecksLanding(undefined)).toBe('/(tabs)/me');
    expect(retiredTrustChecksLanding('  ')).toBe('/(tabs)/me');
  });

  it("opens the talent's profile with an id", () => {
    expect(retiredTrustChecksLanding('t1')).toBe('/profiles/talent/t1');
    expect(retiredTrustChecksLanding('a b')).toBe('/profiles/talent/a%20b');
  });

  it('reads a full route, query included', () => {
    expect(retiredTrustChecksRouteLanding('/trust-checks')).toBe('/(tabs)/me');
    expect(retiredTrustChecksRouteLanding('/trust-checks?id=t9')).toBe('/profiles/talent/t9');
    expect(retiredTrustChecksRouteLanding('/trust-checks?from=notice')).toBe('/(tabs)/me');
    expect(retiredTrustChecksRouteLanding('/trust-checksum')).toBeNull();
    expect(retiredTrustChecksRouteLanding('/profiles/talent/t1')).toBeNull();
  });
});

describe('the retired Complete your profile page', () => {
  it('opens Edit profile, whatever the link carried', () => {
    expect(RETIRED_PROFILE_COMPLETE_ROUTE).toBe('/profile-complete');
    expect(PROFILE_COMPLETE_LANDING).toBe('/profile-edit');
    expect(retiredProfileCompleteRouteLanding('/profile-complete')).toBe('/profile-edit');
    expect(retiredProfileCompleteRouteLanding('/profile-complete?from=notice')).toBe('/profile-edit');
    expect(retiredProfileCompleteRouteLanding('/profile-completed')).toBeNull();
    expect(retiredProfileCompleteRouteLanding('/profile-edit')).toBeNull();
  });

  it('a notice or push naming it opens Edit profile', () => {
    expect(noticeRoute('/profile-complete')).toBe('/profile-edit');
    expect(pushTapRoute({ actionRoute: '/profile-complete?x=1' })).toBe('/profile-edit');
  });

  it('its route still exists and redirects, never a 404', () => {
    const route = readFileSync(join(ROOT, 'app', 'profile-complete.tsx'), 'utf8');
    expect(route).toContain('RetiredProfileCompleteRedirect');
    const redirect = readFileSync(join(ROOT, 'src/screens/retired/RetiredProfileCompleteRedirect.tsx'), 'utf8');
    expect(redirect).toContain('<Redirect href={PROFILE_COMPLETE_LANDING as never} />');
  });
});
