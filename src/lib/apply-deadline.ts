import { shootDayToIso } from '../shared/dto/project';

import { addDays, toCalendarDay, todayCalendarDay } from './calendar-days';
import { PROJECT_ERROR_CODES } from './project-error-codes';
import {
  earliestShootIso,
  sameInstant,
  type LoadedSchedule,
  type ShootScheduleForm,
} from './shoot-days';

// =============================================================================
// Application deadline rules (production round 4, workstream G).
// -----------------------------------------------------------------------------
// The deadline is required, and the server judges it by **Cairo calendar
// days** (SET1-CONTRACT §G), not by instants and not by the phone's clock:
//
//   PAST         the deadline day is before today      (today is fine)
//   AFTER_SHOOT  the deadline day is after the shoot-  (the same day is fine;
//                start day                              skipped with no shoot)
//
// This module is the client's copy of those rules, so the Dates step can say
// so under the field instead of the server saying so after a round trip, plus
// the quick picks that are built from them. Pure: `now` is always passed in
// by tests, and nothing here reads the device timezone.
// =============================================================================

export const APPLY_DEADLINE_ISSUES = {
  REQUIRED: 'required',
  PAST: 'past',
  AFTER_SHOOT: 'afterShoot',
} as const satisfies Record<string, string>;

export type ApplyDeadlineIssue =
  (typeof APPLY_DEADLINE_ISSUES)[keyof typeof APPLY_DEADLINE_ISSUES];

/** The words under the deadline field, one per rule. */
export const DEADLINE_ISSUE_COPY = {
  [APPLY_DEADLINE_ISSUES.REQUIRED]: 'projects.logistics.errors.deadlineRequired',
  [APPLY_DEADLINE_ISSUES.PAST]: 'validation.applyDeadline.notPast',
  [APPLY_DEADLINE_ISSUES.AFTER_SHOOT]: 'projects.logistics.errors.deadlineAfterShoot',
} as const satisfies Record<ApplyDeadlineIssue, string>;

export const SHOOT_DATES_REQUIRED_COPY = 'projects.logistics.errors.shootDatesRequired';
/** A stale draft: the first shoot day went by before it was submitted. */
export const SHOOT_DATES_PASSED_COPY = 'projects.logistics.errors.shootDatesPassed';

/** The Cairo calendar day (`YYYY-MM-DD`) an ISO instant falls on, or null. */
export function platformDayOf(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const instant = new Date(iso);
  return Number.isNaN(instant.getTime()) ? null : toCalendarDay(instant);
}

interface DeadlineRuleInput {
  readonly applyDeadline: string | null | undefined;
  /** The first shoot day's instant; null when the shoot has no dates yet. */
  readonly shootStart: string | null | undefined;
  readonly now?: Date;
}

/**
 * Has the first shoot day gone by (Cairo)? Then no deadline can pass both day
 * rules — today or later, and on or before that day — so the shoot dates are
 * what is wrong, not the deadline. False with no shoot start.
 */
export function shootStartHasPassed(
  shootStart: string | null | undefined,
  now: Date = new Date(),
): boolean {
  const shootDay = platformDayOf(shootStart);
  return shootDay !== null && shootDay < todayCalendarDay(now);
}

/** The first rule the deadline breaks — required, then past, then after the shoot. */
export function applyDeadlineIssue({
  applyDeadline,
  shootStart,
  now = new Date(),
}: DeadlineRuleInput): ApplyDeadlineIssue | null {
  const deadlineDay = platformDayOf(applyDeadline);
  if (!deadlineDay) return APPLY_DEADLINE_ISSUES.REQUIRED;
  if (deadlineDay < todayCalendarDay(now)) return APPLY_DEADLINE_ISSUES.PAST;
  const shootDay = platformDayOf(shootStart);
  if (shootDay && deadlineDay > shootDay) return APPLY_DEADLINE_ISSUES.AFTER_SHOOT;
  return null;
}

// ---------------------------------------------------------------------------
// Quick picks
// ---------------------------------------------------------------------------

export const DEADLINE_QUICK_PICKS = {
  WEEK_BEFORE: 'weekBefore',
  THREE_DAYS_BEFORE: 'threeDaysBefore',
  CUSTOM: 'custom',
} as const satisfies Record<string, string>;

export type DeadlineQuickPickId =
  (typeof DEADLINE_QUICK_PICKS)[keyof typeof DEADLINE_QUICK_PICKS];

/** Days before the first shoot day, in the order the chips are shown. */
const QUICK_PICK_LEAD_DAYS = [
  [DEADLINE_QUICK_PICKS.WEEK_BEFORE, 7],
  [DEADLINE_QUICK_PICKS.THREE_DAYS_BEFORE, 3],
] as const;

export interface DeadlineQuickPick {
  readonly id: DeadlineQuickPickId;
  /** The deadline the pick sets, in the DateField encoding; null = open the picker. */
  readonly iso: string | null;
}

/**
 * The picks to offer. A computed pick that would land before today (Cairo)
 * is left out rather than shown disabled, and with no shoot date there is
 * nothing to compute from — "Pick a date" alone remains. It is always last.
 */
export function deadlineQuickPicks({
  shootStart,
  now = new Date(),
}: {
  readonly shootStart: string | null | undefined;
  readonly now?: Date;
}): DeadlineQuickPick[] {
  const custom: DeadlineQuickPick = { id: DEADLINE_QUICK_PICKS.CUSTOM, iso: null };
  const shootDay = platformDayOf(shootStart);
  if (!shootDay) return [custom];
  const today = todayCalendarDay(now);
  const computed = QUICK_PICK_LEAD_DAYS.map(([id, lead]) => ({ id, day: addDays(shootDay, -lead) }))
    .filter(({ day }) => day >= today)
    .map(({ id, day }): DeadlineQuickPick => ({ id, iso: shootDayToIso(day) }));
  return [...computed, custom];
}

/** Which offered pick the current deadline corresponds to; null when unset. */
export function selectedQuickPick(
  applyDeadline: string | null | undefined,
  picks: readonly DeadlineQuickPick[],
): DeadlineQuickPickId | null {
  const deadlineDay = platformDayOf(applyDeadline);
  if (!deadlineDay) return null;
  const match = picks.find((pick) => pick.iso !== null && platformDayOf(pick.iso) === deadlineDay);
  return match?.id ?? DEADLINE_QUICK_PICKS.CUSTOM;
}

// ---------------------------------------------------------------------------
// Server refusals → the field they belong under
// ---------------------------------------------------------------------------

export const SCHEDULE_FIELDS = {
  SHOOT_DATES: 'shootDates',
  APPLY_DEADLINE: 'applyDeadline',
} as const satisfies Record<string, string>;

export type ScheduleField = (typeof SCHEDULE_FIELDS)[keyof typeof SCHEDULE_FIELDS];

export interface ScheduleFieldError {
  readonly field: ScheduleField;
  readonly copyKey: string;
}

const deadlineError = (issue: ApplyDeadlineIssue): ScheduleFieldError => ({
  field: SCHEDULE_FIELDS.APPLY_DEADLINE,
  copyKey: DEADLINE_ISSUE_COPY[issue],
});

const REFUSAL_FIELD_ERRORS: Readonly<Record<string, ScheduleFieldError>> = {
  [PROJECT_ERROR_CODES.ApplyDeadlineRequired]: deadlineError(APPLY_DEADLINE_ISSUES.REQUIRED),
  [PROJECT_ERROR_CODES.ApplyDeadlinePast]: deadlineError(APPLY_DEADLINE_ISSUES.PAST),
  [PROJECT_ERROR_CODES.ApplyDeadlineAfterShoot]: deadlineError(APPLY_DEADLINE_ISSUES.AFTER_SHOOT),
  [PROJECT_ERROR_CODES.ShootDatesRequired]: {
    field: SCHEDULE_FIELDS.SHOOT_DATES,
    copyKey: SHOOT_DATES_REQUIRED_COPY,
  },
};

/**
 * Where a save refusal belongs on the Dates & location form, and what to say
 * there — so it is shown under its field, never as a toast. Null for any
 * error that is not about a schedule field.
 */
export function scheduleFieldError(err: { readonly code?: string }): ScheduleFieldError | null {
  return (err.code && REFUSAL_FIELD_ERRORS[err.code]) || null;
}

// ---------------------------------------------------------------------------
// The Dates & location form, checked when Continue / Save is pressed
// ---------------------------------------------------------------------------

export interface ScheduleFormIssues {
  /** A copy key, or null. */
  readonly shootDates: string | null;
  readonly applyDeadline: ApplyDeadlineIssue | null;
}

interface ScheduleFormInput {
  readonly schedule: ShootScheduleForm;
  readonly applyDeadline: string | null;
  /**
   * The schedule as loaded, when this is an edit of a live project; null on
   * the wizard step, where everything is checked.
   */
  readonly loaded: LoadedSchedule | null;
  readonly now?: Date;
}

/**
 * A legacy live call with no deadline whose shoot has already started, and
 * whose start is not being moved: there is no deadline left to pick, and the
 * server accepts the edit without one (SET1-CONTRACT §G "On update"). The
 * form hides the field and leaves `applyDeadline` out of the patch. Always
 * false on the wizard step.
 */
export function isDeadlineUnsettable({
  schedule,
  loaded,
  now = new Date(),
}: Pick<ScheduleFormInput, 'schedule' | 'loaded' | 'now'>): boolean {
  if (loaded === null || loaded.applyDeadline !== null) return false;
  const shootStart = earliestShootIso(schedule);
  return sameInstant(shootStart, loaded.shootStart) && shootStartHasPassed(shootStart, now);
}

/**
 * Both dates are required. The day rules run on the wizard step, and on an
 * edit only when the deadline or the shoot start actually moved — the server
 * does the same on update (SET1-CONTRACT §G "On update"), so a live call
 * whose deadline has already passed can still have its pin or its last shoot
 * day saved.
 *
 * Two cases turn on a first shoot day that has gone by, when no deadline can
 * satisfy both day rules:
 *   - it was just entered, or sat in a stale draft: the shoot dates carry the
 *     error and the after-shoot rule is skipped, so the deadline is not
 *     blamed for it;
 *   - it is a live call's untouched start and the call has no deadline
 *     (legacy): nothing is asked for at all (`isDeadlineUnsettable`).
 */
export function validateScheduleForm({
  schedule,
  applyDeadline,
  loaded,
  now = new Date(),
}: ScheduleFormInput): ScheduleFormIssues {
  const shootStart = earliestShootIso(schedule);
  if (isDeadlineUnsettable({ schedule, loaded, now })) {
    return { shootDates: null, applyDeadline: null };
  }
  const shootMoved = loaded === null || !sameInstant(shootStart, loaded.shootStart);
  const shootPassed = shootMoved && shootStartHasPassed(shootStart, now);
  const issue = applyDeadlineIssue({
    applyDeadline,
    shootStart: shootPassed ? null : shootStart,
    now,
  });
  const deadlineMoved =
    loaded === null || shootMoved || !sameInstant(applyDeadline, loaded.applyDeadline);
  return {
    shootDates: shootStart ? (shootPassed ? SHOOT_DATES_PASSED_COPY : null) : SHOOT_DATES_REQUIRED_COPY,
    applyDeadline: deadlineMoved || issue === APPLY_DEADLINE_ISSUES.REQUIRED ? issue : null,
  };
}

// ---------------------------------------------------------------------------
// Picker bounds
// ---------------------------------------------------------------------------

/**
 * A calendar day as the Date the calendar component wants for a min/max
 * bound. The component reads bounds off the device-local clock, so the Date
 * is built from local parts: it names `day` on any device, where
 * `new Date(iso)` would name the day before on a phone west of Greenwich.
 */
export function calendarDayToLocalDate(day: string): Date {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date);
}
