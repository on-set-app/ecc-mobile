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

/**
 * QA 2026-11-02: the links below point at a web profile page that does not
 * exist yet, so every shared link was dead — and an in-app deep link would
 * not help, because the in-app profile needs an account. Share stays hidden
 * until the no-signup web profile ships; flip this then.
 */
export const IS_PUBLIC_PROFILE_WEB_LIVE = false;

export const SHARE_PROFILE_BASE_URL = 'https://ecc.app/talents';

// Phase 4: slug-based public URL (GET /v1/public/talents/by-slug/:slug on
// the backend; on-set.app/p/{slug} is the upcoming no-signup web page).
export const SHARE_PROFILE_SLUG_BASE_URL = 'https://on-set.app/p';

// Unicode bidi isolates. Share messages are a single plain-text string, so
// there is no markup to carry direction: an Arabic slug URL sits inside an
// Arabic sentence and its trailing "/" + the copy after it reorder into a
// mess under the bidi algorithm. LRI…PDI makes the URL one opaque
// left-to-right run so surrounding Arabic can't bleed into it.
/** U+2066 LEFT-TO-RIGHT ISOLATE */
const LTR_ISOLATE = '\u2066';
/** U+2069 POP DIRECTIONAL ISOLATE */
const POP_DIRECTIONAL_ISOLATE = '\u2069';

/**
 * The raw public URL — no bidi marks. Use this for anything that consumes
 * the URL as a URL (deep links, clipboard, tests); use
 * `buildTalentProfileUrl` for text embedded in a localized sentence.
 *
 * Prefers the human-readable slug when the profile has one and falls back
 * to the legacy id-based URL for pre-backfill rows (slug null). The slug
 * is NOT percent-encoded: the generator already restricts it to Arabic /
 * Latin letters, digits and hyphens, and encoding turns the whole point of
 * a readable Arabic slug (`مريم-a1b2c3`) into `%D9%85…`. The opaque id
 * fallback keeps its encoding.
 */
export function buildTalentProfileUrlRaw(
  talentId: string,
  slug?: string | null,
): string {
  if (slug != null && slug.length > 0) {
    return `${SHARE_PROFILE_SLUG_BASE_URL}/${slug}`;
  }
  return `${SHARE_PROFILE_BASE_URL}/${encodeURIComponent(talentId)}`;
}

/**
 * Share-ready public URL: the raw URL wrapped in bidi isolates so it stays
 * a self-contained LTR run inside the Arabic share sentence.
 */
export function buildTalentProfileUrl(
  talentId: string,
  slug?: string | null,
): string {
  return `${LTR_ISOLATE}${buildTalentProfileUrlRaw(talentId, slug)}${POP_DIRECTIONAL_ISOLATE}`;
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
