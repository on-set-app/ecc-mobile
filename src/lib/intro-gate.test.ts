import { nextSignedOutSinceLaunch, welcomeOpeningSlide } from './intro-gate';

const COUNT = 3;

describe('welcomeOpeningSlide', () => {
  it('first launch, signed out: slide 1', () => {
    expect(welcomeOpeningSlide({ introSeen: false, signedOutSinceLaunch: true, count: COUNT })).toBe(0);
  });

  it('once Skip, Get started or Sign in was pressed: the last slide, with Get started and Sign in', () => {
    expect(welcomeOpeningSlide({ introSeen: true, signedOutSinceLaunch: true, count: COUNT })).toBe(2);
  });

  // A session that expires (a 401 the refresh cannot fix) or a sign-out is a
  // sign-in to redo, not a first launch: the last slide, never slide 1.
  it('a session lost or ended after launch opens on the last slide, even if unseen', () => {
    expect(welcomeOpeningSlide({ introSeen: false, signedOutSinceLaunch: false, count: COUNT })).toBe(2);
    expect(welcomeOpeningSlide({ introSeen: true, signedOutSinceLaunch: false, count: COUNT })).toBe(2);
  });

  it('never opens before the first slide', () => {
    expect(welcomeOpeningSlide({ introSeen: true, signedOutSinceLaunch: false, count: 0 })).toBe(0);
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

  it('expired at launch: hydrated signed in, then cleared, opens on the last slide', () => {
    let latch = nextSignedOutSinceLaunch(null, 'signed-in');
    latch = nextSignedOutSinceLaunch(latch, 'signed-out');
    expect(welcomeOpeningSlide({ introSeen: false, signedOutSinceLaunch: latch === true, count: COUNT })).toBe(2);
  });
});
