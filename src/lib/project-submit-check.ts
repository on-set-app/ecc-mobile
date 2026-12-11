import { APPLY_DEADLINE_ISSUES, applyDeadlineIssue, type ApplyDeadlineIssue } from './apply-deadline';
import { PROJECT_ERROR_CODES } from './project-error-codes';

// =============================================================================
// What stops a draft from being submitted (production round 2, decision 6).
// -----------------------------------------------------------------------------
// Mirrors the server's submit guards in the order it checks them — location,
// then shoot dates, then at least one role — so the Review step can block
// Submit with the same words the server's refusal maps to, and the draft hub
// can send "Continue" to the step that is missing something.
//
// Round 4 (G): the application deadline is required too. It has three ways to
// be wrong — missing, past, after the shoot start (apply-deadline.ts) — and
// each is its own blocker so Review can say which, rather than letting an
// invalid date through to a server refusal. At most one of the three applies.
// =============================================================================

export const PROJECT_SUBMIT_BLOCKERS = {
  LOCATION: 'location',
  DATES: 'dates',
  DEADLINE: 'deadline',
  DEADLINE_PAST: 'deadlinePast',
  DEADLINE_AFTER_SHOOT: 'deadlineAfterShoot',
  ROLES: 'roles',
} as const satisfies Record<string, string>;

export type ProjectSubmitBlocker =
  (typeof PROJECT_SUBMIT_BLOCKERS)[keyof typeof PROJECT_SUBMIT_BLOCKERS];

/** One copy key per blocker — used for the client check and the server refusal alike. */
export const SUBMIT_BLOCKER_COPY = {
  [PROJECT_SUBMIT_BLOCKERS.LOCATION]: 'projects.review.errors.missingLocation',
  [PROJECT_SUBMIT_BLOCKERS.DATES]: 'projects.review.errors.missingDates',
  [PROJECT_SUBMIT_BLOCKERS.DEADLINE]: 'projects.review.errors.missingDeadline',
  [PROJECT_SUBMIT_BLOCKERS.DEADLINE_PAST]: 'projects.review.errors.deadlinePast',
  [PROJECT_SUBMIT_BLOCKERS.DEADLINE_AFTER_SHOOT]: 'projects.review.errors.deadlineAfterShoot',
  [PROJECT_SUBMIT_BLOCKERS.ROLES]: 'projects.review.errors.minOneRole',
} as const satisfies Record<ProjectSubmitBlocker, string>;

interface PlaceFields {
  readonly city: string | null;
  readonly governorate: string | null;
}

interface SubmitFields extends PlaceFields {
  readonly shootStart: string | null;
  readonly applyDeadline: string | null;
  readonly roles: readonly unknown[];
}

const DEADLINE_ISSUE_BLOCKERS = {
  [APPLY_DEADLINE_ISSUES.REQUIRED]: PROJECT_SUBMIT_BLOCKERS.DEADLINE,
  [APPLY_DEADLINE_ISSUES.PAST]: PROJECT_SUBMIT_BLOCKERS.DEADLINE_PAST,
  [APPLY_DEADLINE_ISSUES.AFTER_SHOOT]: PROJECT_SUBMIT_BLOCKERS.DEADLINE_AFTER_SHOOT,
} as const satisfies Record<ApplyDeadlineIssue, ProjectSubmitBlocker>;

const DEADLINE_BLOCKERS: readonly ProjectSubmitBlocker[] = Object.values(DEADLINE_ISSUE_BLOCKERS);

const filled = (value: string | null): boolean => (value ?? '').trim() !== '';

/** Both governorate and city — a draft may have neither yet. */
export function hasProjectLocation(project: PlaceFields): boolean {
  return filled(project.city) && filled(project.governorate);
}

/** `now` is passed in by tests; the deadline is judged by Cairo days. */
export function projectSubmitBlockers(
  project: SubmitFields,
  now: Date = new Date(),
): ProjectSubmitBlocker[] {
  const blockers: ProjectSubmitBlocker[] = [];
  if (!hasProjectLocation(project)) blockers.push(PROJECT_SUBMIT_BLOCKERS.LOCATION);
  if (!filled(project.shootStart)) blockers.push(PROJECT_SUBMIT_BLOCKERS.DATES);
  const deadline = applyDeadlineIssue({
    applyDeadline: project.applyDeadline,
    shootStart: project.shootStart,
    now,
  });
  if (deadline) blockers.push(DEADLINE_ISSUE_BLOCKERS[deadline]);
  if (project.roles.length === 0) blockers.push(PROJECT_SUBMIT_BLOCKERS.ROLES);
  return blockers;
}

/** The deadline blocker in a list — Review shows it on the deadline row. */
export function deadlineBlockerOf(
  blockers: readonly ProjectSubmitBlocker[],
): ProjectSubmitBlocker | null {
  return blockers.find((blocker) => DEADLINE_BLOCKERS.includes(blocker)) ?? null;
}

const REFUSAL_BLOCKERS: Readonly<Record<string, ProjectSubmitBlocker>> = {
  [PROJECT_ERROR_CODES.LocationRequired]: PROJECT_SUBMIT_BLOCKERS.LOCATION,
  [PROJECT_ERROR_CODES.ShootDatesRequired]: PROJECT_SUBMIT_BLOCKERS.DATES,
  [PROJECT_ERROR_CODES.ApplyDeadlineRequired]: PROJECT_SUBMIT_BLOCKERS.DEADLINE,
  [PROJECT_ERROR_CODES.ApplyDeadlinePast]: PROJECT_SUBMIT_BLOCKERS.DEADLINE_PAST,
  [PROJECT_ERROR_CODES.ApplyDeadlineAfterShoot]: PROJECT_SUBMIT_BLOCKERS.DEADLINE_AFTER_SHOOT,
  [PROJECT_ERROR_CODES.RequiresRole]: PROJECT_SUBMIT_BLOCKERS.ROLES,
};

/** The blocker a submit refusal names, or null for any other error. */
export function submitRefusalBlocker(err: { readonly code?: string }): ProjectSubmitBlocker | null {
  return (err.code && REFUSAL_BLOCKERS[err.code]) || null;
}

/** Copy for a failed DELETE of a draft. */
export function deleteDraftErrorKey(err: { readonly code?: string } | null): string {
  if (err?.code === PROJECT_ERROR_CODES.NotEditable) {
    // The call went live between load and tap: Close, not Delete.
    return 'projects.detail.deleteDraft.errors.notDraft';
  }
  if (err?.code === PROJECT_ERROR_CODES.NotDeletable) {
    // Ever published, or holds applications: never deletable.
    return 'projects.detail.deleteDraft.errors.notDeletable';
  }
  return 'projects.detail.deleteDraft.errors.generic';
}
