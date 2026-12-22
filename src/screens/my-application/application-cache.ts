import { listOwnApplications } from '@/src/lib/application-client';
import type { ApplicationView } from '@/src/shared/dto/application';

// =============================================================================
// Last-seen applications, keyed by id, so the T-11 status screen can paint
// the row the talent just tapped while it re-reads the list. The API has no
// talent-side GET /applications/:id, so the screen's source of truth is
// still GET /applications/me; this only avoids a blank first frame.
// =============================================================================

const cache = new Map<string, ApplicationView>();

export function rememberApplications(items: readonly ApplicationView[]): void {
  for (const item of items) cache.set(item.id, item);
}

export function recallApplication(id: string): ApplicationView | null {
  return cache.get(id) ?? null;
}

const PAGE_SIZE = 50;
const MAX_PAGES = 10;

/**
 * One of the talent's own applications, read from GET /applications/me
 * page by page (there is no talent-side GET /applications/:id). Every page
 * read is remembered on the way. Null when it is not among the first
 * MAX_PAGES pages.
 */
export async function findOwnApplication(id: string): Promise<ApplicationView | null> {
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const result = await listOwnApplications({ cursor, limit: PAGE_SIZE });
    rememberApplications(result.items);
    const hit = result.items.find((item) => item.id === id);
    if (hit) return hit;
    if (!result.nextCursor) return null;
    cursor = result.nextCursor;
  }
  return null;
}
