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
