import { z } from 'zod';

import { VerificationKindValues, type VerificationKind } from '../shared/enums';

// =============================================================================
// Verification checks — the model behind the status-first verification pages
// (/verify-producer, /verify-identity) and the producer "Verification" row.
// -----------------------------------------------------------------------------
// docs/round-4/SET1-CONTRACT.md §A3: the page reads ONLY id, kind, status, a
// submitted timestamp, a decided timestamp and rejectionReason from
// GET /v1/verifications/me. Everything else on VerificationView is ignored
// here on purpose.
//
// The reader is deliberately loose. The server adds kinds (A2) and may add
// statuses before this build is replaced, and an older server may lack a
// timestamp. None of that may crash the page: an unknown kind or status
// becomes a generic row, a missing date is simply not shown.
// =============================================================================

/** A check's state in the app's words. `unknown` = a status this build can't read. */
export type VerificationCheckState = 'inReview' | 'approved' | 'rejected' | 'expired' | 'unknown';

/** The account-level state: a check state, or nothing filed yet. */
export type VerificationSummaryState = VerificationCheckState | 'notSubmitted';

export type VerificationAudience = 'producer' | 'talent';

export interface VerificationCheckRow {
  id: string;
  /** Null when this build does not know the kind: render the generic label. */
  kind: VerificationKind | null;
  state: VerificationCheckState;
  /** ISO timestamps; null when the server did not send a readable one. */
  submittedAt: string | null;
  decidedAt: string | null;
  /** Only ever set on a rejected check. */
  rejectionReason: string | null;
}

/** The one thing the user can do next from the status page. */
export type VerificationPageAction =
  | { type: 'start' }
  | { type: 'resubmit'; kind: VerificationKind | null }
  /** Talent only: reopen the identity flow, which reconciles a pending session. */
  | { type: 'continue' }
  /** Producer only: file a further check after an approval. */
  | { type: 'another' };

export interface VerificationPage {
  rows: VerificationCheckRow[];
  /** Nothing filed and not verified: the "nothing submitted yet" state. */
  empty: boolean;
  /** The profile is verified but no check row says so: show it as approved. */
  approvedWithoutChecks: boolean;
  action: VerificationPageAction | null;
}

export interface VerificationSummary {
  state: VerificationSummaryState;
  rejectionReason: string | null;
}

const STATE_BY_STATUS: Record<string, VerificationCheckState> = {
  PENDING: 'inReview',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  EXPIRED: 'expired',
};

const text = z.string().nullable().catch(null);

/**
 * The wire fields this page reads. Timestamp names: `createdAt` / `reviewedAt`
 * are what VerificationView carries today; `submittedAt` / `decidedAt` are
 * accepted too, and win when present, in case the backend adds explicit ones.
 */
const WireCheck = z.object({
  id: z.string().min(1),
  kind: text,
  status: text,
  submittedAt: text,
  createdAt: text,
  decidedAt: text,
  reviewedAt: text,
  rejectionReason: text,
});

function knownKind(kind: string | null): VerificationKind | null {
  return (VerificationKindValues as readonly string[]).includes(kind ?? '')
    ? (kind as VerificationKind)
    : null;
}

function timestamp(...candidates: (string | null)[]): string | null {
  for (const value of candidates) {
    if (value && Number.isFinite(Date.parse(value))) return value;
  }
  return null;
}

/** Newest submission first; undated rows keep their server order, after the dated ones. */
function byNewest(a: VerificationCheckRow, b: VerificationCheckRow): number {
  if (a.submittedAt && b.submittedAt) return Date.parse(b.submittedAt) - Date.parse(a.submittedAt);
  if (a.submittedAt) return -1;
  return b.submittedAt ? 1 : 0;
}

/** Read the `/verifications/me` payload. Never throws; unreadable entries are dropped. */
export function parseVerificationChecks(payload: unknown): VerificationCheckRow[] {
  if (!Array.isArray(payload)) return [];
  const rows: VerificationCheckRow[] = [];
  for (const item of payload) {
    const parsed = WireCheck.safeParse(item);
    if (!parsed.success) continue;
    const wire = parsed.data;
    const state = STATE_BY_STATUS[wire.status ?? ''] ?? 'unknown';
    const reason = state === 'rejected' ? (wire.rejectionReason?.trim() ?? '') : '';
    rows.push({
      id: wire.id,
      kind: knownKind(wire.kind),
      state,
      submittedAt: timestamp(wire.submittedAt, wire.createdAt),
      decidedAt: timestamp(wire.decidedAt, wire.reviewedAt),
      rejectionReason: reason.length > 0 ? reason : null,
    });
  }
  // Array.prototype.sort is stable, so equal rows keep the server's order.
  return rows.sort(byNewest);
}

function nextAction(
  rows: readonly VerificationCheckRow[],
  audience: VerificationAudience,
  verified: boolean,
): VerificationPageAction | null {
  const latest = rows[0];
  // Verified with no rows reads as an approval: never "Start".
  if (!latest && verified) return audience === 'producer' ? { type: 'another' } : null;
  if (!latest) return { type: 'start' };
  // One request in review blocks a second (VERIFICATION_PENDING_EXISTS). A
  // talent can still reopen the identity flow: that screen asks the provider
  // for the verdict and resumes a capture that was never finished.
  if (rows.some((row) => row.state === 'inReview')) {
    return audience === 'talent' ? { type: 'continue' } : null;
  }
  if (latest.state === 'rejected' || latest.state === 'expired') {
    return { type: 'resubmit', kind: latest.kind };
  }
  if (latest.state === 'approved' && audience === 'producer') return { type: 'another' };
  return null;
}

/**
 * `rows` must come from parseVerificationChecks (newest first). `verified` is
 * the profile's own flag, the same one verificationSummary takes: an account
 * verified with no check on record (before checks were kept, or by an admin)
 * is shown as approved rather than as "nothing submitted yet".
 */
export function verificationPage(
  rows: readonly VerificationCheckRow[],
  audience: VerificationAudience,
  options: { verified?: boolean } = {},
): VerificationPage {
  const noRows = rows.length === 0;
  const verified = options.verified === true;
  return {
    rows: [...rows],
    empty: noRows && !verified,
    approvedWithoutChecks: noRows && verified,
    action: nextAction(rows, audience, verified),
  };
}

/**
 * The account's state in one word, for the producer "Verification" row.
 * The newest readable check decides — a later rejection must not inherit an
 * older approval — except that the profile's own `verified` flag is final.
 */
export function verificationSummary(
  rows: readonly VerificationCheckRow[],
  options: { verified?: boolean } = {},
): VerificationSummary {
  if (options.verified) return { state: 'approved', rejectionReason: null };
  if (rows.length === 0) return { state: 'notSubmitted', rejectionReason: null };
  const latest = rows.find((row) => row.state !== 'unknown');
  if (!latest) return { state: 'unknown', rejectionReason: null };
  return { state: latest.state, rejectionReason: latest.rejectionReason };
}
