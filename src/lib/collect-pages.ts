// =============================================================================
// collectPages — follow a cursor-paginated read for a bounded number of pages.
// -----------------------------------------------------------------------------
// Summary screens (Today, the producer home, the talent project page) need a
// whole small list, not an infinite scroll: the nearest tape deadline, every
// open offer, every role on a project. They read page after page up to a cap
// so a long account cannot turn one screen into dozens of requests, and say
// whether the list was read to its end, so the screen can avoid claiming a
// total it did not see.
// =============================================================================

export interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
}

export interface CollectedPages<T> {
  items: T[];
  /** True when the last page read had no next cursor: the list is whole. */
  complete: boolean;
}

/**
 * Read up to `maxPages` pages. `stopAfter`, when given, is asked after every
 * page with that page's items and everything so far; returning true stops
 * early (the caller has what it needs). An early stop is not `complete`.
 */
export async function collectPages<T>(
  fetchPage: (cursor: string | undefined) => Promise<CursorPage<T>>,
  maxPages: number,
  stopAfter?: (page: readonly T[], all: readonly T[]) => boolean,
): Promise<CollectedPages<T>> {
  const items: T[] = [];
  let cursor: string | undefined;
  for (let n = 0; n < maxPages; n++) {
    const page = await fetchPage(cursor);
    items.push(...page.items);
    if (page.nextCursor === null) return { items, complete: true };
    if (stopAfter?.(page.items, items)) return { items, complete: false };
    cursor = page.nextCursor;
  }
  return { items, complete: false };
}
