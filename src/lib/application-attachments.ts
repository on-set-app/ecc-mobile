import type { MediaAssetView } from '../shared/dto/media';

// =============================================================================
// Application attachments — the files a talent picked when they applied.
// -----------------------------------------------------------------------------
// The application only stores `selectedMediaIds`. Two sources can turn those
// ids into something a producer can open:
//
//   1. `selectedMedia` on the application itself — the backend embeds it
//      for the owning producer (QA 2026-11-02, null on lists and talent
//      views). Preferred: it covers media the public gallery does not show
//      (audio, hidden items).
//   2. The talent's public gallery — every IMAGE/VIDEO the talent shows
//      publicly, each with its id. The fallback while (1) is absent.
//
// Order follows the talent's selection, not the gallery, because the order
// they picked is part of the pitch. Ids neither source can resolve are
// counted, never dropped silently, so "3 files attached" never renders as
// two thumbnails and no explanation.
// =============================================================================

export interface ResolvedAttachments {
  readonly items: readonly MediaAssetView[];
  /** Selected ids that neither source could turn into a file. */
  readonly unresolvedCount: number;
}

export function resolveAttachments(
  selectedMediaIds: readonly string[],
  attachments: readonly MediaAssetView[] | null | undefined,
  galleryMedia: readonly MediaAssetView[] | null | undefined,
): ResolvedAttachments {
  const byId = new Map<string, MediaAssetView>();
  // Gallery first so the application's own signed URLs win on overlap.
  for (const media of galleryMedia ?? []) byId.set(media.id, media);
  for (const media of attachments ?? []) byId.set(media.id, media);

  const seen = new Set<string>();
  const items: MediaAssetView[] = [];
  let unresolvedCount = 0;
  for (const id of selectedMediaIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const media = byId.get(id);
    if (media) items.push(media);
    else unresolvedCount += 1;
  }
  return { items, unresolvedCount };
}

/**
 * Read the optional `selectedMedia` array off an application payload without
 * widening the shared DTO before the backend ships it. Null (or absent) means
 * the server did not embed it, so the caller falls back to the gallery.
 * Entries that are not objects with an id and url are ignored.
 */
export function attachmentsOf(app: unknown): MediaAssetView[] | null {
  if (!app || typeof app !== 'object') return null;
  const raw = (app as { selectedMedia?: unknown }).selectedMedia;
  if (!Array.isArray(raw)) return null;
  return raw.filter(
    (m): m is MediaAssetView =>
      !!m &&
      typeof m === 'object' &&
      typeof (m as { id?: unknown }).id === 'string' &&
      typeof (m as { url?: unknown }).url === 'string',
  );
}
