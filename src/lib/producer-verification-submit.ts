import { isTaxIdNumber } from '../shared/dto/verification';
import {
  VERIFICATION_PRODUCER_KINDS,
  VERIFICATION_PRODUCER_LEGACY_KINDS,
  isVerificationLinkKind,
  isVerificationTwoSidedKind,
  type ProducerEntityType,
  type VerificationKind,
} from '../shared/enums';
import { producerKindsFor } from './producer-verification';
import type { VerificationCheckRow } from './verification-checks';
import {
  VERIFICATION_ERROR_CODES,
  VERIFICATION_RENEWABLE_FROM_PARAM,
} from './verification-error-codes';
import { VERIFY_SUBMIT_LEGACY_VALUE } from './verification-routes';

// =============================================================================
// Producer verification submit form — its rules, free of React and api.ts.
// -----------------------------------------------------------------------------
// Round 4 set 2: one document per request. The status page opens the form on
// the need the producer picked (`?kind=`); the form then shows only what that
// kind takes:
//   TAX_ID                         the nine-digit number + one document
//   REPRESENTATIVE_ID, NATIONAL_ID front and back, two different uploads
//   COMMERCIAL_REGISTRY,
//   BUSINESS_LICENSE, AGENCY_CREDENTIALS, FILM_SYNDICATE   one document
//   PORTFOLIO_URL, REFERENCE       a web link (rows from before set 2)
//
// Every problem is returned as a translation key for the field it belongs
// to: the form shows it under that field, never in a toast.
// =============================================================================

/**
 * Everything a producer account may file: its own kinds, plus an
 * individual's national ID. Never a passport: it no longer counts for a
 * producer ("national ID only"), so an old `?kind=PASSPORT` link is dropped.
 */
export const PRODUCER_FILEABLE_KINDS: readonly VerificationKind[] = [...VERIFICATION_PRODUCER_KINDS, 'NATIONAL_ID'];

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

/** What the form opens on, or `redirect`: nothing it may file, back to the status page. */
export type ProducerSubmitForm =
  | { mode: 'redirect' }
  | {
      mode: 'form';
      /** The set-1 picker (a server without the verification summary, or an old link). */
      legacy: boolean;
      /** The kinds the checklist asked for; empty on the set-1 picker. */
      asked: VerificationKind[];
      /** The kinds to choose between; one = no picker. */
      offered: readonly VerificationKind[];
      preselected: VerificationKind | null;
    };

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * An individual's old link may still ask for a passport: it opens the
 * national ID form, which is what the account needs now.
 */
function individualKindParam(value: string | string[] | undefined): string | undefined {
  return firstParam(value)
    ?.split(SUBMIT_KINDS_SEPARATOR)
    .map((part) => (part.trim() === 'PASSPORT' ? 'NATIONAL_ID' : part))
    .join(SUBMIT_KINDS_SEPARATOR);
}

/**
 * The route params as the form to show.
 *  - `legacy` set (the set-1 status page), or no `kind` at all: the set-1
 *    picker; a `kind` it holds is preselected, never the only choice.
 *  - `kind` from the checklist: those kinds, less any that an account of this
 *    entity type can't file. With none left, back to the status page.
 * `entityType` is null when the server did not send one: nothing is dropped.
 */
export function producerSubmitForm(
  params: { kind?: string | string[]; legacy?: string | string[] },
  entityType: ProducerEntityType | null,
): ProducerSubmitForm {
  const named = producerSubmitKinds(entityType === 'INDIVIDUAL' ? individualKindParam(params.kind) : params.kind);
  if (firstParam(params.legacy) === VERIFY_SUBMIT_LEGACY_VALUE || !firstParam(params.kind)) {
    const preselected = VERIFICATION_PRODUCER_LEGACY_KINDS.find((kind) => kind === named[0]) ?? null;
    return { mode: 'form', legacy: true, asked: [], offered: VERIFICATION_PRODUCER_LEGACY_KINDS, preselected };
  }
  const allowed = entityType ? producerKindsFor(entityType) : null;
  const asked = allowed ? named.filter((kind) => allowed.includes(kind)) : named;
  if (asked.length === 0) return { mode: 'redirect' };
  return { mode: 'form', legacy: false, asked, offered: asked, preselected: asked[0] };
}

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * A date the server sent, ready to show. A date-only value ("2027-01-05") is
 * a calendar day: read as UTC midnight it shows as the day before west of
 * Greenwich, so it becomes local midnight of that day. A timestamp is kept.
 */
export function calendarDate(value: string): string | Date {
  const match = DATE_ONLY.exec(value);
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : value;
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

function issueHeads(params: Record<string, unknown> | undefined): string[] {
  const issues = Array.isArray(params?.issues) ? params.issues : [];
  return issues
    .map((issue) => {
      const path = (issue as { path?: unknown } | null)?.path;
      return Array.isArray(path) ? path[0] : null;
    })
    .filter((head): head is string => typeof head === 'string');
}

function validationTarget(params: Record<string, unknown> | undefined) {
  for (const head of issueHeads(params)) {
    const target = FIELD_BY_ISSUE_PATH[head];
    if (target) return target;
  }
  return null;
}

/** Issue paths that mean "this document is not for this kind of account". */
const ACCOUNT_MISMATCH_PATHS: readonly string[] = ['kind', 'entityType'];

/**
 * A refused submit, as the line the form shows and where.
 *  - VERIFICATION_ALREADY_APPROVED: approved, with the day it can be renewed.
 *  - VALIDATION_FAILED: under the field the server names; on `kind` or
 *    `entityType` it is the entity-type mismatch (a company document on an
 *    individual account, or the reverse); anything else is the generic line.
 *  - VERIFICATION_PENDING_EXISTS: the submit form shows its own pending
 *    state instead; this line is for the Didit session start.
 */
export function producerSubmitFailure(err: ServerErrorLike | null | undefined): ProducerSubmitFailure {
  switch (err?.code) {
    case VERIFICATION_ERROR_CODES.AlreadyApproved: {
      const from = err.params?.[VERIFICATION_RENEWABLE_FROM_PARAM];
      return typeof from === 'string' && Number.isFinite(Date.parse(from))
        ? { field: 'form', key: 'verifyProducer.errors.alreadyApprovedFrom', date: from }
        : { field: 'form', key: 'verifyProducer.errors.alreadyApproved' };
    }
    case VALIDATION_FAILED_CODE: {
      const target = validationTarget(err.params);
      if (target) return target;
      const mismatch = issueHeads(err.params).some((head) => ACCOUNT_MISMATCH_PATHS.includes(head));
      return { field: 'form', key: mismatch ? 'verifyProducer.errors.notForAccount' : 'verifyProducer.errors.generic' };
    }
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

/**
 * The kinds whose request in review keeps the form closed (hasPendingFor).
 * The server holds one request in review per kind, so a pending document of
 * another kind (a producer's passport, filed before "national ID only") never
 * stands in the way.
 *  - checklist flow: the kinds it asked for;
 *  - set-1 picker: the kinds it offers. On a server without the summary
 *    those are the only kinds a producer has filed, so one in review still
 *    closes it (that server takes one at a time); reached by an old link on
 *    a newer server, a pending national ID or passport does not.
 */
export function submitGateKinds(form: Extract<ProducerSubmitForm, { mode: 'form' }>): readonly VerificationKind[] {
  return form.legacy ? form.offered : form.asked;
}
