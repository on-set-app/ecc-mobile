import { PRODUCER_VERIFICATION_RENEWAL_DAYS } from '../shared/constants/trust';
import {
  ProducerCompanyTypes,
  ProducerEntityTypes,
  ProducerEntityTypeValues,
  ProducerIdMethods,
  VERIFICATION_PRODUCER_LEGACY_KINDS,
  VerificationKindValues,
  type ProducerEntityType,
  type ProducerIdMethod,
  type VerificationKind,
} from '../shared/enums';
import {
  IDENTITY_REQUIREMENT_ID,
  effectiveProducerRequirements,
  producerRequirements,
  unfileableMissingKinds,
  type ProducerRequirement,
} from './producer-requirements';
import type {
  VerificationCheckRow,
  VerificationSummary,
  VerificationSummaryState,
} from './verification-checks';

// =============================================================================
// Producer verification (round 4 set 2) — the model behind the checklist on
// /verify-producer, the producer "Verification" row and the "goes live after
// verification" note. Pure: no api.ts, so every rule here is tested.
// -----------------------------------------------------------------------------
// Two reads feed it:
//   GET /v1/verifications/me/summary → the account's state, its expiry and
//     `missingKinds` (every kind that would meet a need still unmet);
//   GET /v1/verifications/me        → the rows, one per document filed.
//
// What each entity type needs is src/lib/producer-requirements: only the
// national ID is required (the representative's for a company, the
// producer's own for an individual), so the checklist can name a document
// before anything is filed. The server stays the judge:
//   - every kind `missingKinds` names that this account can file is shown as
//     Required: a listed document is promoted, an unlisted one (a retired
//     kind) gets a Required row of its own;
//   - a kind it names that this account can't file (an individual's
//     passport, which no longer counts) is not offered;
//   - it decides what can be renewed, and a refusal at submit is shown as it
//     comes.
// Rows of kinds that are not on the list (an earlier passport) are kept as
// history under "Earlier checks" and never meet a need.
//
// The reader is loose on purpose. A state or a kind this build does not know
// must not crash the page or invent an action: an unknown state reads as
// `unknown`, an unknown kind is dropped and flagged.
// =============================================================================

const DAY_MS = 24 * 60 * 60 * 1000;

/** The summary as the app reads it. `unknown` = a state this build can't read. */
export interface ProducerVerificationSummary {
  state: VerificationSummaryState;
  approvedAt: string | null;
  expiresAt: string | null;
  /** Only the kinds this build knows. */
  missingKinds: VerificationKind[];
  /** The server named a kind this build does not know: the app is out of date. */
  unknownMissing: boolean;
}

const SUMMARY_STATE: Record<string, VerificationSummaryState> = {
  NOT_SUBMITTED: 'notSubmitted',
  PENDING: 'inReview',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  EXPIRED: 'expired',
};

function isoOrNull(value: unknown): string | null {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : null;
}

function isKnownKind(value: unknown): value is VerificationKind {
  return (VerificationKindValues as readonly unknown[]).includes(value);
}

/** Read the summary response. Null only when it is not an object at all. */
export function parseVerificationSummary(payload: unknown): ProducerVerificationSummary | null {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) return null;
  const wire = payload as Record<string, unknown>;
  const listed = Array.isArray(wire.missingKinds) ? wire.missingKinds : [];
  const missingKinds = [...new Set(listed.filter(isKnownKind))];
  return {
    state: (typeof wire.state === 'string' ? SUMMARY_STATE[wire.state] : undefined) ?? 'unknown',
    approvedAt: isoOrNull(wire.approvedAt),
    expiresAt: isoOrNull(wire.expiresAt),
    missingKinds,
    unknownMissing: listed.some((kind) => !isKnownKind(kind)),
  };
}

/** A server from before the summary route answers 404: use the set-1 page. */
export function isSummaryRouteMissing(status: number): boolean {
  return status === 404;
}

/**
 * The producer's entity type: the server's field when it is one this build
 * knows, otherwise derived from the group the way the server derives it.
 */
export function producerEntityType(profile: {
  companyType: string;
  entityType?: string | null;
}): ProducerEntityType {
  const sent = sentProducerEntityType(profile);
  if (sent) return sent;
  return profile.companyType === ProducerCompanyTypes.FREELANCE
    ? ProducerEntityTypes.INDIVIDUAL
    : ProducerEntityTypes.COMPANY;
}

/**
 * The entity type as the server sent it. Null on a server from before the
 * field (or for a value this build does not know): nothing may be restricted
 * by entity type there.
 */
export function sentProducerEntityType(profile: { entityType?: string | null }): ProducerEntityType | null {
  return ProducerEntityTypeValues.find((value) => value === profile.entityType) ?? null;
}

export {
  IDENTITY_REQUIREMENT_ID,
  producerRequirements,
  type ProducerRequirement,
} from './producer-requirements';

function requirementKinds(entityType: ProducerEntityType): VerificationKind[] {
  return producerRequirements(entityType).flatMap((requirement) => [...requirement.kinds]);
}

/**
 * Every kind an account of this entity type may file: its own documents, and
 * the retired kinds the summary may still name. Never a document that belongs
 * to the other entity type (a company's tax ID on an individual's account).
 */
export function producerKindsFor(entityType: ProducerEntityType): VerificationKind[] {
  const own = requirementKinds(entityType);
  const others = ProducerEntityTypeValues.filter((value) => value !== entityType).flatMap(requirementKinds);
  const retired = VERIFICATION_PRODUCER_LEGACY_KINDS.filter(
    (kind) => !own.includes(kind) && !others.includes(kind),
  );
  return [...own, ...retired];
}

/** Every kind some producer account may file: what a summary not read against an entity type keeps. */
function anyProducerKinds(): VerificationKind[] {
  return [...new Set(ProducerEntityTypeValues.flatMap(producerKindsFor))];
}

/** The summary with only the named kinds this account can file: the ones anything here acts on. */
function keptSummary<T extends Pick<ProducerVerificationSummary, 'missingKinds'>>(
  summary: T,
  fileable: readonly VerificationKind[],
): T {
  return { ...summary, missingKinds: summary.missingKinds.filter((kind) => fileable.includes(kind)) };
}

/** Approved, and inside the last 30 days before the approval expires. */
export function inRenewalWindow(
  summary: Pick<ProducerVerificationSummary, 'state' | 'expiresAt'> | null,
  now: Date,
): boolean {
  if (!summary || summary.state !== 'approved' || !summary.expiresAt) return false;
  const left = Date.parse(summary.expiresAt) - now.getTime();
  return left >= 0 && left <= PRODUCER_VERIFICATION_RENEWAL_DAYS * DAY_MS;
}

/**
 * What the renewal window asks of the producer:
 *  - `due`       the server still names a document to renew that the account
 *                can file (`fileable`; by default any producer's kinds, so a
 *                passport never counts): prompt for it;
 *  - `inReview`  nothing left to send and a renewal is waiting: say so, calmly;
 *  - `none`      outside the window, or nothing to say.
 */
export type RenewalState = 'none' | 'due' | 'inReview';

export function renewalState(
  summary: Pick<ProducerVerificationSummary, 'state' | 'expiresAt' | 'missingKinds'> | null,
  rows: readonly VerificationCheckRow[],
  now: Date,
  fileable: readonly VerificationKind[] = anyProducerKinds(),
): RenewalState {
  if (!summary || !inRenewalWindow(summary, now)) return 'none';
  if (keptSummary(summary, fileable).missingKinds.length > 0) return 'due';
  return rows.some((row) => row.state === 'inReview') ? 'inReview' : 'none';
}

export type ChecklistActionType = 'add' | 'resubmit' | 'renew';

export interface ChecklistAction {
  type: ChecklistActionType;
  /** The kinds the form may file for this need; the first is preselected. */
  kinds: VerificationKind[];
}

export interface ChecklistItem {
  id: string;
  kinds: readonly VerificationKind[];
  required: boolean;
  /** The newest row filed for this need, if any. */
  row: VerificationCheckRow | null;
  state: VerificationSummaryState;
  action: ChecklistAction | null;
  /**
   * `nationalIdOnRenewal`: an individual approved on a passport, which no
   * longer counts. The status stays the server's; the row says the national
   * ID will be needed when the approval renews.
   */
  hint: 'nationalIdOnRenewal' | null;
}

export interface ProducerChecklist {
  state: VerificationSummaryState;
  approvedAt: string | null;
  expiresAt: string | null;
  renewal: RenewalState;
  required: ChecklistItem[];
  optional: ChecklistItem[];
  /** Rows of kinds that are no longer asked for (or not readable): history. */
  earlier: VerificationCheckRow[];
  /** The server asked for a kind this build does not know. */
  updateNeeded: boolean;
  /** The server named a kind this account can't file (a producer's passport): not offered. */
  unfileableMissing: boolean;
  /**
   * Nothing on the page can move the account on: the server still names
   * something the account can't file, no item has an action, and the account
   * is neither approved nor in review. The page says to contact support.
   */
  contactSupport: boolean;
}

function actionKinds(item: ProducerRequirement, row: VerificationCheckRow | null): VerificationKind[] {
  if (!row?.kind) return [...item.kinds];
  return [row.kind, ...item.kinds.filter((kind) => kind !== row.kind)];
}

/** The row that speaks for a need: `rows` is newest first, so the latest attempt decides. */
function requirementRow(
  requirement: ProducerRequirement,
  rows: readonly VerificationCheckRow[],
): VerificationCheckRow | null {
  return rows.find((r) => r.kind !== null && requirement.kinds.includes(r.kind)) ?? null;
}

function checklistItem(
  requirement: ProducerRequirement,
  rows: readonly VerificationCheckRow[],
  summary: ProducerVerificationSummary,
  renewing: boolean,
): ChecklistItem {
  const named = requirement.kinds.some((kind) => summary.missingKinds.includes(kind));
  const row = requirementRow(requirement, rows);
  // The account's approval ran out: every approved document is renewed,
  // optional ones included, so a renewal an older server still needs (a
  // registry, a tax card) is never hidden behind "Approved".
  const lapsed = summary.state === 'expired';
  const kinds = actionKinds(requirement, row);
  const base = { id: requirement.id, kinds: requirement.kinds, required: requirement.required, row, hint: null };

  if (!row) {
    if (requirement.required && summary.state === 'approved') {
      // Approved with nothing on record (approved by an admin, or before rows
      // were kept): the requirement is met, there is nothing to add.
      if (!named) return { ...base, state: 'approved', action: null };
      // Named in the renewal window: what the approval rests on is renewed.
      if (renewing) return { ...base, state: 'approved', action: { type: 'renew', kinds } };
    }
    return { ...base, state: 'notSubmitted', action: { type: 'add', kinds } };
  }
  switch (row.state) {
    case 'rejected':
      return { ...base, state: 'rejected', action: { type: 'resubmit', kinds } };
    case 'expired':
      return { ...base, state: 'expired', action: { type: 'renew', kinds } };
    case 'approved':
      if (lapsed) return { ...base, state: 'expired', action: { type: 'renew', kinds } };
      return { ...base, state: 'approved', action: named ? { type: 'renew', kinds } : null };
    case 'unknown':
      // A status this build can't read. If the server still asks for the
      // document it can be sent; otherwise wait.
      return { ...base, state: 'unknown', action: named ? { type: 'add', kinds } : null };
    default:
      // In review: wait.
      return { ...base, state: row.state, action: null };
  }
}

/**
 * An individual approved on a passport: no national ID approved, a passport
 * approved. The server's status stands; the IDENTITY row adds that the
 * national ID will be needed at renewal.
 */
function withHint(
  item: ChecklistItem,
  rows: readonly VerificationCheckRow[],
  summary: Pick<ProducerVerificationSummary, 'state'>,
): ChecklistItem {
  if (item.id !== IDENTITY_REQUIREMENT_ID || summary.state !== 'approved') return item;
  const approved = rows.filter((row) => row.state === 'approved');
  const onPassportOnly =
    approved.some((row) => row.kind === 'PASSPORT') && !approved.some((row) => row.kind === 'NATIONAL_ID');
  return onPassportOnly ? { ...item, hint: 'nationalIdOnRenewal' } : item;
}

/**
 * The status page for a producer on a server with the summary. `rows` must
 * come from parseVerificationChecks (newest first).
 */
export function producerChecklist(input: {
  entityType: ProducerEntityType;
  summary: ProducerVerificationSummary;
  rows: readonly VerificationCheckRow[];
  now: Date;
}): ProducerChecklist {
  const { entityType, summary, rows, now } = input;
  const fileable = producerKindsFor(entityType);
  // Only the named kinds this account can file act on anything here (an
  // older server's "national ID or passport" keeps the national ID).
  const kept = keptSummary(summary, fileable);
  const unfileable = unfileableMissingKinds(summary.missingKinds, fileable);
  // The app's rule, with every kind the server names (and this account can
  // file) required. A retired kind is offered only when the summary names it.
  const requirements = effectiveProducerRequirements(entityType, kept.missingKinds, fileable);
  const renewing = inRenewalWindow(kept, now);
  const items = requirements.map((r) => withHint(checklistItem(r, rows, kept, renewing), rows, kept));
  const shown = new Set(items.flatMap((item) => item.kinds));
  const stuck =
    unfileable.length > 0 &&
    items.every((item) => item.action === null) &&
    summary.state !== 'approved' &&
    summary.state !== 'inReview';
  return {
    state: summary.state,
    approvedAt: summary.approvedAt,
    expiresAt: summary.expiresAt,
    renewal: renewalState(kept, rows, now, fileable),
    required: items.filter((item) => item.required),
    optional: items.filter((item) => !item.required),
    earlier: rows.filter((row) => row.kind === null || !shown.has(row.kind)),
    updateNeeded: summary.unknownMissing,
    unfileableMissing: unfileable.length > 0,
    contactSupport: stuck,
  };
}

/** A line under the Me row: a translation key (with a date), or the reviewer's own words. */
export type VerificationRowHint = { key: string; date?: string } | { text: string };

export interface ProducerVerificationRow {
  state: VerificationSummaryState;
  /** The trailing value, in words. */
  valueKey: string;
  hint: VerificationRowHint | null;
  tone: 'primary' | 'accent' | 'danger';
}

const STATE_LABEL_PREFIX = 'verification.status.states.';

/** Set 1's row, for a server without the summary. */
function legacyRow(fallback: VerificationSummary): ProducerVerificationRow {
  const hintKey: Partial<Record<VerificationSummaryState, string>> = {
    notSubmitted: 'verification.verifyHint',
    inReview: 'verification.pending',
    rejected: 'verification.tryAgain',
  };
  const key = hintKey[fallback.state];
  return {
    state: fallback.state,
    valueKey: `${STATE_LABEL_PREFIX}${fallback.state}`,
    hint: fallback.rejectionReason ? { text: fallback.rejectionReason } : key ? { key } : null,
    tone: fallback.state === 'rejected' ? 'danger' : fallback.state === 'notSubmitted' ? 'accent' : 'primary',
  };
}

/**
 * The reviewer's words for a REJECTED account: those on the newest rejected
 * row of a kind the server still names. A rejected optional document (or an
 * earlier passport) never makes the account REJECTED, so its reason is not
 * the account's: with no such row the row says it generically.
 */
function requiredRejectionReason(
  summary: Pick<ProducerVerificationSummary, 'missingKinds'>,
  rows: readonly VerificationCheckRow[],
): string | null {
  const row = rows.find(
    (r) => r.state === 'rejected' && r.kind !== null && summary.missingKinds.includes(r.kind),
  );
  return row?.rejectionReason || null;
}

/**
 * The producer "Verification" row on Me. `summary` is null on a server
 * without the route; `fallback` is verificationSummary() of the check rows,
 * which also carries the reviewer's reason for a rejection; `rows` are the
 * check rows themselves, which say whether a renewal is waiting.
 */
export function producerVerificationRow(
  summary: ProducerVerificationSummary | null,
  fallback: VerificationSummary,
  now: Date,
  rows: readonly VerificationCheckRow[] = [],
): ProducerVerificationRow {
  if (!summary) return legacyRow(fallback);
  const { state } = summary;
  const valueKey = `${STATE_LABEL_PREFIX}${state}`;
  switch (state) {
    case 'notSubmitted':
      return { state, valueKey, hint: { key: 'verification.row.notSubmitted' }, tone: 'accent' };
    case 'inReview':
      return { state, valueKey, hint: { key: 'verification.pending' }, tone: 'primary' };
    case 'approved': {
      const renewal = renewalState(summary, rows, now);
      // Renewals filed and waiting: nothing to prompt for.
      if (renewal === 'inReview') {
        return { state, valueKey, hint: { key: 'verification.pending' }, tone: 'primary' };
      }
      if (renewal === 'due' && summary.expiresAt) {
        return {
          state,
          valueKey: 'verification.row.expiresSoonValue',
          hint: { key: 'verification.row.expiresSoon', date: summary.expiresAt },
          tone: 'accent',
        };
      }
      const hint = summary.expiresAt
        ? { key: 'verification.row.approvedUntil', date: summary.expiresAt }
        : null;
      return { state, valueKey, hint, tone: 'primary' };
    }
    case 'rejected': {
      const reason = requiredRejectionReason(summary, rows);
      return {
        state,
        valueKey,
        hint: reason ? { text: reason } : { key: 'verification.row.rejected' },
        tone: 'danger',
      };
    }
    case 'expired':
      return { state, valueKey, hint: { key: 'verification.row.expired' }, tone: 'accent' };
    default:
      return { state, valueKey, hint: null, tone: 'primary' };
  }
}

/** Which "goes live after verification" note a project screen shows, if any. */
export type ProjectGoLiveNote = 'verify' | 'inReview' | 'rejected' | 'expired';

/**
 * Submitting a project needs no verification, but it does not go live until
 * the producer's verification is approved: say so, calmly, whenever the
 * summary is anything but APPROVED. Null on a server without the summary
 * (set 1's banner covers that server, which refuses the submit) and for a
 * state this build can't read.
 */
export function projectGoLiveNote(summary: ProducerVerificationSummary | null): ProjectGoLiveNote | null {
  switch (summary?.state) {
    case 'notSubmitted':
      return 'verify';
    case 'inReview':
      return 'inReview';
    case 'rejected':
      return 'rejected';
    case 'expired':
      return 'expired';
    default:
      return null;
  }
}

/**
 * How an INDIVIDUAL producer proves their identity. `producerIdMethod` is on
 * the identity config response; DIDIT is honoured only when the provider is
 * enabled and this build has the native module. Anything else is UPLOAD.
 */
export function producerIdMethodOf(config: unknown, options: { nativeAvailable: boolean }): ProducerIdMethod {
  if (typeof config !== 'object' || config === null) return ProducerIdMethods.UPLOAD;
  const wire = config as { enabled?: unknown; producerIdMethod?: unknown };
  return wire.producerIdMethod === ProducerIdMethods.DIDIT && wire.enabled === true && options.nativeAvailable
    ? ProducerIdMethods.DIDIT
    : ProducerIdMethods.UPLOAD;
}
