import {
  DEADLINE_WARN_DAYS,
  MATCH_TIER_GOOD,
  MATCH_TIER_STRONG,
} from '../shared/constants/discovery';
import {
  deadlineStateOf,
  deadlineWordingOf,
  hasShootEnded,
  matchTierOf,
  visibleMatchTier,
} from './discover-chips';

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
  // Deadlines are stored at midnight UTC of their day (the DateField
  // encoding), which is 02:00 or 03:00 in Cairo on that same day.
  const DEADLINE = '2026-08-10T00:00:00.000Z';
  // Noon in Cairo (UTC+3 in August) on 7 August.
  const now = new Date('2026-08-07T09:00:00Z');

  it('returns null when the project has no deadline', () => {
    expect(deadlineStateOf(null, now)).toBeNull();
    expect(deadlineStateOf(undefined, now)).toBeNull();
  });

  it('returns null for an unparseable date rather than NaN days', () => {
    expect(deadlineStateOf('not a date', now)).toBeNull();
  });

  it('counts whole Cairo days from today to the deadline day', () => {
    expect(deadlineStateOf(DEADLINE, now)).toEqual({ days: 3, expired: false, urgent: false });
    expect(deadlineStateOf('2026-08-08T00:00:00.000Z', now)!.days).toBe(1);
    // The hour does not move the count: late on the 7th is still one day
    // before the 8th, and early on the 7th is no further away.
    expect(deadlineStateOf('2026-08-08T00:00:00.000Z', new Date('2026-08-07T20:59:00Z'))!.days).toBe(1);
    expect(deadlineStateOf('2026-08-08T00:00:00.000Z', new Date('2026-08-06T21:00:00Z'))!.days).toBe(1);
  });

  it('keeps the deadline day itself open, to its last Cairo minute (SET1-CONTRACT §G)', () => {
    // The stored instant passed at 03:00 Cairo; the server takes
    // applications through the whole day.
    for (const at of ['2026-08-09T21:00:00Z', '2026-08-10T00:00:00Z', '2026-08-10T09:00:00Z', '2026-08-10T20:59:59Z']) {
      expect(deadlineStateOf(DEADLINE, new Date(at))).toEqual({
        days: 0,
        expired: false,
        urgent: true,
      });
    }
  });

  it('expires once the next Cairo day begins, and is no longer urgent', () => {
    // Expired is a different state from urgent — the UI says "closing",
    // not "hurry". Showing a countdown on a dead call wastes a tap.
    expect(deadlineStateOf(DEADLINE, new Date('2026-08-10T21:00:00Z'))).toEqual({
      days: -1,
      expired: true,
      urgent: false,
    });
    expect(deadlineStateOf(DEADLINE, new Date('2026-09-10T09:00:00Z'))!.expired).toBe(true);
  });

  it('follows the Cairo winter offset too (UTC+2)', () => {
    const winter = '2027-01-10T00:00:00.000Z';
    expect(deadlineStateOf(winter, new Date('2027-01-10T21:59:59Z'))!.expired).toBe(false);
    expect(deadlineStateOf(winter, new Date('2027-01-10T22:00:00Z'))!.expired).toBe(true);
  });

  it('marks today and the next DEADLINE_WARN_DAYS days urgent, and nothing beyond', () => {
    const urgentOn = (day: string) => deadlineStateOf(`${day}T00:00:00.000Z`, now)!.urgent;
    expect(urgentOn('2026-08-07')).toBe(true);
    expect(urgentOn('2026-08-08')).toBe(true);
    expect(urgentOn(`2026-08-${String(7 + DEADLINE_WARN_DAYS).padStart(2, '0')}`)).toBe(true);
    expect(urgentOn(`2026-08-${String(8 + DEADLINE_WARN_DAYS).padStart(2, '0')}`)).toBe(false);
  });

  it('reads a deadline stored at another hour by the Cairo day it falls on', () => {
    // 22:30 UTC on the 9th is already the 10th in Cairo.
    expect(deadlineStateOf('2026-08-09T22:30:00.000Z', now)!.days).toBe(3);
  });

  describe('on any device timezone', () => {
    const original = process.env.TZ;
    afterEach(() => {
      process.env.TZ = original;
    });

    it.each(['Pacific/Honolulu', 'America/New_York', 'UTC', 'Africa/Cairo', 'Asia/Tokyo', 'Pacific/Kiritimati'])(
      'gives the same answer in %s',
      (tz) => {
        process.env.TZ = tz;
        expect(deadlineStateOf(DEADLINE, new Date('2026-08-10T20:59:59Z'))).toEqual({
          days: 0,
          expired: false,
          urgent: true,
        });
        expect(deadlineStateOf(DEADLINE, new Date('2026-08-10T21:00:00Z'))!.expired).toBe(true);
        expect(deadlineStateOf(DEADLINE, now)!.days).toBe(3);
      },
    );
  });
});

describe('deadlineWordingOf', () => {
  const now = new Date('2026-08-07T09:00:00Z');
  const wording = (day: string) => deadlineWordingOf(deadlineStateOf(`${day}T00:00:00.000Z`, now)!);

  it('says "closes today" on the deadline day, never "0 days left"', () => {
    expect(wording('2026-08-07')).toBe('closesToday');
  });

  it('counts down inside the warning window and names the date beyond it', () => {
    expect(wording('2026-08-08')).toBe('daysLeft');
    expect(wording('2026-08-09')).toBe('daysLeft');
    expect(wording('2026-08-10')).toBe('applyBy');
  });

  it('says "closing" once the deadline day is over', () => {
    expect(wording('2026-08-06')).toBe('closing');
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
