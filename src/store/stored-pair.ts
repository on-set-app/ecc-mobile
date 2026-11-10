import type { TokenPair } from '../shared/dto/auth';

/**
 * Read the session saved on the device, or null when it is unusable.
 *
 * Checks only what the app cannot run without (both tokens, the user's id
 * and role) so a pair saved by an older version still signs in. A damaged
 * value used to sign the app "in" with no user, and every screen that read
 * the role crashed.
 */
export function parseStoredPair(raw: string | null): TokenPair | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const pair = value as Partial<TokenPair>;
  const user = pair.user as Partial<TokenPair['user']> | undefined;
  const ok =
    typeof pair.accessToken === 'string' &&
    pair.accessToken.length > 0 &&
    typeof pair.refreshToken === 'string' &&
    pair.refreshToken.length > 0 &&
    typeof user === 'object' &&
    user !== null &&
    typeof user.id === 'string' &&
    typeof user.role === 'string';
  return ok ? (value as TokenPair) : null;
}
