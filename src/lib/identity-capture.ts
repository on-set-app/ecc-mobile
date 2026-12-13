import { ProducerEntityTypes } from '../shared/enums';
import { producerEntityType, type ChecklistActionType } from './producer-verification';
import { producerSubmitFailure } from './producer-verification-submit';
import type { VerificationAudience } from './verification-checks';
import { VERIFICATION_ERROR_CODES } from './verification-error-codes';

// =============================================================================
// Identity capture (the Didit flow) — what the screen offers, free of React.
// -----------------------------------------------------------------------------
// /verify-identity/start for a talent; /verify-producer/identity for an
// INDIVIDUAL producer when the identity config says DIDIT.
//
// A talent's identity is checked once: an approved one has nothing to start.
// A producer's approval runs out, so the checklist may send them here to
// renew (or re-file) over an identity that is already approved. It says so
// with `?action=`, which it only sets when the summary names the document as
// missing or the account's approval has expired.
// =============================================================================

const CHECKLIST_ACTIONS: readonly ChecklistActionType[] = ['add', 'resubmit', 'renew'];

/** The `?action=` param of /verify-producer/identity. */
export function checklistActionParam(value: string | string[] | undefined): ChecklistActionType | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return CHECKLIST_ACTIONS.find((action) => action === raw) ?? null;
}

/** The fields of the latest identity check the screen decides on. */
export interface LatestIdentityCheck {
  status?: string | null;
  provider?: string | null;
  providerStatus?: string | null;
}

export interface IdentityCaptureInput {
  audience: VerificationAudience;
  latest: LatestIdentityCheck | null;
  /** The server refused to open a session for this account. */
  refused: boolean;
  /** The provider is off, or this build has no native module. */
  unavailable: boolean;
  /** Producer only: the checklist action that opened the screen. */
  action: ChecklistActionType | null;
}

export interface IdentityCaptureControls {
  /** The capture button, or null when there is nothing to start. */
  start: 'start' | 'resume' | null;
  /** Producer only: "Upload your ID instead", in place of the capture button. */
  offerUpload: boolean;
}

const DIDIT_PROVIDER = 'DIDIT';
const PROVIDER_IN_REVIEW = 'In Review';

export function identityCaptureControls(input: IdentityCaptureInput): IdentityCaptureControls {
  const { audience, latest, action } = input;
  const approved = latest?.status === 'APPROVED';
  const pending = latest?.status === 'PENDING' && latest.provider === DIDIT_PROVIDER;
  const reviewing = pending && latest?.providerStatus === PROVIDER_IN_REVIEW;
  // An approved identity stands, unless the producer's checklist asked for it again.
  const settled = approved && !(audience === 'producer' && action !== null);
  if (settled || reviewing) return { start: null, offerUpload: false };
  if (audience === 'producer' && (input.refused || input.unavailable)) {
    return { start: null, offerUpload: true };
  }
  return { start: pending ? 'resume' : 'start', offerUpload: false };
}

/** The server's refusal of a Didit session for a producer (sandbox). */
const SESSION_REFUSED_STATUS = 409;

/** A failed session start the screen shows in place, not as a toast. */
export type IdentitySessionFailure =
  /** This flow can't run for the account: offer the upload form. */
  | { type: 'refused' }
  /** The request itself stands in the way: say what, as a line of text. */
  | { type: 'message'; key: string; date?: string };

/**
 * A failed POST /verifications/identity/session, for a producer. A 409 is
 * the refusal ("not available, upload instead") unless its code says the
 * identity is already approved or already in review: those are told as what
 * they are. Null = not one of these: the caller reports it as before.
 */
export function identitySessionFailure(
  audience: VerificationAudience,
  err: { status?: number; code?: string; params?: Record<string, unknown> } | null | undefined,
): IdentitySessionFailure | null {
  if (audience !== 'producer' || !err) return null;
  if (
    err.code === VERIFICATION_ERROR_CODES.AlreadyApproved ||
    err.code === VERIFICATION_ERROR_CODES.PendingExists
  ) {
    const failure = producerSubmitFailure(err);
    if ('key' in failure) {
      return { type: 'message', key: failure.key, ...(failure.date ? { date: failure.date } : {}) };
    }
  }
  return err.status === SESSION_REFUSED_STATUS ? { type: 'refused' } : null;
}

/**
 * Where /verify-producer/identity leads. Only an individual has a personal
 * ID to capture: a company account goes to the status page. A profile that
 * could not be read (null) does not lock the screen.
 */
export function producerIdentityRoute(
  profile: { companyType: string; entityType?: string | null } | null,
): 'capture' | 'status' {
  if (!profile) return 'capture';
  return producerEntityType(profile) === ProducerEntityTypes.COMPANY ? 'status' : 'capture';
}
