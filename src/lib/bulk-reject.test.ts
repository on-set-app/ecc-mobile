import {
  BULK_REJECT_COPY_KEYS,
  bulkRejectToasts,
  chunkIds,
  dedupeIds,
  isMissingBulkRoute,
  rejectApplicationsInBulk,
  type BulkRejectDeps,
} from './bulk-reject';
import { MAX_BULK_REJECT, type BulkRejectApplicationsResult } from '../shared/dto/application';

/** The shape apiRequest throws (ApiError), without importing api.ts. */
function apiError(status: number, code: string | undefined): Error {
  return Object.assign(new Error(`HTTP ${status}`), { status, code });
}

function bulkOk(ids: readonly string[]): BulkRejectApplicationsResult {
  return {
    results: ids.map((applicationId) => ({
      applicationId,
      outcome: 'REJECTED' as const,
      status: 'REJECTED' as const,
    })),
  };
}

function makeDeps(overrides: Partial<BulkRejectDeps> = {}) {
  const rejectBulk = jest.fn(async (ids: readonly string[]) => bulkOk(ids));
  const rejectOne = jest.fn(async (_id: string) => ({}));
  return { rejectBulk, rejectOne, ...overrides };
}

describe('isMissingBulkRoute', () => {
  it('treats an unmatched-route 404 as a missing route', () => {
    expect(isMissingBulkRoute(apiError(404, 'HTTP_404'))).toBe(true);
    expect(isMissingBulkRoute(apiError(404, undefined))).toBe(true);
  });

  it('does not treat the ownership 404 or other errors as a missing route', () => {
    expect(isMissingBulkRoute(apiError(404, 'NOT_FOUND'))).toBe(false);
    expect(isMissingBulkRoute(apiError(400, 'VALIDATION_FAILED'))).toBe(false);
    expect(isMissingBulkRoute(new Error('network'))).toBe(false);
    expect(isMissingBulkRoute(null)).toBe(false);
  });
});

describe('dedupeIds / chunkIds', () => {
  it('keeps first occurrences in order', () => {
    expect(dedupeIds(['b', 'a', 'b', 'c', 'a'])).toEqual(['b', 'a', 'c']);
  });

  it('splits into batches of at most MAX_BULK_REJECT', () => {
    const ids = Array.from({ length: MAX_BULK_REJECT * 2 + 1 }, (_, i) => `a${i}`);
    expect(chunkIds(ids).map((c) => c.length)).toEqual([MAX_BULK_REJECT, MAX_BULK_REJECT, 1]);
    expect(chunkIds([])).toEqual([]);
  });
});

describe('rejectApplicationsInBulk', () => {
  it('uses the bulk endpoint once and maps its results', async () => {
    const deps = makeDeps({
      rejectBulk: jest.fn(async () => ({
        results: [
          { applicationId: 'a1', outcome: 'REJECTED' as const, status: 'REJECTED' as const },
          { applicationId: 'a2', outcome: 'SKIPPED' as const, status: 'WITHDRAWN' as const },
        ],
      })),
    });

    const summary = await rejectApplicationsInBulk(['a1', 'a2', 'a1'], deps);

    expect(deps.rejectBulk).toHaveBeenCalledTimes(1);
    expect(deps.rejectBulk).toHaveBeenCalledWith(['a1', 'a2']);
    expect(deps.rejectOne).not.toHaveBeenCalled();
    expect(summary).toMatchObject({ rejected: 1, skipped: 1, failed: 0, usedFallback: false });
  });

  it('falls back to one call per id when the server has no bulk route', async () => {
    const deps = makeDeps({
      rejectBulk: jest.fn(async () => {
        throw apiError(404, 'HTTP_404');
      }),
    });

    const summary = await rejectApplicationsInBulk(['a1', 'a2', 'a2'], deps);

    expect((deps.rejectOne as jest.Mock).mock.calls.map((c: unknown[]) => c[0])).toEqual(['a1', 'a2']);
    expect(summary).toMatchObject({ rejected: 2, skipped: 0, failed: 0, usedFallback: true });
  });

  it('in fallback, counts an already-final application as skipped and other errors as failed', async () => {
    const deps = makeDeps({
      rejectBulk: jest.fn(async () => {
        throw apiError(404, 'HTTP_404');
      }),
      rejectOne: jest.fn(async (id: string) => {
        if (id === 'a2') throw apiError(409, 'APPLICATION_INVALID_TRANSITION');
        if (id === 'a3') throw apiError(500, 'INTERNAL_ERROR');
        return {};
      }),
    });

    const summary = await rejectApplicationsInBulk(['a1', 'a2', 'a3'], deps);

    expect(summary.results).toEqual([
      { applicationId: 'a1', outcome: 'REJECTED' },
      { applicationId: 'a2', outcome: 'SKIPPED' },
      { applicationId: 'a3', outcome: 'FAILED' },
    ]);
  });

  it('never falls back on the ownership 404: rethrows and calls nothing else', async () => {
    const refused = apiError(404, 'NOT_FOUND');
    const deps = makeDeps({
      rejectBulk: jest.fn(async () => {
        throw refused;
      }),
    });

    await expect(rejectApplicationsInBulk(['a1', 'a2'], deps)).rejects.toBe(refused);
    expect(deps.rejectOne).not.toHaveBeenCalled();
  });

  it('batches more than MAX_BULK_REJECT ids and remembers the fallback across batches', async () => {
    const ids = Array.from({ length: MAX_BULK_REJECT + 2 }, (_, i) => `a${i}`);
    const deps = makeDeps({
      rejectBulk: jest.fn(async () => {
        throw apiError(404, 'HTTP_404');
      }),
    });

    const summary = await rejectApplicationsInBulk(ids, deps);

    expect(deps.rejectBulk).toHaveBeenCalledTimes(1);
    expect(deps.rejectOne).toHaveBeenCalledTimes(ids.length);
    expect(summary.rejected).toBe(ids.length);
  });

  it('keeps earlier batches when a later bulk batch fails', async () => {
    const ids = Array.from({ length: MAX_BULK_REJECT + 1 }, (_, i) => `a${i}`);
    let call = 0;
    const deps = makeDeps({
      rejectBulk: jest.fn(async (chunk: readonly string[]) => {
        call += 1;
        if (call === 2) throw apiError(500, 'INTERNAL_ERROR');
        return bulkOk(chunk);
      }),
    });

    const summary = await rejectApplicationsInBulk(ids, deps);

    expect(summary).toMatchObject({ rejected: MAX_BULK_REJECT, failed: 1 });
  });
});

describe('bulkRejectToasts', () => {
  const summary = (rejected: number, skipped: number, failed: number) => ({
    results: [],
    rejected,
    skipped,
    failed,
    usedFallback: false,
  });

  it('reads a blocked application (SKIPPED) as not moved', async () => {
    const deps = makeDeps({
      rejectBulk: jest.fn(async () => ({
        results: [
          { applicationId: 'a1', outcome: 'REJECTED' as const, status: 'REJECTED' as const },
          { applicationId: 'a2', outcome: 'SKIPPED' as const, status: 'SUBMITTED' as const },
        ],
      })),
    });
    const result = await rejectApplicationsInBulk(['a1', 'a2'], deps);
    expect(result).toMatchObject({ rejected: 1, skipped: 1, failed: 0 });
    expect(bulkRejectToasts(result)).toEqual({
      info: [
        { key: BULK_REJECT_COPY_KEYS.done, count: 1 },
        { key: BULK_REJECT_COPY_KEYS.skipped, count: 1 },
      ],
      error: null,
    });
  });

  it('says only that they could not be changed when every one was skipped', () => {
    expect(bulkRejectToasts(summary(0, 3, 0))).toEqual({
      info: [{ key: BULK_REJECT_COPY_KEYS.skipped, count: 3 }],
      error: null,
    });
  });

  it('keeps unconfirmed calls in their own error toast', () => {
    expect(bulkRejectToasts(summary(2, 0, 1))).toEqual({
      info: [{ key: BULK_REJECT_COPY_KEYS.done, count: 2 }],
      error: { key: BULK_REJECT_COPY_KEYS.failed, count: 1 },
    });
  });

  it('says nothing when nothing happened', () => {
    expect(bulkRejectToasts(summary(0, 0, 0))).toEqual({ info: [], error: null });
  });
});
