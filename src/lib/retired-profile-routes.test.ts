import {
  OWN_PROFILE_ROUTE,
  retiredTrustChecksLanding,
  retiredTrustChecksRouteLanding,
} from './retired-profile-routes';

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
