import {
  INTRO_NEXT_ROUTE,
  INTRO_ROUTE,
  nextSignedOutSinceLaunch,
  signedOutEntryRoute,
} from './intro-gate';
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
    expect(signedOutEntryRoute({ introSeen: false, signedOutSinceLaunch: true })).toBe(INTRO_ROUTE);
  });

  it('once Skip or Get Started was pressed: straight to the entry screen', () => {
    expect(signedOutEntryRoute({ introSeen: true, signedOutSinceLaunch: true })).toBe(
      INTRO_NEXT_ROUTE,
    );
  });

  // A session that expires (a 401 the refresh cannot fix) is a sign-in to
  // redo, not a first launch: the entry screen, never the photos.
  it('a session lost after launch goes to the entry screen, even if the intro is unseen', () => {
    expect(signedOutEntryRoute({ introSeen: false, signedOutSinceLaunch: false })).toBe(
      INTRO_NEXT_ROUTE,
    );
    expect(signedOutEntryRoute({ introSeen: true, signedOutSinceLaunch: false })).toBe(
      INTRO_NEXT_ROUTE,
    );
  });
});

describe('nextSignedOutSinceLaunch (the latch behind signedOutSinceLaunch)', () => {
  it('stays unknown while the session is still loading', () => {
    expect(nextSignedOutSinceLaunch(null, 'loading')).toBeNull();
  });

  it('latches the first settled status', () => {
    expect(nextSignedOutSinceLaunch(null, 'signed-out')).toBe(true);
    expect(nextSignedOutSinceLaunch(null, 'signed-in')).toBe(false);
  });

  it('a launch that was signed in never counts as signed out, even after a flip', () => {
    expect(nextSignedOutSinceLaunch(false, 'signed-out')).toBe(false);
    expect(nextSignedOutSinceLaunch(false, 'loading')).toBe(false);
  });

  it('a sign-in during a signed-out launch ends it', () => {
    expect(nextSignedOutSinceLaunch(true, 'signed-in')).toBe(false);
    expect(nextSignedOutSinceLaunch(true, 'signed-out')).toBe(true);
  });

  it('expired at launch: hydrated signed in, then cleared, goes to the entry screen', () => {
    let latch = nextSignedOutSinceLaunch(null, 'signed-in');
    latch = nextSignedOutSinceLaunch(latch, 'signed-out');
    expect(signedOutEntryRoute({ introSeen: false, signedOutSinceLaunch: latch === true })).toBe(
      INTRO_NEXT_ROUTE,
    );
  });
});
