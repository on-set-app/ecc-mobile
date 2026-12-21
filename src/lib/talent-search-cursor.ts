// =============================================================================
// Talent search — a stale page cursor.
//
// Ready-first ranking (backend B4) changed the cursor of a search whose
// category maps to a profile tab. A cursor issued before that deploy is
// refused once with 400 VALIDATION_FAILED. Any 400 VALIDATION_FAILED on a
// page request is treated the same way (the backend uses it there only for
// the cursor; the query itself was accepted on page 1). The Talent tab then quietly
// starts the search again from page 1 instead of showing an error, at most
// once per search so a server that keeps refusing cannot loop.
// =============================================================================

const BAD_REQUEST = 400;
const VALIDATION_FAILED = 'VALIDATION_FAILED';

/** The parts of an ApiError this check reads (kept structural for tests). */
interface ErrorLike {
  readonly status?: unknown;
  readonly code?: unknown;
}

/** True when a page request with `cursor` was refused as a stale cursor. */
export function isStaleSearchCursor(err: unknown, cursor: string | null | undefined): boolean {
  if (!cursor) return false;
  if (typeof err !== 'object' || err === null) return false;
  const { status, code } = err as ErrorLike;
  return status === BAD_REQUEST && code === VALIDATION_FAILED;
}
