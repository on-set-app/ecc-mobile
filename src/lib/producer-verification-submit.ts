import { isTaxIdNumber } from '../shared/dto/verification';
import {
  VERIFICATION_PRODUCER_KINDS,
  VERIFICATION_TALENT_KINDS,
  isVerificationLinkKind,
  isVerificationTwoSidedKind,
  type VerificationKind,
} from '../shared/enums';
import type { VerificationCheckRow } from './verification-checks';
import {
  VERIFICATION_ERROR_CODES,
  VERIFICATION_RENEWABLE_FROM_PARAM,
} from './verification-error-codes';

// =============================================================================
// Producer verification submit form — its rules, free of React and api.ts.
// -----------------------------------------------------------------------------
// Round 4 set 2: one document per request. The status page opens the form on
// the need the producer picked (`?kind=`); the form then shows only what that
// kind takes:
//   TAX_ID                         the nine-digit number + one document
//   REPRESENTATIVE_ID, NATIONAL_ID front and back, two different uploads
//   PASSPORT, COMMERCIAL_REGISTRY,
//   BUSINESS_LICENSE, AGENCY_CREDENTIALS, FILM_SYNDICATE   one document
//   PORTFOLIO_URL, REFERENCE       a web link (rows from before set 2)
//
// Every problem is returned as a translation key for the field it belongs
// to: the form shows it under that field, never in a toast.
// =============================================================================

/** Everything a producer account may file: its own kinds, plus an individual's ID. */
export const PRODUCER_FILEABLE_KINDS: readonly VerificationKind[] = [
  ...VERIFICATION_PRODUCER_KINDS,
  ...VERIFICATION_TALENT_KINDS,
];

/** Separates the kinds in `?kind=` when the producer chooses between several. */
export const SUBMIT_KINDS_SEPARATOR = ',';

/** The `?kind=` param as the kinds the form may file, in order. */
export function producerSubmitKinds(value: string | string[] | undefined): VerificationKind[] {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return [];
  const kinds = raw
    .split(SUBMIT_KINDS_SEPARATOR)
    .map((part) => PRODUCER_FILEABLE_KINDS.find((kind) => kind === part.trim()))
    .filter((kind): kind is VerificationKind => kind !== undefined);
  return [...new Set(kinds)];
}

/** The `?kind=` value for a set of kinds. */
export function submitKindsParam(kinds: readonly VerificationKind[]): string {
  return kinds.join(SUBMIT_KINDS_SEPARATOR);
}

export interface ProducerSubmitFields {
  /** A public web link instead of an upload. */
  link: boolean;
  /** The tax registration number, typed. */
  taxId: boolean;
  /** Front and back, both required. */
  twoSided: boolean;
}

export function producerSubmitFields(kind: VerificationKind): ProducerSubmitFields {
  return {
    link: isVerificationLinkKind(kind),
    taxId: kind === 'TAX_ID',
    // A producer's own national ID needs both sides, like the representative's.
    twoSided: isVerificationTwoSidedKind(kind),
  };
}

export interface ProducerSubmitDraft {
  kind: VerificationKind | null;
  documentUrl: string;
  /** Local URIs of the captured sides; `backUri` only for two-sided kinds. */
  frontUri: string | null;
  backUri: string | null;
  taxIdNumber: string;
}

export type ProducerSubmitField = 'kind' | 'url' | 'taxId' | 'front' | 'back';

/** Translation key per field with a problem. Empty = good to send. */
export type ProducerSubmitErrors = Partial<Record<ProducerSubmitField, string>>;

function isWebLink(value: string): boolean {
  try {
    return /^https?:$/i.test(new URL(value.trim()).protocol);
  } catch {
    return false;
  }
}

export function validateProducerSubmission(draft: ProducerSubmitDraft): ProducerSubmitErrors {
  if (!draft.kind) return { kind: 'verifyProducer.errors.kind' };
  const fields = producerSubmitFields(draft.kind);
  const errors: ProducerSubmitErrors = {};
  if (fields.link) {
    if (!isWebLink(draft.documentUrl)) errors.url = 'verifyProducer.errors.url';
    return errors;
  }
  if (fields.taxId && !isTaxIdNumber(draft.taxIdNumber)) errors.taxId = 'verifyProducer.errors.taxId';
  if (!draft.frontUri) {
    errors.front = fields.twoSided ? 'verifyProducer.errors.front' : 'verifyProducer.errors.document';
  }
  if (fields.twoSided) {
    if (!draft.backUri) errors.back = 'verifyProducer.errors.back';
    else if (draft.backUri === draft.frontUri) errors.back = 'verifyProducer.errors.sameSides';
  }
  return errors;
}

/** Where a failed submit is shown: under a field, or above the Submit button. */
export type ProducerSubmitFailure =
  | { field: ProducerSubmitField | 'form'; key: string; date?: string }
  | { field: 'form'; text: string };

interface ServerErrorLike {
  readonly code?: string;
  readonly message?: string;
  readonly params?: Record<string, unknown>;
}

const VALIDATION_FAILED_CODE = 'VALIDATION_FAILED';

/** The form field a server-side validation issue belongs to. */
const FIELD_BY_ISSUE_PATH: Record<string, { field: ProducerSubmitField; key: string }> = {
  taxIdNumber: { field: 'taxId', key: 'verifyProducer.errors.taxId' },
  backKey: { field: 'back', key: 'verifyProducer.errors.back' },
  documentKey: { field: 'front', key: 'verifyProducer.errors.document' },
  documentUrl: { field: 'url', key: 'verifyProducer.errors.url' },
};

function validationTarget(params: Record<string, unknown> | undefined) {
  const issues = Array.isArray(params?.issues) ? params.issues : [];
  for (const issue of issues) {
    const path = (issue as { path?: unknown } | null)?.path;
    const head = Array.isArray(path) ? path[0] : null;
    const target = typeof head === 'string' ? FIELD_BY_ISSUE_PATH[head] : undefined;
    if (target) return target;
  }
  return null;
}

/**
 * A refused submit, as the line the form shows and where.
 *  - VERIFICATION_ALREADY_APPROVED: approved, with the day it can be renewed.
 *  - VALIDATION_FAILED: under the field the server names; with none of this
 *    form's fields named it is the entity-type mismatch (a company document
 *    on an individual account, or the reverse).
 */
export function producerSubmitFailure(err: ServerErrorLike | null | undefined): ProducerSubmitFailure {
  switch (err?.code) {
    case VERIFICATION_ERROR_CODES.AlreadyApproved: {
      const from = err.params?.[VERIFICATION_RENEWABLE_FROM_PARAM];
      return typeof from === 'string' && Number.isFinite(Date.parse(from))
        ? { field: 'form', key: 'verifyProducer.errors.alreadyApprovedFrom', date: from }
        : { field: 'form', key: 'verifyProducer.errors.alreadyApproved' };
    }
    case VALIDATION_FAILED_CODE:
      return validationTarget(err.params) ?? { field: 'form', key: 'verifyProducer.errors.notForAccount' };
    case VERIFICATION_ERROR_CODES.KindNotAllowed:
      return { field: 'form', key: 'verifyProducer.errors.notForAccount' };
    case VERIFICATION_ERROR_CODES.PendingExists:
      return { field: 'form', key: 'verifyProducer.errors.pending' };
    case VERIFICATION_ERROR_CODES.DocumentMismatch:
      return { field: 'front', key: 'verifyIdentity.errors.upload' };
    default:
      return err?.message
        ? { field: 'form', text: err.message }
        : { field: 'form', key: 'verifyProducer.errors.generic' };
  }
}

/**
 * The request failed the shared schema on this device, after the form's own
 * checks passed: under the field the issue names, else the generic line.
 */
export function producerSubmitSchemaFailure(issues: readonly unknown[]): ProducerSubmitFailure {
  return validationTarget({ issues }) ?? { field: 'form', key: 'verifyProducer.errors.generic' };
}

/**
 * Whether a request already in review stands in the way. With kinds (the
 * checklist flow) only a request of one of those kinds does; with none (the
 * set-1 form, on a server without the summary) any request in review does,
 * as that server allows one at a time.
 */
export function hasPendingFor(
  rows: readonly VerificationCheckRow[],
  kinds: readonly VerificationKind[],
): boolean {
  return rows.some(
    (row) =>
      row.state === 'inReview' &&
      (kinds.length === 0 || (row.kind !== null && kinds.includes(row.kind))),
  );
}
