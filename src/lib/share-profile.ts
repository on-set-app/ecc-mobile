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

export function buildTalentProfileUrl(talentId: string): string {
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
