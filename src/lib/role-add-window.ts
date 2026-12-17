// Relative imports: jest's logic project resolves no path aliases.
import { platformDayOf } from './apply-deadline';
import { todayCalendarDay } from './calendar-days';
import { PROJECT_ERROR_CODES } from './project-error-codes';

// =============================================================================
// When a role can still be added to a call (production round 4, rolebug).
// -----------------------------------------------------------------------------
// Roles can be added until the call's application deadline (`applyDeadline`).
// The deadline is judged by Cairo calendar days, like every deadline rule
// (SET1-CONTRACT §G, src/lib/apply-deadline.ts): adding is open through the
// whole deadline day and closed from the next day on. No deadline (legacy
// calls, early drafts) means adding stays open. Editing a role that exists is
// not affected.
// =============================================================================

/** Shown where the Add entry would be, and by the role builder opened anyway. */
export const ROLE_ADD_CLOSED_COPY = 'projects.role.addClosed';
/** A save the server refused because the deadline has passed. */
export const ROLE_ADD_REFUSED_COPY = 'projects.role.errors.deadlinePassed';

/**
 * The code the server refuses a role added after the deadline with. Pending
 * backend confirmation: it is the code the server already sends when a
 * reopen date is not in the future, so it is assumed here as well. The
 * apply-deadline "past" code is treated the same way, in case that is the
 * one sent.
 */
export const ROLE_ADD_DEADLINE_PASSED_CODES: readonly string[] = [
  PROJECT_ERROR_CODES.DeadlinePassed,
  PROJECT_ERROR_CODES.ApplyDeadlinePast,
];

/**
 * Is this refused save a role added after the deadline? Edits are judged as
 * before, so a deadline code on an edit is not this.
 */
export function isRoleAddDeadlineRefusal(
  refusal: { readonly code?: string } | null,
  isEdit: boolean,
): boolean {
  return !isEdit && !!refusal?.code && ROLE_ADD_DEADLINE_PASSED_CODES.includes(refusal.code);
}

/** True once the deadline's Cairo day is behind today. Missing or unreadable: false. */
export function roleAddingClosed(
  applyDeadline: string | null | undefined,
  now: Date = new Date(),
): boolean {
  const deadlineDay = platformDayOf(applyDeadline);
  return deadlineDay !== null && deadlineDay < todayCalendarDay(now);
}

/**
 * What the role builder shows once its call has loaded: the form to edit a
 * role, the form to add one, or the reason adding is closed (no form).
 */
export type RoleBuilderMode = 'edit' | 'add' | 'addClosed';

export function roleBuilderMode({
  isEdit,
  applyDeadline,
  now = new Date(),
}: {
  readonly isEdit: boolean;
  readonly applyDeadline: string | null | undefined;
  readonly now?: Date;
}): RoleBuilderMode {
  if (isEdit) return 'edit';
  return roleAddingClosed(applyDeadline, now) ? 'addClosed' : 'add';
}
