import { MATCH_TIER_GOOD, MATCH_TIER_STRONG } from '../shared/constants/discovery';
import { deadlineStateOf, hasShootEnded, matchTierOf, visibleMatchTier } from './discover-chips';

describe('matchTierOf', () => {
  it('renders nothing below the good threshold', () => {
    // The deliberate absence of a "weak match" tier. Labelling a role weak
    // discourages a talent from applying for something they may be perfect
    // for on an axis the scorer cannot see.
    expect(matchTierOf(69)).toBe('NONE');
    expect(matchTierOf(0)).toBe('NONE');
  });

  it('maps the two visible bands at their exact boundaries', () => {
    expect(matchTierOf(85)).toBe('STRONG');
    expect(matchTierOf(84)).toBe('GOOD');
    expect(matchTierOf(70)).toBe('GOOD');
  });

  it('treats a null score as no data, not as a weak match', () => {
    // Null happens when the caller has no talent profile. Rendering the
    // weak tier would put a discouraging chip on every card for a producer
    // browsing the talent surface.
    expect(matchTierOf(null)).toBe('NONE');
    expect(matchTierOf(undefined)).toBe('NONE');
  });
});

describe('deadlineStateOf', () => {
  const now = new Date('2026-08-07T12:00:00Z');

  it('returns null when the project has no deadline', () => {
    expect(deadlineStateOf(null, now)).toBeNull();
    expect(deadlineStateOf(undefined, now)).toBeNull();
  });

  it('rounds up, so a day and a quarter reads as two days', () => {
    // Flooring would tell a talent they have one day when they have closer
    // to one and a half — an error that always runs against them.
    const state = deadlineStateOf('2026-08-08T18:00:00Z', now)!;
    expect(state.days).toBe(2);
    expect(state.urgent).toBe(true);
  });

  it('marks the final two days urgent and anything beyond not', () => {
    expect(deadlineStateOf('2026-08-09T11:00:00Z', now)!.urgent).toBe(true);
    expect(deadlineStateOf('2026-08-12T12:00:00Z', now)!.urgent).toBe(false);
  });

  it('reports a passed deadline as expired and not urgent', () => {
    // Expired is a different state from urgent — the UI says "closed",
    // not "hurry". Showing a countdown on a dead call wastes a tap.
    const state = deadlineStateOf('2026-08-06T12:00:00Z', now)!;
    expect(state.expired).toBe(true);
    expect(state.urgent).toBe(false);
  });

  it('treats the exact deadline instant as expired', () => {
    expect(deadlineStateOf('2026-08-07T12:00:00Z', now)!.expired).toBe(true);
  });

  it('returns null for an unparseable date rather than NaN days', () => {
    expect(deadlineStateOf('not a date', now)).toBeNull();
  });
});

describe('hasShootEnded', () => {
  const now = new Date('2026-09-11T12:00:00.000Z');

  it('marks a shoot that finished months ago as ended (T-18)', () => {
    // The exact row from the report: "Supporting — Mira", 15 Jun → 20 Jul,
    // still listed with "Apply for this role" on 11 Sep.
    expect(hasShootEnded('2026-07-20T00:00:00.000Z', now)).toBe(true);
  });

  it('keeps the call live through the whole of its last day', () => {
    // shootEnd is midnight on the end date; the shoot is still happening.
    expect(hasShootEnded('2026-09-11T00:00:00.000Z', now)).toBe(false);
    // Twenty-four hours after the stored instant, not after its calendar
    // day — so an end date with a real time on it expires from that time.
    expect(hasShootEnded('2026-09-10T13:00:00.000Z', now)).toBe(false);
    expect(hasShootEnded('2026-09-10T11:00:00.000Z', now)).toBe(true);
  });

  it('ends the call once the following day has begun', () => {
    expect(hasShootEnded('2026-09-10T00:00:00.000Z', now)).toBe(true);
  });

  it('never ends a call with no end date, or an unreadable one', () => {
    // A producer who left the field blank has not told us anything.
    expect(hasShootEnded(null, now)).toBe(false);
    expect(hasShootEnded(undefined, now)).toBe(false);
    expect(hasShootEnded('not a date', now)).toBe(false);
  });

  it('does not end a future shoot', () => {
    expect(hasShootEnded('2026-11-18T00:00:00.000Z', now)).toBe(false);
  });
});

describe('visibleMatchTier', () => {
  it('shows no positive badge when the role is written for another gender', () => {
    expect(visibleMatchTier(MATCH_TIER_GOOD, { genderMismatch: true })).toBe('NONE');
    expect(visibleMatchTier(MATCH_TIER_STRONG, { genderMismatch: true })).toBe('NONE');
  });

  it('keeps the tier when the gender fits or is unknown', () => {
    expect(visibleMatchTier(MATCH_TIER_GOOD, { genderMismatch: false })).toBe('GOOD');
    expect(visibleMatchTier(MATCH_TIER_STRONG, { genderMismatch: false })).toBe('STRONG');
    expect(visibleMatchTier(null, { genderMismatch: false })).toBe('NONE');
  });
});
