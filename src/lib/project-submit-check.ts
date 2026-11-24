import { PROJECT_ERROR_CODES } from './project-error-codes';

// =============================================================================
// What stops a draft from being submitted (production round 2, decision 6).
// -----------------------------------------------------------------------------
// Mirrors the server's submit guards in the order it checks them — location,
// then shoot dates, then at least one role — so the Review step can block
// Submit with the same words the server's refusal maps to, and the draft hub
// can send "Continue" to the step that is missing something.
// =============================================================================

export const PROJECT_SUBMIT_BLOCKERS = {
  LOCATION: 'location',
  DATES: 'dates',
  ROLES: 'roles',
} as const satisfies Record<string, string>;

export type ProjectSubmitBlocker =
  (typeof PROJECT_SUBMIT_BLOCKERS)[keyof typeof PROJECT_SUBMIT_BLOCKERS];

/** One copy key per blocker — used for the client check and the server refusal alike. */
export const SUBMIT_BLOCKER_COPY = {
  [PROJECT_SUBMIT_BLOCKERS.LOCATION]: 'projects.review.errors.missingLocation',
  [PROJECT_SUBMIT_BLOCKERS.DATES]: 'projects.review.errors.missingDates',
  [PROJECT_SUBMIT_BLOCKERS.ROLES]: 'projects.review.errors.minOneRole',
} as const satisfies Record<ProjectSubmitBlocker, string>;

interface PlaceFields {
  readonly city: string | null;
  readonly governorate: string | null;
}

interface SubmitFields extends PlaceFields {
  readonly shootStart: string | null;
  readonly roles: readonly unknown[];
}

const filled = (value: string | null): boolean => (value ?? '').trim() !== '';

/** Both governorate and city — a draft may have neither yet. */
export function hasProjectLocation(project: PlaceFields): boolean {
  return filled(project.city) && filled(project.governorate);
}

export function projectSubmitBlockers(project: SubmitFields): ProjectSubmitBlocker[] {
  const blockers: ProjectSubmitBlocker[] = [];
  if (!hasProjectLocation(project)) blockers.push(PROJECT_SUBMIT_BLOCKERS.LOCATION);
  if (!filled(project.shootStart)) blockers.push(PROJECT_SUBMIT_BLOCKERS.DATES);
  if (project.roles.length === 0) blockers.push(PROJECT_SUBMIT_BLOCKERS.ROLES);
  return blockers;
}

const REFUSAL_BLOCKERS: Readonly<Record<string, ProjectSubmitBlocker>> = {
  [PROJECT_ERROR_CODES.LocationRequired]: PROJECT_SUBMIT_BLOCKERS.LOCATION,
  [PROJECT_ERROR_CODES.ShootDatesRequired]: PROJECT_SUBMIT_BLOCKERS.DATES,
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
