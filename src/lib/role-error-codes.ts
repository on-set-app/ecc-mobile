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
  /** 400 — a role for adults whose age bounds go below 18. */
  AgeBelowAdult: 'ROLE_AGE_BELOW_ADULT',
  /**
   * 400 (B7, switch on) — a role for guardian-managed minors with no upper
   * age, or a bound above 17. `params.field` is "ageMin" or "ageMax".
   */
  KidAgeRange: 'ROLE_KID_AGE_RANGE',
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

/** The backend's Zod param that carries an app error code on one issue. */
const ISSUE_APP_CODE_PARAM = 'appCode';
const VALIDATION_FAILED_CODE = 'VALIDATION_FAILED';

/**
 * Whether a failed role save is the 18+ floor. The service throws it as its
 * own code; the request DTO reports it as a coded issue inside
 * VALIDATION_FAILED. Both get the same localized line.
 */
export function isRoleAgeBelowAdult(err: {
  readonly status?: number;
  readonly code?: string;
  readonly params?: Record<string, unknown>;
}): boolean {
  if (err.code === ROLE_ERROR_CODES.AgeBelowAdult) return true;
  if (err.code !== VALIDATION_FAILED_CODE) return false;
  const issues = err.params?.issues;
  if (!Array.isArray(issues)) return false;
  return issues.some((issue: unknown) => {
    const params = (issue as { params?: Record<string, unknown> } | null)?.params;
    return params?.[ISSUE_APP_CODE_PARAM] === ROLE_ERROR_CODES.AgeBelowAdult;
  });
}

/**
 * The age box a 400 ROLE_KID_AGE_RANGE is about (`params.field`; the upper
 * age when the server names neither), or null for any other refusal.
 */
export function roleKidAgeRangeField(err: {
  readonly code?: string;
  readonly params?: Record<string, unknown>;
}): 'ageMin' | 'ageMax' | null {
  if (err.code !== ROLE_ERROR_CODES.KidAgeRange) return null;
  return err.params?.field === 'ageMin' ? 'ageMin' : 'ageMax';
}

/** Each role range as [min, max] field names; the server reports an inverted pair on max. */
const ROLE_RANGE_PAIRS = [
  ['ageMin', 'ageMax'],
  ['heightMinCm', 'heightMaxCm'],
  ['weightMinKg', 'weightMaxKg'],
] as const;

export type RoleRangeMaxField = (typeof ROLE_RANGE_PAIRS)[number][1];

/**
 * Which range a merged-row 409 ("heightMaxCm must be on or after
 * heightMinCm") is about, so the form can mark that box. Null otherwise.
 */
export function roleRangeConflictField(message: string | undefined): RoleRangeMaxField | null {
  if (!message) return null;
  const pair = ROLE_RANGE_PAIRS.find(([min, max]) => message.includes(max) && message.includes(min));
  return pair ? pair[1] : null;
}
