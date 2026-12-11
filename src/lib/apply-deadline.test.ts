import {
  APPLY_DEADLINE_ISSUES,
  DEADLINE_ISSUE_COPY,
  DEADLINE_QUICK_PICKS,
  SCHEDULE_FIELDS,
  SHOOT_DATES_PASSED_COPY,
  SHOOT_DATES_REQUIRED_COPY,
  applyDeadlineIssue,
  calendarDayToLocalDate,
  deadlineQuickPicks,
  isDeadlineUnsettable,
  platformDayOf,
  scheduleFieldError,
  selectedQuickPick,
  validateScheduleForm,
} from './apply-deadline';
import { PROJECT_ERROR_CODES } from './project-error-codes';
import type { LoadedSchedule, ShootScheduleForm } from './shoot-days';

// Egypt is UTC+2 in winter and UTC+3 in summer (DST since 2023).
const WINTER_NOON = new Date('2027-01-10T10:00:00.000Z'); // Cairo 2027-01-10 12:00
const day = (ymd: string): string => `${ymd}T00:00:00.000Z`;

const range = (start: string | null, end: string | null = start): ShootScheduleForm => ({
  mode: 'RANGE',
  shootStart: start ? day(start) : null,
  shootEnd: end ? day(end) : null,
  shootDays: [],
});

describe('platformDayOf', () => {
  it('reads the Cairo calendar day of an instant, either side of Cairo midnight', () => {
    expect(platformDayOf('2027-01-10T21:59:59.000Z')).toBe('2027-01-10');
    expect(platformDayOf('2027-01-10T22:00:00.000Z')).toBe('2027-01-11');
    // Summer time: Cairo midnight is 21:00 UTC.
    expect(platformDayOf('2027-07-10T20:59:59.000Z')).toBe('2027-07-10');
    expect(platformDayOf('2027-07-10T21:00:00.000Z')).toBe('2027-07-11');
  });

  it('keeps a picker value (UTC midnight) on the day that was picked', () => {
    expect(platformDayOf(day('2027-01-10'))).toBe('2027-01-10');
    expect(platformDayOf(day('2027-07-10'))).toBe('2027-07-10');
  });

  it('is null for nothing or garbage', () => {
    expect(platformDayOf(null)).toBeNull();
    expect(platformDayOf(undefined)).toBeNull();
    expect(platformDayOf('')).toBeNull();
    expect(platformDayOf('not a date')).toBeNull();
  });
});

describe('applyDeadlineIssue', () => {
  const shootStart = day('2027-01-20');

  it('requires a deadline', () => {
    expect(applyDeadlineIssue({ applyDeadline: null, shootStart, now: WINTER_NOON })).toBe(
      APPLY_DEADLINE_ISSUES.REQUIRED,
    );
    expect(applyDeadlineIssue({ applyDeadline: '', shootStart: null, now: WINTER_NOON })).toBe(
      APPLY_DEADLINE_ISSUES.REQUIRED,
    );
  });

  it('accepts today and refuses yesterday, by Cairo day', () => {
    expect(
      applyDeadlineIssue({ applyDeadline: day('2027-01-10'), shootStart, now: WINTER_NOON }),
    ).toBeNull();
    expect(
      applyDeadlineIssue({ applyDeadline: day('2027-01-09'), shootStart, now: WINTER_NOON }),
    ).toBe(APPLY_DEADLINE_ISSUES.PAST);
  });

  it('turns over at Cairo midnight, not UTC midnight', () => {
    const deadline = day('2027-01-10');
    // 21:59 UTC is still the 10th in Cairo; 22:00 UTC is the 11th.
    expect(
      applyDeadlineIssue({
        applyDeadline: deadline,
        shootStart,
        now: new Date('2027-01-10T21:59:59.000Z'),
      }),
    ).toBeNull();
    expect(
      applyDeadlineIssue({
        applyDeadline: deadline,
        shootStart,
        now: new Date('2027-01-10T22:00:00.000Z'),
      }),
    ).toBe(APPLY_DEADLINE_ISSUES.PAST);
  });

  it('turns over at 21:00 UTC during Egyptian summer time', () => {
    const args = { applyDeadline: day('2027-07-10'), shootStart: day('2027-08-01') };
    expect(applyDeadlineIssue({ ...args, now: new Date('2027-07-10T20:59:59.000Z') })).toBeNull();
    expect(applyDeadlineIssue({ ...args, now: new Date('2027-07-10T21:00:00.000Z') })).toBe(
      APPLY_DEADLINE_ISSUES.PAST,
    );
  });

  it('accepts the shoot-start day itself and refuses the day after', () => {
    expect(
      applyDeadlineIssue({ applyDeadline: day('2027-01-20'), shootStart, now: WINTER_NOON }),
    ).toBeNull();
    expect(
      applyDeadlineIssue({ applyDeadline: day('2027-01-21'), shootStart, now: WINTER_NOON }),
    ).toBe(APPLY_DEADLINE_ISSUES.AFTER_SHOOT);
  });

  it('compares days, so a later time on the shoot-start day is still fine', () => {
    expect(
      applyDeadlineIssue({
        // Cairo 2027-01-20 23:30 against a shoot stored at Cairo 02:00.
        applyDeadline: '2027-01-20T21:30:00.000Z',
        shootStart,
        now: WINTER_NOON,
      }),
    ).toBeNull();
    expect(
      applyDeadlineIssue({
        // Cairo 2027-01-21 00:30.
        applyDeadline: '2027-01-20T22:30:00.000Z',
        shootStart,
        now: WINTER_NOON,
      }),
    ).toBe(APPLY_DEADLINE_ISSUES.AFTER_SHOOT);
  });

  it('skips the shoot rule when there is no shoot start', () => {
    expect(
      applyDeadlineIssue({ applyDeadline: day('2028-01-01'), shootStart: null, now: WINTER_NOON }),
    ).toBeNull();
  });

  it('names PAST before AFTER_SHOOT when both hold', () => {
    expect(
      applyDeadlineIssue({
        applyDeadline: day('2027-01-09'),
        shootStart: day('2027-01-05'),
        now: WINTER_NOON,
      }),
    ).toBe(APPLY_DEADLINE_ISSUES.PAST);
  });
});

describe('deadlineQuickPicks', () => {
  const ids = (shoot: string | null, now: Date = WINTER_NOON): string[] =>
    deadlineQuickPicks({ shootStart: shoot ? day(shoot) : null, now }).map((p) => p.id);

  it('offers only "Pick a date" without a shoot date', () => {
    expect(deadlineQuickPicks({ shootStart: null, now: WINTER_NOON })).toEqual([
      { id: DEADLINE_QUICK_PICKS.CUSTOM, iso: null },
    ]);
  });

  it('computes both picks from the shoot-start day, in the DateField encoding', () => {
    expect(deadlineQuickPicks({ shootStart: day('2027-02-01'), now: WINTER_NOON })).toEqual([
      { id: DEADLINE_QUICK_PICKS.WEEK_BEFORE, iso: day('2027-01-25') },
      { id: DEADLINE_QUICK_PICKS.THREE_DAYS_BEFORE, iso: day('2027-01-29') },
      { id: DEADLINE_QUICK_PICKS.CUSTOM, iso: null },
    ]);
  });

  it('keeps a pick that lands on today and hides one that lands before it', () => {
    // Today 01-10. Shoot 01-17: a week before is today; 3 days before is 01-14.
    expect(ids('2027-01-17')).toEqual([
      DEADLINE_QUICK_PICKS.WEEK_BEFORE,
      DEADLINE_QUICK_PICKS.THREE_DAYS_BEFORE,
      DEADLINE_QUICK_PICKS.CUSTOM,
    ]);
    // Shoot 01-16: a week before was yesterday.
    expect(ids('2027-01-16')).toEqual([
      DEADLINE_QUICK_PICKS.THREE_DAYS_BEFORE,
      DEADLINE_QUICK_PICKS.CUSTOM,
    ]);
    // Shoot 01-13: 3 days before is today.
    expect(ids('2027-01-13')).toEqual([
      DEADLINE_QUICK_PICKS.THREE_DAYS_BEFORE,
      DEADLINE_QUICK_PICKS.CUSTOM,
    ]);
    // Shoot 01-12: both in the past.
    expect(ids('2027-01-12')).toEqual([DEADLINE_QUICK_PICKS.CUSTOM]);
  });

  it('decides "past" by the Cairo day, around Cairo midnight', () => {
    // Shoot 01-17, a week before = 01-10.
    expect(ids('2027-01-17', new Date('2027-01-10T21:59:59.000Z'))).toContain(
      DEADLINE_QUICK_PICKS.WEEK_BEFORE,
    );
    expect(ids('2027-01-17', new Date('2027-01-10T22:00:00.000Z'))).not.toContain(
      DEADLINE_QUICK_PICKS.WEEK_BEFORE,
    );
  });

  it('crosses month and year boundaries', () => {
    const picks = deadlineQuickPicks({
      shootStart: day('2028-01-02'),
      now: WINTER_NOON,
    });
    expect(picks[0]).toEqual({ id: DEADLINE_QUICK_PICKS.WEEK_BEFORE, iso: day('2027-12-26') });
    expect(picks[1]).toEqual({ id: DEADLINE_QUICK_PICKS.THREE_DAYS_BEFORE, iso: day('2027-12-30') });
  });

  it('every pick it offers passes the deadline rules', () => {
    const shootStart = day('2027-01-13');
    for (const pick of deadlineQuickPicks({ shootStart, now: WINTER_NOON })) {
      if (pick.iso === null) continue;
      expect(applyDeadlineIssue({ applyDeadline: pick.iso, shootStart, now: WINTER_NOON })).toBeNull();
    }
  });
});

describe('selectedQuickPick', () => {
  const picks = deadlineQuickPicks({ shootStart: day('2027-02-01'), now: WINTER_NOON });

  it('is null with no deadline', () => {
    expect(selectedQuickPick(null, picks)).toBeNull();
  });

  it('names the pick whose day the deadline falls on', () => {
    expect(selectedQuickPick(day('2027-01-25'), picks)).toBe(DEADLINE_QUICK_PICKS.WEEK_BEFORE);
    expect(selectedQuickPick(day('2027-01-29'), picks)).toBe(
      DEADLINE_QUICK_PICKS.THREE_DAYS_BEFORE,
    );
  });

  it('is the custom pick for any other date', () => {
    expect(selectedQuickPick(day('2027-01-20'), picks)).toBe(DEADLINE_QUICK_PICKS.CUSTOM);
  });
});

describe('scheduleFieldError', () => {
  it.each([
    [PROJECT_ERROR_CODES.ApplyDeadlineRequired, APPLY_DEADLINE_ISSUES.REQUIRED],
    [PROJECT_ERROR_CODES.ApplyDeadlinePast, APPLY_DEADLINE_ISSUES.PAST],
    [PROJECT_ERROR_CODES.ApplyDeadlineAfterShoot, APPLY_DEADLINE_ISSUES.AFTER_SHOOT],
  ])('maps %s to the deadline field', (code, issue) => {
    expect(scheduleFieldError({ code })).toEqual({
      field: SCHEDULE_FIELDS.APPLY_DEADLINE,
      copyKey: DEADLINE_ISSUE_COPY[issue],
    });
  });

  it('maps the shoot-dates refusal to the shoot-dates field', () => {
    expect(scheduleFieldError({ code: PROJECT_ERROR_CODES.ShootDatesRequired })).toEqual({
      field: SCHEDULE_FIELDS.SHOOT_DATES,
      copyKey: SHOOT_DATES_REQUIRED_COPY,
    });
  });

  it('is null for anything else', () => {
    expect(scheduleFieldError({ code: PROJECT_ERROR_CODES.NotEditable })).toBeNull();
    expect(scheduleFieldError({ code: 'VALIDATION_FAILED' })).toBeNull();
    expect(scheduleFieldError({})).toBeNull();
  });
});

describe('the mirrored error codes', () => {
  it('match the contract byte for byte', () => {
    expect(PROJECT_ERROR_CODES.ApplyDeadlineRequired).toBe('PROJECT_APPLY_DEADLINE_REQUIRED');
    expect(PROJECT_ERROR_CODES.ApplyDeadlinePast).toBe('PROJECT_APPLY_DEADLINE_PAST');
    expect(PROJECT_ERROR_CODES.ApplyDeadlineAfterShoot).toBe('PROJECT_APPLY_DEADLINE_AFTER_SHOOT');
  });
});

describe('validateScheduleForm', () => {
  const none = { shootDates: null, applyDeadline: null };

  describe('the wizard step (nothing loaded to compare against)', () => {
    const check = (schedule: ShootScheduleForm, applyDeadline: string | null) =>
      validateScheduleForm({ schedule, applyDeadline, loaded: null, now: WINTER_NOON });

    it('passes a complete, valid schedule', () => {
      expect(check(range('2027-01-20', '2027-01-22'), day('2027-01-15'))).toEqual(none);
    });

    it('requires shoot dates and a deadline, both at once', () => {
      expect(check(range(null), null)).toEqual({
        shootDates: SHOOT_DATES_REQUIRED_COPY,
        applyDeadline: APPLY_DEADLINE_ISSUES.REQUIRED,
      });
    });

    it('requires separate days to hold at least one day', () => {
      const days: ShootScheduleForm = { ...range(null), mode: 'DAYS', shootDays: [] };
      expect(check(days, day('2027-01-15')).shootDates).toBe(SHOOT_DATES_REQUIRED_COPY);
    });

    it('measures the deadline against the earliest separate day', () => {
      const days: ShootScheduleForm = {
        ...range(null),
        mode: 'DAYS',
        shootDays: ['2027-01-25', '2027-01-20'],
      };
      expect(check(days, day('2027-01-20'))).toEqual(none);
      expect(check(days, day('2027-01-21')).applyDeadline).toBe(
        APPLY_DEADLINE_ISSUES.AFTER_SHOOT,
      );
    });

    it('ignores a stale range when the mode is separate days', () => {
      const days: ShootScheduleForm = {
        ...range('2027-01-12'),
        mode: 'DAYS',
        shootDays: ['2027-01-25'],
      };
      expect(check(days, day('2027-01-20'))).toEqual(none);
    });

    it('refuses a past deadline and one after the shoot start', () => {
      expect(check(range('2027-01-20'), day('2027-01-09')).applyDeadline).toBe(
        APPLY_DEADLINE_ISSUES.PAST,
      );
      expect(check(range('2027-01-20'), day('2027-01-21')).applyDeadline).toBe(
        APPLY_DEADLINE_ISSUES.AFTER_SHOOT,
      );
    });

    it('still validates the deadline day rule when shoot dates are missing', () => {
      expect(check(range(null), day('2027-01-09'))).toEqual({
        shootDates: SHOOT_DATES_REQUIRED_COPY,
        applyDeadline: APPLY_DEADLINE_ISSUES.PAST,
      });
    });

    it('asks for new shoot dates when the first shoot day has passed (a stale draft)', () => {
      // Cairo today is 2027-01-10; the draft was written for the 8th.
      expect(check(range('2027-01-08', '2027-01-12'), day('2027-01-10'))).toEqual({
        shootDates: SHOOT_DATES_PASSED_COPY,
        // No deadline can be on or before a day that is gone: not its fault.
        applyDeadline: null,
      });
    });

    it('still names a missing or past deadline beside the passed shoot day', () => {
      expect(check(range('2027-01-08'), null)).toEqual({
        shootDates: SHOOT_DATES_PASSED_COPY,
        applyDeadline: APPLY_DEADLINE_ISSUES.REQUIRED,
      });
      expect(check(range('2027-01-08'), day('2027-01-05'))).toEqual({
        shootDates: SHOOT_DATES_PASSED_COPY,
        applyDeadline: APPLY_DEADLINE_ISSUES.PAST,
      });
    });

    it('accepts a shoot that starts today, and judges separate days by the earliest', () => {
      expect(check(range('2027-01-10'), day('2027-01-10'))).toEqual(none);
      const days: ShootScheduleForm = {
        ...range(null),
        mode: 'DAYS',
        shootDays: ['2027-01-20', '2027-01-09'],
      };
      expect(check(days, day('2027-01-10')).shootDates).toBe(SHOOT_DATES_PASSED_COPY);
    });
  });

  describe('editing a live project (only what changed is day-checked)', () => {
    // A legacy call: the deadline passed last week, the shoot is under way.
    const loaded: LoadedSchedule = {
      shootMode: 'RANGE',
      shootDays: [],
      shootStart: day('2027-01-05'),
      shootEnd: day('2027-01-30'),
      applyDeadline: day('2027-01-02'),
    };
    const loadedForm = range('2027-01-05', '2027-01-30');
    const check = (
      schedule: ShootScheduleForm,
      applyDeadline: string | null,
      from: LoadedSchedule = loaded,
    ) => validateScheduleForm({ schedule, applyDeadline, loaded: from, now: WINTER_NOON });

    it('lets an untouched past deadline through, so other fields can be saved', () => {
      expect(check(loadedForm, loaded.applyDeadline)).toEqual(none);
    });

    it('treats the same instant in another encoding as unchanged', () => {
      expect(check(loadedForm, '2027-01-02T00:00:00Z')).toEqual(none);
    });

    it('lets a changed shoot end through — only the start matters', () => {
      expect(check(range('2027-01-05', '2027-01-31'), loaded.applyDeadline)).toEqual(none);
    });

    it('checks the day rules once the deadline changes', () => {
      expect(check(loadedForm, day('2027-01-03')).applyDeadline).toBe(APPLY_DEADLINE_ISSUES.PAST);
      expect(check(loadedForm, day('2027-01-12')).applyDeadline).toBe(
        APPLY_DEADLINE_ISSUES.AFTER_SHOOT,
      );
    });

    it('checks the day rules once the shoot start changes', () => {
      expect(check(range('2027-01-15', '2027-01-30'), loaded.applyDeadline).applyDeadline).toBe(
        APPLY_DEADLINE_ISSUES.PAST,
      );
    });

    it('accepts a changed deadline that satisfies the rules', () => {
      const future: LoadedSchedule = {
        ...loaded,
        shootStart: day('2027-02-01'),
        shootEnd: day('2027-02-03'),
        applyDeadline: day('2027-01-20'),
      };
      expect(check(range('2027-02-01', '2027-02-03'), day('2027-01-25'), future)).toEqual(none);
    });

    it('requires a deadline on a legacy call whose shoot is still ahead', () => {
      const legacy: LoadedSchedule = {
        ...loaded,
        shootStart: day('2027-01-20'),
        applyDeadline: null,
      };
      const form = range('2027-01-20', '2027-01-30');
      expect(check(form, null, legacy).applyDeadline).toBe(APPLY_DEADLINE_ISSUES.REQUIRED);
      expect(isDeadlineUnsettable({ schedule: form, loaded: legacy, now: WINTER_NOON })).toBe(false);
    });

    it('lets a legacy call without a deadline save once its shoot has started', () => {
      // No deadline can be both today-or-later and on-or-before a first
      // shoot day that is gone, and the server accepts the edit without one.
      const legacy: LoadedSchedule = { ...loaded, applyDeadline: null };
      expect(check(loadedForm, null, legacy)).toEqual(none);
      expect(check(range('2027-01-05', '2027-01-31'), null, legacy)).toEqual(none);
      expect(isDeadlineUnsettable({ schedule: loadedForm, loaded: legacy, now: WINTER_NOON })).toBe(
        true,
      );
    });

    it('requires the deadline again once that legacy call moves its shoot start ahead', () => {
      const legacy: LoadedSchedule = { ...loaded, applyDeadline: null };
      const moved = range('2027-01-20', '2027-01-30');
      expect(check(moved, null, legacy)).toEqual({
        shootDates: null,
        applyDeadline: APPLY_DEADLINE_ISSUES.REQUIRED,
      });
      expect(isDeadlineUnsettable({ schedule: moved, loaded: legacy, now: WINTER_NOON })).toBe(false);
      expect(check(moved, day('2027-01-15'), legacy)).toEqual(none);
    });

    it('is settable whenever a deadline is on file, the wizard included', () => {
      expect(isDeadlineUnsettable({ schedule: loadedForm, loaded, now: WINTER_NOON })).toBe(false);
      expect(isDeadlineUnsettable({ schedule: loadedForm, loaded: null, now: WINTER_NOON })).toBe(
        false,
      );
    });

    it('leaves an untouched shoot start that has passed alone', () => {
      expect(check(loadedForm, loaded.applyDeadline).shootDates).toBeNull();
    });

    it('asks for new shoot dates when the start is moved to another day that has passed', () => {
      expect(check(range('2027-01-07', '2027-01-30'), day('2027-01-10'))).toEqual({
        shootDates: SHOOT_DATES_PASSED_COPY,
        applyDeadline: null,
      });
    });

    it('day-checks the deadline a legacy call is given', () => {
      const legacy: LoadedSchedule = {
        ...loaded,
        shootStart: day('2027-01-20'),
        applyDeadline: null,
      };
      const form = range('2027-01-20', '2027-01-30');
      expect(check(form, day('2027-01-15'), legacy)).toEqual(none);
      expect(check(form, day('2027-01-09'), legacy).applyDeadline).toBe(
        APPLY_DEADLINE_ISSUES.PAST,
      );
    });

    it('does not count a mode flip that keeps the first day as a shoot-start change', () => {
      const asDays: ShootScheduleForm = {
        ...loadedForm,
        mode: 'DAYS',
        shootDays: ['2027-01-05', '2027-01-07'],
      };
      expect(check(asDays, loaded.applyDeadline)).toEqual(none);
    });
  });
});

describe('calendarDayToLocalDate', () => {
  const original = process.env.TZ;
  afterEach(() => {
    process.env.TZ = original;
  });

  // The calendar component reads bounds off the device-local clock; the
  // bound must name the Cairo day wherever the phone thinks it is.
  it.each(['America/Los_Angeles', 'UTC', 'Africa/Cairo', 'Pacific/Kiritimati'])(
    'names the same day on a device in %s',
    (tz) => {
      process.env.TZ = tz;
      const date = calendarDayToLocalDate('2027-01-10');
      expect([date.getFullYear(), date.getMonth() + 1, date.getDate()]).toEqual([2027, 1, 10]);
    },
  );

  it.each(['America/Los_Angeles', 'Pacific/Kiritimati'])(
    'the day rules do not move with a device in %s',
    (tz) => {
      process.env.TZ = tz;
      const now = new Date('2027-01-10T21:59:59.000Z');
      expect(platformDayOf(now.toISOString())).toBe('2027-01-10');
      expect(
        applyDeadlineIssue({
          applyDeadline: '2027-01-10T00:00:00.000Z',
          shootStart: '2027-01-10T00:00:00.000Z',
          now,
        }),
      ).toBeNull();
    },
  );
});
