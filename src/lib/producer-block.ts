import {
  BLOCK_NOTE_MAX,
  BlockProducerResult,
  BlockReasons,
  type BlockProducerInput,
  type BlockReason,
} from '../shared/dto/block';
import type { CreateReportInput, ReportReason } from '../shared/dto/report';

// =============================================================================
// Blocking a producer with a reason — the pure half of the block sheet
// (docs/round-4/SET3-CONTRACT.md Part 4).
// -----------------------------------------------------------------------------
//   - the sheet's draft and what is wrong with it (a note is required for
//     "Something else", and never longer than the server keeps);
//   - the request body;
//   - reading the answer: a set-3 server sends the cascade counts, an older
//     one sends no body. On an older server the app files the report itself
//     (§4.5, with the §4.3 reason mapping) and claims no counts;
//   - the one result toast: "Blocked." plus each non-zero count, pluralised.
// =============================================================================

export { BLOCK_NOTE_MAX };

/** What the talent filled in on the block sheet. */
export interface BlockDraft {
  /** Optional: blocking is never held up by the reason list. */
  readonly reason: BlockReason | null;
  readonly note: string;
  readonly alsoReport: boolean;
}

export const EMPTY_BLOCK_DRAFT: BlockDraft = { reason: null, note: '', alsoReport: false };

/** The sheet's fields, in screen order. */
export const BLOCK_FIELDS = ['reason', 'note'] as const;
export type BlockField = (typeof BLOCK_FIELDS)[number];

export const BlockNoteProblems = {
  Required: 'required',
  TooLong: 'tooLong',
} as const;
export type BlockNoteProblem = (typeof BlockNoteProblems)[keyof typeof BlockNoteProblems];

/** "Something else" needs a few words. */
export function blockNoteRequired(reason: BlockReason | null): boolean {
  return reason === BlockReasons.Other;
}

/** What is wrong with the note, or null when it can be sent. */
export function blockNoteProblem(draft: BlockDraft): BlockNoteProblem | null {
  const note = draft.note.trim();
  if (note.length > BLOCK_NOTE_MAX) return BlockNoteProblems.TooLong;
  if (blockNoteRequired(draft.reason) && note.length === 0) return BlockNoteProblems.Required;
  return null;
}

/** POST /v1/talents/me/block. An empty note is left out; the reason only when one was picked. */
export function buildBlockRequest(producerId: string, draft: BlockDraft): BlockProducerInput {
  const note = draft.note.trim();
  return {
    producerId,
    ...(draft.reason ? { reason: draft.reason } : {}),
    ...(note.length > 0 ? { note } : {}),
    alsoReport: draft.alsoReport,
  };
}

// ---------------------------------------------------------------------------
// The answer
// ---------------------------------------------------------------------------

export interface BlockCounts {
  readonly withdrawnApplications: number;
  readonly declinedBookings: number;
  readonly declinedInvitations: number;
  readonly closedThreads: number;
  /** Accepted bookings the block cancelled; 0 when the server does not say. */
  readonly cancelledBookings: number;
}

/** The server sends a count or the list of cancelled bookings; either way, how many. */
function cancelledCount(value: BlockProducerResult['cancelledBookings']): number {
  if (value === undefined) return 0;
  return typeof value === 'number' ? value : value.length;
}

export const BlockServers = { Current: 'current', Legacy: 'legacy' } as const;

export type BlockResponse =
  | { readonly server: typeof BlockServers.Current; readonly counts: BlockCounts; readonly reportId: string | null }
  | { readonly server: typeof BlockServers.Legacy };

const NO_COUNTS: BlockCounts = {
  withdrawnApplications: 0,
  declinedBookings: 0,
  declinedInvitations: 0,
  closedThreads: 0,
  cancelledBookings: 0,
};

/** The no-body shapes apiRequest returns (204 → undefined, empty 200 → null). */
function isEmptyBody(payload: unknown): boolean {
  return payload === undefined || payload === null || payload === '';
}

/**
 * A set-3 server answers with the counts; an older one with no body (the
 * block went through, but the app cannot say what the cascade did). A body
 * that is there but does not parse still comes from a set-3 server: it
 * filed any report itself, so the app claims no counts and files nothing.
 */
export function readBlockResponse(payload: unknown): BlockResponse {
  if (isEmptyBody(payload)) return { server: BlockServers.Legacy };
  const parsed = BlockProducerResult.safeParse(payload);
  if (!parsed.success) return { server: BlockServers.Current, counts: NO_COUNTS, reportId: null };
  const { reportId, cancelledBookings, ...counts } = parsed.data;
  return {
    server: BlockServers.Current,
    counts: { ...counts, cancelledBookings: cancelledCount(cancelledBookings) },
    reportId,
  };
}

/** §4.3: the report reason a block reason files under. */
export function reportReasonForBlock(reason: BlockReason | null | undefined): ReportReason {
  if (reason === BlockReasons.Harassment) return 'HARASSMENT';
  if (reason === BlockReasons.Scam) return 'FAKE_PROFILE';
  return 'OTHER';
}

/**
 * The report an older server did not file (§4.5), or null when the talent
 * did not ask for one.
 */
export function fallbackReportInput(producerId: string, draft: BlockDraft): CreateReportInput | null {
  if (!draft.alsoReport) return null;
  const note = draft.note.trim();
  return {
    subjectType: 'PRODUCER_PROFILE',
    subjectId: producerId,
    reason: reportReasonForBlock(draft.reason),
    ...(note.length > 0 ? { notes: note } : {}),
  };
}

// ---------------------------------------------------------------------------
// Running a block
// ---------------------------------------------------------------------------

export const FallbackReports = { NotAsked: 'not-asked', Sent: 'sent', Failed: 'failed' } as const;
export type FallbackReport = (typeof FallbackReports)[keyof typeof FallbackReports];

export type BlockOutcome =
  | Extract<BlockResponse, { server: 'current' }>
  | { readonly server: typeof BlockServers.Legacy; readonly report: FallbackReport };

export interface BlockDeps {
  block(input: BlockProducerInput): Promise<unknown>;
  report(input: CreateReportInput): Promise<unknown>;
}

/**
 * Block, then on an older server file the report the talent asked for. A
 * refused block throws (the sheet shows it); a failed fallback report does
 * not undo the block, it is only said in the result. An open report from
 * this talent on this producer is not a failure: the server deduplicates
 * by answering with that report (report-client.ts), so it counts as sent.
 */
export async function runBlock(producerId: string, draft: BlockDraft, deps: BlockDeps): Promise<BlockOutcome> {
  const response = readBlockResponse(await deps.block(buildBlockRequest(producerId, draft)));
  if (response.server === BlockServers.Current) return response;
  const report = fallbackReportInput(producerId, draft);
  if (!report) return { server: BlockServers.Legacy, report: FallbackReports.NotAsked };
  try {
    await deps.report(report);
    return { server: BlockServers.Legacy, report: FallbackReports.Sent };
  } catch {
    return { server: BlockServers.Legacy, report: FallbackReports.Failed };
  }
}

// ---------------------------------------------------------------------------
// The result toast
// ---------------------------------------------------------------------------

/** The counts, in the order the toast says them. */
export const BLOCK_COUNT_ORDER = [
  'cancelledBookings',
  'withdrawnApplications',
  'declinedBookings',
  'declinedInvitations',
  'closedThreads',
] as const satisfies readonly (keyof BlockCounts)[];

export const BLOCK_COPY_KEYS = {
  blocked: 'block.blockedToast',
  reported: 'block.result.reported',
  reportFailed: 'block.result.reportFailed',
  count: (field: keyof BlockCounts) => `block.result.${field}`,
} as const;

/** One sentence of the toast: an i18n key, with `count` for a plural one. */
export interface BlockResultLine {
  readonly key: string;
  readonly count?: number;
}

export interface BlockResultSummary {
  readonly severity: 'success' | 'warning';
  readonly lines: readonly BlockResultLine[];
}

/**
 * "Blocked." then each count that is not zero, then the report. An older
 * server claims no counts; a report it could not take turns the toast into
 * a warning that says so.
 */
export function blockResultSummary(outcome: BlockOutcome): BlockResultSummary {
  if (outcome.server === BlockServers.Legacy) {
    if (outcome.report === FallbackReports.Failed) {
      return { severity: 'warning', lines: [{ key: BLOCK_COPY_KEYS.reportFailed }] };
    }
    const lines: BlockResultLine[] = [{ key: BLOCK_COPY_KEYS.blocked }];
    if (outcome.report === FallbackReports.Sent) lines.push({ key: BLOCK_COPY_KEYS.reported });
    return { severity: 'success', lines };
  }
  const lines: BlockResultLine[] = [{ key: BLOCK_COPY_KEYS.blocked }];
  for (const field of BLOCK_COUNT_ORDER) {
    const count = outcome.counts[field];
    if (count > 0) lines.push({ key: BLOCK_COPY_KEYS.count(field), count });
  }
  if (outcome.reportId !== null) lines.push({ key: BLOCK_COPY_KEYS.reported });
  return { severity: 'success', lines };
}

/** The toast text: each line translated, as sentences one after another. */
export function blockResultText(
  summary: BlockResultSummary,
  t: (key: string, options?: { count: number }) => string,
): string {
  return summary.lines
    .map((line) => (line.count === undefined ? t(line.key) : t(line.key, { count: line.count })))
    .join(' ');
}

/** A toast with more than one sentence stays up longer than the 4 s default. */
export const BLOCK_RESULT_TOAST_MS = 6500;

export function blockResultToastMs(summary: BlockResultSummary): number | undefined {
  return summary.lines.length > 1 ? BLOCK_RESULT_TOAST_MS : undefined;
}

/** 409 when the talent already blocked as many producers as allowed. */
export const TALENT_BLOCK_LIMIT_CODE = 'TALENT_BLOCK_LIMIT';
