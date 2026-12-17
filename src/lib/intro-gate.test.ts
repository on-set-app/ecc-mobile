import { INTRO_NEXT_ROUTE, INTRO_ROUTE, signedOutEntryRoute } from './intro-gate';
import { SIGNED_OUT_HREF } from './route-access';

describe('intro gate routes', () => {
  it('names the intro route and hands over to the Sign up / Sign in entry', () => {
    expect(INTRO_ROUTE).toBe('/intro');
    expect(INTRO_NEXT_ROUTE).toBe(SIGNED_OUT_HREF);
    expect(INTRO_NEXT_ROUTE).toBe('/welcome');
  });
});

describe('signedOutEntryRoute', () => {
  it('first launch, signed out: the intro comes before the entry screen', () => {
    expect(signedOutEntryRoute({ introSeen: false })).toBe(INTRO_ROUTE);
  });

  it('once Skip or Get Started was pressed: straight to the entry screen', () => {
    expect(signedOutEntryRoute({ introSeen: true })).toBe(INTRO_NEXT_ROUTE);
  });

  // The regression (owner, 2026-12-17): a device that had signed in before
  // (any build, round 3 included) never got the intro, because the gate also
  // skipped it on the session's legacy `onboarded` flag. Only the intro's own
  // flag decides now; extra fields from an old caller change nothing.
  it('does not skip the intro because the device signed in before', () => {
    const legacyInput = { introSeen: false, everSignedIn: true };
    expect(signedOutEntryRoute(legacyInput)).toBe(INTRO_ROUTE);
  });
});
