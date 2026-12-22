import { USAGE_TERMS_MAX_LENGTH, type IssueBookingInput } from '../shared/dto/booking';
import type { ConsentItem } from '../shared/dto/consent';

import { platformDayOf } from './apply-deadline';
import { isCalendarDay, todayCalendarDay } from './calendar-days';

// =============================================================================
// Send offer: the reply-by day and the usage rights (B8).
// -----------------------------------------------------------------------------
// Both are optional and informational: nothing expires and no status changes.
// The server judges the reply-by day by Cairo calendar days, from today up to
// and including the project's first shoot day when it has one, and refuses
// anything else with 400 VALIDATION_FAILED, `params.field: "replyBy"`. This
// is the client's copy of that rule, so the sheet says so under the field
// before the round trip, and the reading of the refusal, so it lands under
// the same field after one. Pure: `now` is passed in by tests.
// =============================================================================

export const REPLY_BY_ISSUES = {
  PAST: 'past',
  AFTER_SHOOT: 'afterShoot',
  INVALID: 'invalid',
} as const satisfies Record<string, string>;

export type ReplyByIssue = (typeof REPLY_BY_ISSUES)[keyof typeof REPLY_BY_ISSUES];

export const USAGE_TERMS_ISSUES = {
  TOO_LONG: 'tooLong',
  INVALID: 'invalid',
} as const satisfies Record<string, string>;

export type UsageTermsIssue = (typeof USAGE_TERMS_ISSUES)[keyof typeof USAGE_TERMS_ISSUES];

/** The words under each field, one per issue. */
export const REPLY_BY_ISSUE_COPY = {
  [REPLY_BY_ISSUES.PAST]: 'applications.producer.offerErrors.replyByPast',
  [REPLY_BY_ISSUES.AFTER_SHOOT]: 'applications.producer.offerErrors.replyByAfterShoot',
  [REPLY_BY_ISSUES.INVALID]: 'applications.producer.offerErrors.replyByInvalid',
} as const satisfies Record<ReplyByIssue, string>;

export const USAGE_TERMS_ISSUE_COPY = {
  [USAGE_TERMS_ISSUES.TOO_LONG]: 'applications.producer.offerErrors.usageTooLong',
  [USAGE_TERMS_ISSUES.INVALID]: 'applications.producer.offerErrors.usageInvalid',
} as const satisfies Record<UsageTermsIssue, string>;

export interface ReplyByBounds {
  /** Today in Cairo, `YYYY-MM-DD`. */
  readonly min: string;
  /** The first shoot day in Cairo, or null when the project has no dates. */
  readonly max: string | null;
}

/** The days the picker offers: today (Cairo) up to the first shoot day. */
export function replyByBounds(shootStart: string | null | undefined, now: Date = new Date()): ReplyByBounds {
  return { min: todayCalendarDay(now), max: platformDayOf(shootStart) };
}

/**
 * Can any day be picked? Not once the first shoot day is behind today
 * (Cairo): the sheet then leaves the field out.
 */
export function replyBySettable(bounds: ReplyByBounds): boolean {
  return bounds.max === null || bounds.max >= bounds.min;
}

/** The first rule a picked reply-by day breaks; null when it is fine or unset. */
export function replyByIssue(
  replyBy: string | null,
  shootStart: string | null | undefined,
  now: Date = new Date(),
): ReplyByIssue | null {
  if (replyBy === null) return null;
  if (!isCalendarDay(replyBy)) return REPLY_BY_ISSUES.INVALID;
  const { min, max } = replyByBounds(shootStart, now);
  if (replyBy < min) return REPLY_BY_ISSUES.PAST;
  if (max !== null && replyBy > max) return REPLY_BY_ISSUES.AFTER_SHOOT;
  return null;
}

/** Usage rights over the limit once trimmed; null when it is fine. */
export function usageTermsIssue(usageTerms: string): UsageTermsIssue | null {
  return usageTerms.trim().length > USAGE_TERMS_MAX_LENGTH ? USAGE_TERMS_ISSUES.TOO_LONG : null;
}

/**
 * The book body. Each optional key is sent only when it is set, so a body
 * without them is exactly what an older build sends. `consents` carries the
 * offer's stored tick (contract B5), sent only when ticked.
 */
export function issueBookingBody(input: {
  note: string;
  replyBy: string | null;
  usageTerms: string;
  consents?: ConsentItem[];
}): IssueBookingInput {
  const note = input.note.trim();
  const usageTerms = input.usageTerms.trim();
  return {
    ...(note ? { note } : null),
    ...(input.replyBy ? { replyBy: input.replyBy } : null),
    ...(usageTerms ? { usageTerms } : null),
    ...(input.consents && input.consents.length > 0 ? { consents: input.consents } : null),
  };
}

export interface OfferFieldErrors {
  readonly replyBy?: ReplyByIssue;
  readonly usageTerms?: UsageTermsIssue;
}

interface RefusalLike {
  readonly code?: unknown;
  readonly params?: unknown;
}

const VALIDATION_FAILED = 'VALIDATION_FAILED';

/** The fields a VALIDATION_FAILED refusal names: `params.field`, or its Zod issues' paths. */
function refusedFields(params: Record<string, unknown>): string[] {
  const fields: string[] = [];
  if (typeof params.field === 'string') fields.push(params.field);
  if (Array.isArray(params.issues)) {
    for (const issue of params.issues) {
      const path = (issue as { path?: unknown } | null)?.path;
      if (Array.isArray(path) && typeof path[0] === 'string') fields.push(path[0]);
    }
  }
  return fields;
}

/**
 * A refused offer as errors under the sheet's fields, or null when it is not
 * about them (a toast says those). `params.today` names the reply-by day as
 * before today; `params.shootStart` as after the first shoot day.
 */
export function offerFieldErrors(err: unknown): OfferFieldErrors | null {
  if (typeof err !== 'object' || err === null) return null;
  const { code, params } = err as RefusalLike;
  if (code !== VALIDATION_FAILED || typeof params !== 'object' || params === null) return null;
  const p = params as Record<string, unknown>;
  const fields = refusedFields(p);
  const errors: { replyBy?: ReplyByIssue; usageTerms?: UsageTermsIssue } = {};
  if (fields.includes('replyBy')) {
    errors.replyBy =
      p.shootStart !== undefined
        ? REPLY_BY_ISSUES.AFTER_SHOOT
        : p.today !== undefined
          ? REPLY_BY_ISSUES.PAST
          : REPLY_BY_ISSUES.INVALID;
  }
  if (fields.includes('usageTerms')) {
    const tooLong = Array.isArray(p.issues) && p.issues.some((issue) => (issue as { code?: unknown } | null)?.code === 'too_big');
    errors.usageTerms = tooLong ? USAGE_TERMS_ISSUES.TOO_LONG : USAGE_TERMS_ISSUES.INVALID;
  }
  return errors.replyBy || errors.usageTerms ? errors : null;
}
