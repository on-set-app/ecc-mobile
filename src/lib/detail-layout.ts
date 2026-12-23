import type { BookingView } from '../shared/dto/booking';
import type { BookingStatus } from '../shared/enums';

import { formatDateRange, type DateLang } from './date-format';
import { deadlineStateOf, hasShootEnded, type MatchTier } from './discover-chips';
import type { RoleApplyState } from './role-apply-gate';
import { formatShootWindow, shootWindowDays, type ShootWindow } from './shoot-window';

// =============================================================================
// Detail screen layout decisions (UI pass, RoleDetail board).
// -----------------------------------------------------------------------------
// The role page, project page, booking and application detail share one
// shape: round buttons on top, a white section card with a facts row, then
// section cards, and the one committing action in the floating bar. What
// each fact cell says and which actions a screen shows are decided here,
// pure and tested, so the screens only lay them out.
// =============================================================================

// -----------------------------------------------------------------------------
// Facts row: the shoot cell
// -----------------------------------------------------------------------------

export interface ShootFact {
  /** First to last shoot day, shortest form ("12–14 Jan"; one day: "12 Jan"). */
  readonly span: string;
  /** How many days the shoot is, or null when the window has no end date. */
  readonly days: number | null;
}

const DAY_MS = 86_400_000;

/** A "YYYY-MM-DD" calendar day as local noon, so no time zone moves it a day. */
function calendarDayToDate(day: string): Date {
  const [y, m, d] = day.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

/** Whole calendar days from `a` to `b` as the device shows them, both counted. */
function inclusiveDays(a: Date, b: Date): number {
  const ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((ub - ua) / DAY_MS) + 1;
}

/** True when the sorted calendar days run without a gap (21, 22, 23 …). */
function isContiguousRun(days: readonly string[]): boolean {
  for (let i = 1; i < days.length; i += 1) {
    if (inclusiveDays(calendarDayToDate(days[i - 1]), calendarDayToDate(days[i])) !== 2) return false;
  }
  return true;
}

/**
 * The shoot as one fact cell: the dates as the value and the day count as
 * its caption. Separate days (DAYS mode) that run without a gap read as their
 * span ("21–23 Dec"); days with gaps are listed one by one ("21, 24, 28 Dec"),
 * never as a span that would pass off the days between as shoot days. Either
 * way the count is the listed days. A range counts every day in it. Null when
 * the project has no dates yet.
 */
export function shootFact(window: ShootWindow, lang: DateLang, now: Date = new Date()): ShootFact | null {
  const days = shootWindowDays(window);
  if (days.length > 0) {
    if (!isContiguousRun(days)) {
      const list = formatShootWindow(window, lang, { maxListedDays: Number.POSITIVE_INFINITY, now });
      if (list) return { span: list, days: days.length };
    }
    const first = calendarDayToDate(days[0]);
    const last = days.length > 1 ? calendarDayToDate(days[days.length - 1]) : null;
    return { span: formatDateRange(first, last, lang, now), days: days.length };
  }
  if (!window.shootStart) return null;
  const start = new Date(window.shootStart);
  if (Number.isNaN(start.getTime())) return null;
  const end = window.shootEnd ? new Date(window.shootEnd) : null;
  if (!end || Number.isNaN(end.getTime())) {
    return { span: formatDateRange(start, null, lang, now), days: null };
  }
  const count = inclusiveDays(start, end);
  return { span: formatDateRange(start, end, lang, now), days: count > 0 ? count : null };
}

export interface FactCell {
  readonly key: string;
  /** What the fact is, spoken first ("Pay", "Shoot dates"). */
  readonly label: string;
  /** The answer, large ("EGP 4,000", "12–14 Jan", "Giza"). */
  readonly value: string;
  /** The line under it; defaults to the label ("Pay", "3 days"). */
  readonly caption?: string;
}

/**
 * Text size (Dynamic Type / Android font scale) from which the facts row
 * stacks its cells one under another: side by side, a value like "16 Dec
 * 2026 – 20 Jan 2027" would break inside a third of the card.
 */
export const FACTS_ROW_STACK_FONT_SCALE = 1.35;

/** True when the facts row should stack its cells at this text size. */
export function factsRowStacks(fontScale: number): boolean {
  return Number.isFinite(fontScale) && fontScale >= FACTS_ROW_STACK_FONT_SCALE;
}

type Translate = (key: string, options?: Record<string, unknown>) => string;

/** The shoot fact as one row value: "12–14 Jan · 3 days" (the count when known). */
export function shootFactLine(fact: ShootFact, t: Translate): string {
  return fact.days !== null ? `${fact.span} · ${t('roles.shootDaysCount', { count: fact.days })}` : fact.span;
}

/**
 * The facts row in reading order, Pay · Shoot dates · Where, leaving out a
 * fact the screen does not know (no cell with a dash). The shoot cell says
 * the day count under the dates when the window has an end.
 */
export function detailFactCells(
  input: { pay: string | null; shoot: ShootFact | null; place: string | null },
  t: Translate,
): FactCell[] {
  const cells: (FactCell | null)[] = [
    input.pay ? { key: 'pay', label: t('bookings.payLabel'), value: input.pay } : null,
    input.shoot
      ? {
          key: 'shoot',
          label: t('bookings.shootDatesLabel'),
          value: input.shoot.span,
          ...(input.shoot.days !== null
            ? { caption: t('roles.shootDaysCount', { count: input.shoot.days }) }
            : null),
        }
      : null,
    input.place ? { key: 'where', label: t('offerCard.whereLabel'), value: input.place } : null,
  ];
  return cells.filter((cell): cell is FactCell => cell !== null);
}

// -----------------------------------------------------------------------------
// Role page
// -----------------------------------------------------------------------------

/** Only a live application can be withdrawn: BOOKED is a commitment, the rest are final. */
export const WITHDRAWABLE_APPLICATION_STATUSES: readonly string[] = ['SUBMITTED', 'SHORTLISTED'];

/** What the floating bar's primary shows on the role page. */
export type RolePrimary =
  /** Amber "Apply for this role". */
  | 'apply'
  /** Inert, neutral: the talent already applied (status in the label). */
  | 'applied'
  /** Inert: the shoot is over. */
  | 'ended'
  /** Inert: the apply-by date passed. */
  | 'closed'
  /** Inert: the role was closed, or the server no longer serves it as open. */
  | 'unavailable';

export interface RoleDetailActions {
  readonly primary: RolePrimary;
  /** Withdraw (in the page, destructive): a live application whose id the list handed over. */
  readonly canWithdraw: boolean;
}

export function roleDetailActions(input: {
  applyState: RoleApplyState;
  myApplicationStatus: string | null;
  /** The route's `applicationId` (the applications list passes it). */
  applicationId: string | null | undefined;
}): RoleDetailActions {
  const primary: RolePrimary =
    input.applyState === 'open'
      ? 'apply'
      : input.applyState === 'applied'
        ? 'applied'
        : input.applyState === 'ended'
          ? 'ended'
          : input.applyState === 'closed'
            ? 'unavailable'
            : 'closed';
  return {
    primary,
    canWithdraw:
      Boolean(input.applicationId) &&
      input.myApplicationStatus !== null &&
      WITHDRAWABLE_APPLICATION_STATUSES.includes(input.myApplicationStatus),
  };
}

export interface RoleMatchNote {
  /** The match tier line, only while the role is open to this talent. */
  readonly tier: Exclude<MatchTier, 'NONE'> | null;
  /** The apply-by date (ISO), only while it has not passed. */
  readonly applyBy: string | null;
}

/**
 * The match card: the tier while the talent can still apply, and the apply-by
 * date while it is ahead. Null (no card) when there is neither.
 */
export function roleMatchNote(input: {
  applyState: RoleApplyState;
  tier: MatchTier;
  applyDeadline: string | null;
  now?: Date;
}): RoleMatchNote | null {
  const tier = input.applyState === 'open' && input.tier !== 'NONE' ? input.tier : null;
  const deadline = deadlineStateOf(input.applyDeadline, input.now);
  const applyBy = input.applyDeadline && deadline && !deadline.expired ? input.applyDeadline : null;
  return tier || applyBy ? { tier, applyBy } : null;
}

// -----------------------------------------------------------------------------
// Booking detail
// -----------------------------------------------------------------------------

export type BookingPrimary =
  | { readonly action: 'accept' }
  | {
      readonly action: 'complete';
      /** The shoot has not ended: the server refuses it, so the button waits. */
      readonly tooEarly: boolean;
      /** The last shoot day (ISO) the button waits for, when known. */
      readonly shootEnd: string | null;
    };

export interface BookingDetailActions {
  /** The one committing action, in the floating bar. Null: no bar. */
  readonly primary: BookingPrimary | null;
  /** Talent Decline (destructive, in the page, beside nothing amber). */
  readonly decline: boolean;
  /** Producer "…" with Cancel booking. */
  readonly more: boolean;
}

/**
 *   Talent, ISSUED      Accept offer (bar) · Decline (page)
 *   Producer, ISSUED    "…" → Cancel
 *   Producer, ACCEPTED  Mark complete (bar; waits for the shoot to end) · "…" → Cancel
 * A closed booking (a block stands between the two sides) has no actions, and
 * neither does an admin reading it.
 */
export function bookingDetailActions(input: {
  status: BookingStatus;
  /** The signed-in user's role (not the screen's TALENT/PRODUCER reading of it). */
  viewer: 'TALENT' | 'PRODUCER' | 'ADMIN';
  closed: boolean;
  shootStart: string | null;
  shootEnd: string | null;
  now?: Date;
}): BookingDetailActions {
  if (input.closed || input.viewer === 'ADMIN') return { primary: null, decline: false, more: false };
  if (input.viewer === 'TALENT') {
    const offer = input.status === 'ISSUED';
    return { primary: offer ? { action: 'accept' } : null, decline: offer, more: false };
  }
  const more = input.status === 'ISSUED' || input.status === 'ACCEPTED';
  if (input.status !== 'ACCEPTED') return { primary: null, decline: false, more };
  const shootEnd = lastShootDay(input.shootStart, input.shootEnd);
  return {
    primary: {
      action: 'complete',
      tooEarly: !shootIsOver(shootEnd, input.now),
      shootEnd,
    },
    decline: false,
    more,
  };
}

/** The last shoot day a "the shoot is done" action waits for: shootEnd, else shootStart. */
function lastShootDay(shootStart: string | null, shootEnd: string | null): string | null {
  return shootEnd ?? shootStart ?? null;
}

/** Same "day after the last day" rule as the feed; a project without dates counts as over. */
function shootIsOver(lastDay: string | null, now?: Date): boolean {
  return lastDay === null || hasShootEnded(lastDay, now);
}

/** One of the talent's own marks on an accepted booking. */
export type TalentShootStep = 'attendance' | 'done';

export interface TalentShootSteps {
  /** "Confirm attendance": an accepted booking the talent has not confirmed yet. */
  readonly confirmAttendance: boolean;
  /**
   * "Mark shoot complete": an accepted booking the talent has not marked
   * done, once the last shoot day is over (the producer's own rule; the
   * server refuses it before then).
   */
  readonly markDone: boolean;
}

/**
 * The talent's own marks on an accepted booking (B8). Neither changes the
 * status or unlocks rating. An older server leaves `talentAttendanceConfirmedAt`
 * out of the booking altogether (absent, not null): its routes do not exist,
 * so both actions stay hidden. A closed booking takes neither.
 */
export function talentShootSteps(input: {
  booking: Pick<
    BookingView,
    'status' | 'role' | 'talentAttendanceConfirmedAt' | 'talentCompletedAt'
  >;
  closed: boolean;
  now?: Date;
}): TalentShootSteps {
  const { booking } = input;
  const supported = 'talentAttendanceConfirmedAt' in booking;
  if (!supported || input.closed || booking.status !== 'ACCEPTED') {
    return { confirmAttendance: false, markDone: false };
  }
  const lastDay = lastShootDay(booking.role?.shootStart ?? null, booking.role?.shootEnd ?? null);
  return {
    confirmAttendance: !booking.talentAttendanceConfirmedAt,
    markDone: !booking.talentCompletedAt && shootIsOver(lastDay, input.now),
  };
}

/**
 * The booking a talent mark answered with, on top of the one on screen. A
 * write's answer may leave `producerPhone` out (it is sent on the talent's
 * own reads only), so the phone already shown is kept unless the answer
 * carries the key itself.
 */
export function withKeptProducerPhone(previous: BookingView, updated: BookingView): BookingView {
  if ('producerPhone' in updated || !('producerPhone' in previous)) return updated;
  return { ...updated, producerPhone: previous.producerPhone };
}
