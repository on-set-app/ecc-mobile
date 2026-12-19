import {
  BULK_REJECT_OUTCOMES,
  MAX_BULK_REJECT,
  type BulkRejectApplicationsResult,
  type BulkRejectOutcome,
} from '../shared/dto/application';

// =============================================================================
// Bulk "Not this time" with a fallback for older servers (ON-SET 2, R-17).
// -----------------------------------------------------------------------------
// The new `POST /v1/applications/reject` takes up to MAX_BULK_REJECT ids and
// rejects them in one transaction. Production servers deployed before it
// answer that path with Nest's unmatched-route 404 (code `HTTP_404`), so the
// app falls back to the single `POST /v1/applications/:id/reject`, one id at
// a time, and keeps working before the backend deploy.
//
// The two 404s must not be confused: the new endpoint also answers 404 (code
// `NOT_FOUND`) when an id is not the producer's, and that one must NOT fall
// back, or the per-id calls would reject the owned half of a refused batch.
//
// Kept free of `api.ts` (and through it `expo-constants`) so jest can run it:
// the network calls come in as parameters.
// =============================================================================

/** The server's ownership / unknown-id 404, as opposed to a missing route. */
const NOT_FOUND_CODE = 'NOT_FOUND';
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
/** A single reject on an application that is already final. */
const INVALID_TRANSITION_CODE = 'APPLICATION_INVALID_TRANSITION';

/** Client-side outcome: the server's two, plus a call that errored (result unconfirmed). */
export const BULK_REJECT_CLIENT_OUTCOMES = {
  ...BULK_REJECT_OUTCOMES,
  FAILED: 'FAILED',
} as const satisfies Record<string, string>;
export type BulkRejectClientOutcome =
  | BulkRejectOutcome
  | typeof BULK_REJECT_CLIENT_OUTCOMES.FAILED;

export interface BulkRejectClientItem {
  readonly applicationId: string;
  readonly outcome: BulkRejectClientOutcome;
}

export interface BulkRejectSummary {
  readonly results: readonly BulkRejectClientItem[];
  readonly rejected: number;
  readonly skipped: number;
  readonly failed: number;
  /** True when the server lacked the bulk route and single calls were used. */
  readonly usedFallback: boolean;
}

export interface BulkRejectDeps {
  /** `POST /applications/reject` with `{ applicationIds }`. */
  readonly rejectBulk: (ids: readonly string[]) => Promise<BulkRejectApplicationsResult>;
  /** `POST /applications/:id/reject`. */
  readonly rejectOne: (id: string) => Promise<unknown>;
}

interface ErrorShape {
  readonly status?: unknown;
  readonly code?: unknown;
}

function errorShape(err: unknown): ErrorShape {
  return typeof err === 'object' && err !== null ? (err as ErrorShape) : {};
}

/**
 * A 404 that means "this server has no such route", not "no such
 * application". Exported for the tests.
 */
export function isMissingBulkRoute(err: unknown): boolean {
  const { status, code } = errorShape(err);
  return status === HTTP_NOT_FOUND && code !== NOT_FOUND_CODE;
}

/** The single endpoint's "already final" answer: a skip, not a failure. */
function isAlreadyFinal(err: unknown): boolean {
  const { status, code } = errorShape(err);
  return status === HTTP_CONFLICT && code === INVALID_TRANSITION_CODE;
}

/** Distinct ids, first occurrence wins, in request order. */
export function dedupeIds(ids: readonly string[]): string[] {
  return [...new Set(ids)];
}

/** Split into request-sized batches of at most `size`. */
export function chunkIds(ids: readonly string[], size: number = MAX_BULK_REJECT): string[][] {
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += size) {
    chunks.push(ids.slice(i, i + size));
  }
  return chunks;
}

async function rejectOneByOne(
  ids: readonly string[],
  rejectOne: BulkRejectDeps['rejectOne'],
): Promise<BulkRejectClientItem[]> {
  const results: BulkRejectClientItem[] = [];
  // Sequential on purpose: each reject notifies a person, and a burst of
  // parallel writes on an old server is how rate limits get hit.
  for (const applicationId of ids) {
    try {
      await rejectOne(applicationId);
      results.push({ applicationId, outcome: BULK_REJECT_CLIENT_OUTCOMES.REJECTED });
    } catch (err) {
      results.push({
        applicationId,
        outcome: isAlreadyFinal(err)
          ? BULK_REJECT_CLIENT_OUTCOMES.SKIPPED
          : BULK_REJECT_CLIENT_OUTCOMES.FAILED,
      });
    }
  }
  return results;
}

function summarise(
  results: readonly BulkRejectClientItem[],
  usedFallback: boolean,
): BulkRejectSummary {
  const count = (outcome: BulkRejectClientOutcome) =>
    results.filter((r) => r.outcome === outcome).length;
  return {
    results,
    rejected: count(BULK_REJECT_CLIENT_OUTCOMES.REJECTED),
    skipped: count(BULK_REJECT_CLIENT_OUTCOMES.SKIPPED),
    failed: count(BULK_REJECT_CLIENT_OUTCOMES.FAILED),
    usedFallback,
  };
}

/**
 * Reject `ids` (de-duplicated, batched by MAX_BULK_REJECT). An error from
 * the first bulk batch other than a missing route is rethrown untouched; it
 * may or may not have been committed, so the caller must reload the list.
 * A later batch's error marks that batch FAILED (unconfirmed), keeping what
 * earlier ones did.
 */
export async function rejectApplicationsInBulk(
  ids: readonly string[],
  deps: BulkRejectDeps,
): Promise<BulkRejectSummary> {
  const distinct = dedupeIds(ids);
  const results: BulkRejectClientItem[] = [];
  let usedFallback = false;
  for (const chunk of chunkIds(distinct)) {
    if (usedFallback) {
      results.push(...(await rejectOneByOne(chunk, deps.rejectOne)));
      continue;
    }
    try {
      const response = await deps.rejectBulk(chunk);
      results.push(
        ...response.results.map((r) => ({ applicationId: r.applicationId, outcome: r.outcome })),
      );
    } catch (err) {
      if (!isMissingBulkRoute(err)) {
        // First batch: rethrow; the caller cannot know whether the server
        // committed (a refusal changes nothing, a dropped response may
        // have), so it reloads rather than guessing.
        if (results.length === 0) throw err;
        // Earlier batches already landed; report this one as unconfirmed
        // (FAILED) rather than hiding what did happen.
        results.push(
          ...chunk.map((applicationId) => ({
            applicationId,
            outcome: BULK_REJECT_CLIENT_OUTCOMES.FAILED,
          })),
        );
        continue;
      }
      usedFallback = true;
      results.push(...(await rejectOneByOne(chunk, deps.rejectOne)));
    }
  }
  return summarise(results, usedFallback);
}

// ---------------------------------------------------------------------------
// The result toast
// ---------------------------------------------------------------------------

export const BULK_REJECT_COPY_KEYS = {
  done: 'applications.producer.select.bulkDone',
  skipped: 'applications.producer.select.bulkSkipped',
  failed: 'applications.producer.select.bulkFailed',
} as const;

/** One pluralised sentence of the result. */
export interface BulkRejectToastLine {
  readonly key: string;
  readonly count: number;
}

export interface BulkRejectToasts {
  /** One neutral toast: how many moved, then how many could not be changed. */
  readonly info: readonly BulkRejectToastLine[];
  /** Calls whose result is unconfirmed, or null. */
  readonly error: BulkRejectToastLine | null;
}

/**
 * What the producer is told after a bulk "Not this time". SKIPPED is never
 * counted as moved: the server skips an application that is already final,
 * and (simplification step 2) one a talent's block has closed. The note
 * about them is neutral and never says why.
 */
export function bulkRejectToasts(summary: BulkRejectSummary): BulkRejectToasts {
  const info: BulkRejectToastLine[] = [];
  if (summary.rejected > 0) info.push({ key: BULK_REJECT_COPY_KEYS.done, count: summary.rejected });
  if (summary.skipped > 0) info.push({ key: BULK_REJECT_COPY_KEYS.skipped, count: summary.skipped });
  const error = summary.failed > 0 ? { key: BULK_REJECT_COPY_KEYS.failed, count: summary.failed } : null;
  return { info, error };
}
