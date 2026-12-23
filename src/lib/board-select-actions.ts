import type { ApplicationStatus } from '../shared/enums';

import { canCompare, isRejectable } from './applicant-compare';

// =============================================================================
// The applicants board's Select mode: which of its actions the selection
// allows. Select sits in the header (no longer inside "…"), and its toolbar
// holds Compare, Shortlist and Not this time.
//
//   Compare        2–4 people of one role (applicant-compare.ts);
//   Shortlist      the selected people still waiting (SUBMITTED), for whoever
//                  may shortlist, while the call is open to casting;
//   Not this time  the selected people still live, for whoever may decide.
//
// The server has no bulk shortlist, so the people are shortlisted one call
// at a time (shortlistMany); each call is the single shortlist's own.
// =============================================================================

/** Mirrors the backend's shortlist transition (SUBMITTED → SHORTLISTED). */
export function isShortlistable(status: ApplicationStatus): boolean {
  return status === 'SUBMITTED';
}

export interface SelectActionsInput {
  readonly selected: readonly { readonly id: string; readonly roleId: string; readonly status: ApplicationStatus }[];
  readonly mayShortlist: boolean;
  readonly mayDecide: boolean;
  /** False on a closed call or an archived draft: shortlisting waits. */
  readonly castingOpen: boolean;
}

export interface SelectActions {
  readonly compareEnabled: boolean;
  /** Null when the caller may not shortlist here: the toolbar leaves it out. */
  readonly shortlistIds: readonly string[] | null;
  /** Null when the caller may not decide: the toolbar leaves it out. */
  readonly rejectIds: readonly string[] | null;
}

export function selectActions({ selected, mayShortlist, mayDecide, castingOpen }: SelectActionsInput): SelectActions {
  return {
    compareEnabled: canCompare(selected),
    shortlistIds:
      mayShortlist && castingOpen ? selected.filter((app) => isShortlistable(app.status)).map((app) => app.id) : null,
    rejectIds: mayDecide ? selected.filter((app) => isRejectable(app.status)).map((app) => app.id) : null,
  };
}

export interface ShortlistManyResult {
  /** The ids the server shortlisted. */
  readonly shortlisted: readonly string[];
  /** The ids it refused, or whose answer never came. */
  readonly failed: readonly string[];
  /** The first error, for the toast's wording. */
  readonly firstError: unknown;
}

/** Shortlists each id in turn; one refusal does not stop the rest. */
export async function shortlistMany(
  ids: readonly string[],
  shortlistOne: (id: string) => Promise<unknown>,
): Promise<ShortlistManyResult> {
  const shortlisted: string[] = [];
  const failed: string[] = [];
  let firstError: unknown = null;
  for (const id of ids) {
    try {
      await shortlistOne(id);
      shortlisted.push(id);
    } catch (err) {
      failed.push(id);
      if (firstError === null) firstError = err;
    }
  }
  return { shortlisted, failed, firstError };
}
