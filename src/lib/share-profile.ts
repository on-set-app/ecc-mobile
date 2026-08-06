import { Share } from 'react-native';

// =============================================================================
// Profile sharing — Sprint 10.
// -----------------------------------------------------------------------------
// Builds the public web link for a talent profile and opens the native
// share sheet. The web profile surface does not exist yet — the base URL
// below is a placeholder for the upcoming web app; links minted today will
// resolve once that ships. Shipping the share sheet now so profiles start
// circulating (WhatsApp groups are where casting happens in Egypt).
// =============================================================================

export const SHARE_PROFILE_BASE_URL = 'https://ecc.app/talents';

// Phase 4: slug-based public URL (GET /v1/public/talents/by-slug/:slug on
// the backend; onset.app/p/{slug} is the upcoming no-signup web page).
export const SHARE_PROFILE_SLUG_BASE_URL = 'https://onset.app/p';

/**
 * Prefer the human-readable slug URL when the profile has one; fall back to
 * the legacy id-based URL for pre-backfill rows (slug null).
 */
export function buildTalentProfileUrl(
  talentId: string,
  slug?: string | null,
): string {
  if (slug != null && slug.length > 0) {
    return `${SHARE_PROFILE_SLUG_BASE_URL}/${encodeURIComponent(slug)}`;
  }
  return `${SHARE_PROFILE_BASE_URL}/${encodeURIComponent(talentId)}`;
}

/**
 * Open the OS share sheet with a pre-composed localized message.
 * Best-effort: a user cancelling the sheet is not an error, and share
 * failures must never crash a profile screen — they resolve to false so
 * callers can toast if they care.
 */
export async function shareTalentProfile(message: string): Promise<boolean> {
  try {
    const result = await Share.share({ message });
    return result.action === Share.sharedAction;
  } catch {
    return false;
  }
}
