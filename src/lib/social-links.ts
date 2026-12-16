import { SOCIAL_PLATFORM_HOSTS, SOCIAL_URL_MAX_LENGTH, type SocialLink } from '../shared/dto/talent';
import type { SocialPlatform } from '../shared/enums';

// =============================================================================
// Social-link helpers — translate between what people type (`@handle`,
// `handle`, or a pasted URL) and the canonical https URL stored on the
// profile, and back again for compact display.
// =============================================================================

// Canonical profile-URL prefix per platform. WEBSITE has no base — users
// paste a full URL.
export const SOCIAL_PLATFORM_BASE_URL: Readonly<Record<SocialPlatform, string | null>> = {
  INSTAGRAM: 'https://instagram.com/',
  TIKTOK: 'https://tiktok.com/@',
  YOUTUBE: 'https://youtube.com/@',
  FACEBOOK: 'https://facebook.com/',
  X: 'https://x.com/',
  IMDB: null, // IMDb ids aren't handle-shaped — paste the page URL
  LINKEDIN: null, // /in/… for people, /company/… for companies — paste the page URL
  WEBSITE: null,
};

// Handles: letters/digits plus the separators the platforms themselves
// allow. Deliberately permissive — the backend re-validates the host.
const HANDLE_PATTERN = /^[A-Za-z0-9._-]{1,80}$/;

/**
 * Normalize free-form input into a canonical https URL for `platform`.
 * Accepts `@handle`, `handle`, `host/path`, or a full URL. Returns null
 * when the input can't produce a valid link for that platform.
 */
export function normalizeSocialInput(
  platform: SocialPlatform,
  raw: string,
): string | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;

  // Full or scheme-less URL? Validate its host against the platform.
  const asUrl = parseAsUrl(trimmed);
  if (asUrl) {
    if (asUrl.protocol !== 'https:') return null;
    if (!hostAllowed(platform, asUrl.hostname)) return null;
    const url = asUrl.toString();
    return url.length <= SOCIAL_URL_MAX_LENGTH ? url : null;
  }

  // Otherwise treat it as a handle when the platform supports handles.
  const base = SOCIAL_PLATFORM_BASE_URL[platform];
  if (!base) return null;
  const handle = trimmed.startsWith('@') ? trimmed.slice(1) : trimmed;
  if (!HANDLE_PATTERN.test(handle)) return null;
  const url = `${base}${handle}`;
  return url.length <= SOCIAL_URL_MAX_LENGTH ? url : null;
}

/**
 * Compact display form of a stored link: `@handle` when the URL follows
 * the platform's canonical shape, otherwise the bare host+path.
 */
export function socialUrlToHandle(link: SocialLink): string {
  const base = SOCIAL_PLATFORM_BASE_URL[link.platform];
  if (base && link.url.startsWith(base)) {
    const rest = link.url.slice(base.length).replace(/\/+$/, '');
    if (rest.length > 0 && !rest.includes('/')) return `@${rest}`;
  }
  return link.url.replace(/^https:\/\/(www\.)?/, '').replace(/\/+$/, '');
}

function parseAsUrl(input: string): URL | null {
  // Bare handles must not be mistaken for URLs; require a dot or scheme.
  const looksLikeUrl = input.includes('://') || /^[^\s@]+\.[^\s]{2,}/.test(input);
  if (!looksLikeUrl) return null;
  try {
    return new URL(input.includes('://') ? input : `https://${input}`);
  } catch {
    return null;
  }
}

function hostAllowed(platform: SocialPlatform, hostname: string): boolean {
  const allowed = SOCIAL_PLATFORM_HOSTS[platform];
  if (allowed.length === 0) return true; // WEBSITE
  const host = hostname.toLowerCase().replace(/^www\./, '');
  return allowed.some((h) => host === h || host.endsWith(`.${h}`));
}
