import { UpdateShootPlanInput } from '../shared/dto/booking';
import {
  buildShootPlanBody,
  cairoClockToInstant,
  draftFromPlan,
  formatCallTime,
  formatClockTime,
  fromTwelveHour,
  minuteOptions,
  shootPlanErrors,
  ShootPlanIssues,
  toCairoClock,
  toTwelveHour,
  type ShootPlan,
} from './shoot-plan';

const EMPTY: ShootPlan = { callTime: null, prepNotes: null };
const NOW = new Date('2027-01-01T10:00:00Z');

describe('Cairo clock', () => {
  it('reads a UTC instant on Cairo\'s clock in winter (+2) and summer (+3)', () => {
    expect(toCairoClock('2027-01-12T06:00:00.000Z')).toEqual({ day: '2027-01-12', hour: 8, minute: 0 });
    expect(toCairoClock('2027-07-12T05:30:00Z')).toEqual({ day: '2027-07-12', hour: 8, minute: 30 });
    // Late evening UTC is the next day in Cairo.
    expect(toCairoClock('2027-01-12T22:15:00Z')).toEqual({ day: '2027-01-13', hour: 0, minute: 15 });
  });

  it('reads an instant sent with an offset', () => {
    expect(toCairoClock('2027-01-12T08:00:00+02:00')).toEqual({ day: '2027-01-12', hour: 8, minute: 0 });
  });

  it('is null for nothing or a bad value', () => {
    expect(toCairoClock(null)).toBeNull();
    expect(toCairoClock(undefined)).toBeNull();
    expect(toCairoClock('not a date')).toBeNull();
  });

  it('turns a Cairo day and time into a UTC instant with Z', () => {
    expect(cairoClockToInstant({ day: '2027-01-12', hour: 8, minute: 0 })).toBe('2027-01-12T06:00:00.000Z');
    expect(cairoClockToInstant({ day: '2027-07-12', hour: 8, minute: 30 })).toBe('2027-07-12T05:30:00.000Z');
    expect(cairoClockToInstant({ day: '2027-01-13', hour: 0, minute: 15 })).toBe('2027-01-12T22:15:00.000Z');
  });

  it('round-trips across the year', () => {
    for (const day of ['2027-03-01', '2027-04-29', '2027-05-01', '2027-10-28', '2027-10-31', '2027-12-31']) {
      const instant = cairoClockToInstant({ day, hour: 7, minute: 45 });
      expect(instant).not.toBeNull();
      expect(toCairoClock(instant)).toEqual({ day, hour: 7, minute: 45 });
    }
  });

  it('refuses a malformed day or time', () => {
    expect(cairoClockToInstant({ day: '12/01/2027', hour: 8, minute: 0 })).toBeNull();
    expect(cairoClockToInstant({ day: '2027-01-12', hour: 24, minute: 0 })).toBeNull();
    expect(cairoClockToInstant({ day: '2027-01-12', hour: 8, minute: 60 })).toBeNull();
  });

  it('is accepted by the server\'s callTime rule', () => {
    const callTime = cairoClockToInstant({ day: '2027-01-12', hour: 8, minute: 0 });
    expect(UpdateShootPlanInput.safeParse({ callTime }).success).toBe(true);
  });
});

describe('formatting', () => {
  it('writes the time of day 12-hour, with Latin digits in Arabic', () => {
    expect(formatClockTime({ hour: 8, minute: 0 }, 'en')).toMatch(/^8:00\sam$/i);
    expect(formatClockTime({ hour: 17, minute: 30 }, 'en')).toMatch(/^5:30\spm$/i);
    const ar = formatClockTime({ hour: 17, minute: 30 }, 'ar');
    expect(ar).toContain('5:30');
    expect(ar).not.toMatch(/[٠-٩]/);
  });

  it('writes a call time as the Cairo day and time', () => {
    const text = formatCallTime('2027-01-12T06:00:00Z', 'en');
    expect(text).toContain('12 Jan');
    expect(text).toMatch(/· 8:00\sam$/i);
    expect(formatCallTime(null, 'en')).toBe('');
  });
});

describe('the 12-hour picker', () => {
  it('maps hours both ways', () => {
    expect(toTwelveHour(0)).toEqual({ hour12: 12, half: 'am' });
    expect(toTwelveHour(9)).toEqual({ hour12: 9, half: 'am' });
    expect(toTwelveHour(12)).toEqual({ hour12: 12, half: 'pm' });
    expect(toTwelveHour(23)).toEqual({ hour12: 11, half: 'pm' });
    for (let hour = 0; hour < 24; hour += 1) {
      const { hour12, half } = toTwelveHour(hour);
      expect(fromTwelveHour(hour12, half)).toBe(hour);
    }
  });

  it('offers quarter hours and keeps an odd existing minute', () => {
    expect(minuteOptions(null)).toEqual([0, 15, 30, 45]);
    expect(minuteOptions(30)).toEqual([0, 15, 30, 45]);
    expect(minuteOptions(10)).toEqual([0, 10, 15, 30, 45]);
  });
});

describe('shootPlanErrors', () => {
  it('asks for the other half of a half-picked call time', () => {
    expect(shootPlanErrors(EMPTY, { day: '2027-01-12', time: null, prepNotes: '' }, NOW)).toEqual({
      callTime: ShootPlanIssues.PickTime,
    });
    expect(shootPlanErrors(EMPTY, { day: null, time: { hour: 8, minute: 0 }, prepNotes: '' }, NOW)).toEqual({
      callTime: ShootPlanIssues.PickDay,
    });
  });

  it('blocks a new call time that has passed', () => {
    const draft = { day: '2026-12-31', time: { hour: 8, minute: 0 }, prepNotes: '' };
    expect(shootPlanErrors(EMPTY, draft, NOW)).toEqual({ callTime: ShootPlanIssues.Past });
  });

  it('leaves an unchanged call time alone, even once passed', () => {
    const plan = { callTime: '2026-12-31T06:00:00Z', prepNotes: null };
    const draft = { ...draftFromPlan(plan), prepNotes: 'Bring a jacket' };
    expect(shootPlanErrors(plan, draft, NOW)).toEqual({});
  });

  it('is fine with nothing picked, a future time, or notes at the limit', () => {
    expect(shootPlanErrors(EMPTY, { day: null, time: null, prepNotes: '' }, NOW)).toEqual({});
    expect(
      shootPlanErrors(EMPTY, { day: '2027-01-12', time: { hour: 8, minute: 0 }, prepNotes: 'a'.repeat(1000) }, NOW),
    ).toEqual({});
    expect(shootPlanErrors(EMPTY, { day: null, time: null, prepNotes: 'a'.repeat(1001) }, NOW)).toEqual({
      prepNotes: ShootPlanIssues.TooLong,
    });
  });
});

describe('buildShootPlanBody', () => {
  const plan: ShootPlan = { callTime: '2027-01-12T06:00:00.000Z', prepNotes: 'Bring neutral clothing.' };

  it('sends nothing when nothing changed', () => {
    expect(buildShootPlanBody(plan, draftFromPlan(plan))).toBeNull();
    expect(buildShootPlanBody(EMPTY, draftFromPlan(EMPTY))).toBeNull();
    // Same notes once trimmed: unchanged.
    expect(buildShootPlanBody(plan, { ...draftFromPlan(plan), prepNotes: '  Bring neutral clothing.\n' })).toBeNull();
  });

  it('leaves the unchanged field out (absent = unchanged)', () => {
    const body = buildShootPlanBody(plan, { ...draftFromPlan(plan), prepNotes: 'Arrive with clean hair.' });
    expect(body).toEqual({ prepNotes: 'Arrive with clean hair.' });
    expect(body && 'callTime' in body).toBe(false);

    const moved = buildShootPlanBody(plan, { ...draftFromPlan(plan), time: { hour: 9, minute: 30 } });
    expect(moved).toEqual({ callTime: '2027-01-12T07:30:00.000Z' });
  });

  it('sends null for a cleared field', () => {
    expect(buildShootPlanBody(plan, { ...draftFromPlan(plan), day: null, time: null })).toEqual({ callTime: null });
    expect(buildShootPlanBody(plan, { ...draftFromPlan(plan), prepNotes: '   ' })).toEqual({ prepNotes: null });
  });

  it('sends both when both are new', () => {
    const body = buildShootPlanBody(EMPTY, { day: '2027-07-12', time: { hour: 8, minute: 30 }, prepNotes: 'Hi' });
    expect(body).toEqual({ callTime: '2027-07-12T05:30:00.000Z', prepNotes: 'Hi' });
    expect(UpdateShootPlanInput.safeParse(body).success).toBe(true);
  });

  it('sends nothing while the call time is half picked', () => {
    expect(buildShootPlanBody(EMPTY, { day: '2027-01-12', time: null, prepNotes: 'Hi' })).toBeNull();
  });

  it('treats the same instant in another form as unchanged', () => {
    const offsetPlan = { callTime: '2027-01-12T08:00:00+02:00', prepNotes: null };
    expect(buildShootPlanBody(offsetPlan, draftFromPlan(offsetPlan))).toBeNull();
  });
});
