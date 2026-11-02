// =============================================================================
// Role error codes — mirrored from the backend's ErrorCodes.
// -----------------------------------------------------------------------------
// Its own module (like project-error-codes.ts) so the classifier below stays
// testable without pulling api.ts → expo-constants into jest.
// =============================================================================

export const ROLE_ERROR_CODES = {
  /**
   * 409 from PATCH /roles/:id. The backend uses it for two different things:
   * the project left an editable state (in review / closed / raced a
   * submit), and a merged-row invariant (ages, pay amount, skills overlap).
   */
  NotEditable: 'ROLE_NOT_EDITABLE',
  /**
   * 409 from DELETE /roles/:id (QA 2026-11-02): the role was ever published
   * or holds an application, so it can only be closed.
   */
  NotDeletable: 'ROLE_NOT_DELETABLE',
  /** 400 — an ADULT role whose age bounds go below 18. */
  AgeBelowAdult: 'ROLE_AGE_BELOW_ADULT',
} as const satisfies Record<string, string>;

export type RoleErrorCode = (typeof ROLE_ERROR_CODES)[keyof typeof ROLE_ERROR_CODES];

/** Every state refusal's message starts with this; invariant failures don't. */
const STATE_REFUSAL_PREFIX = 'Role not editable';

export type RoleSaveErrorKind = 'notEditable' | 'crossState' | null;

/**
 * Which friendly message a failed role save deserves. `notEditable` — the
 * call is in review or closed, nothing the producer can fix in the form.
 * `crossState` — a 409 the form can fix, shown with the server's detail.
 */
export function roleSaveErrorKind(err: {
  readonly status?: number;
  readonly code?: string;
  readonly message?: string;
}): RoleSaveErrorKind {
  if (err.code === ROLE_ERROR_CODES.NotEditable) {
    return (err.message ?? '').startsWith(STATE_REFUSAL_PREFIX) ? 'notEditable' : 'crossState';
  }
  if (err.status === 409) return 'crossState';
  return null;
}
