import { AUTH_ROUTES } from './auth-routes';

// =============================================================================
// The password-reset link (2026-12-17). The email carries
// `https://on-set.app/reset-password?token=…` (a universal / app link: iOS
// associatedDomains, the Android intent filter); the custom-scheme form
// `onset://auth/reset-password?token=…` reaches the screen directly. Both end
// on AUTH_ROUTES.ResetPassword with the token, read through this helper.
// Token format (confirmed by the backend): 32 random bytes as base64url with
// no padding, so exactly 43 characters from [A-Za-z0-9_-]. Anything else
// cannot be one of ours; the screen then offers a new link. The server still
// judges whether the token is valid, used or expired.
// =============================================================================

/** Bytes of randomness in a reset token. */
const RESET_TOKEN_BYTES = 32;
/** base64url without padding: 4 characters per 3 bytes, rounded up (43 for 32 bytes). */
export const RESET_TOKEN_LENGTH = Math.ceil((RESET_TOKEN_BYTES * 4) / 3);
/** The base64url alphabet, no `=` padding. */
const RESET_TOKEN_PATTERN = /^[A-Za-z0-9_-]+$/;

/** The `token` param as the server should see it, or null when unusable. */
export function resetTokenFromParam(value: unknown): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== 'string') return null;
  const token = raw.trim();
  if (token.length !== RESET_TOKEN_LENGTH) return null;
  return RESET_TOKEN_PATTERN.test(token) ? token : null;
}

/** Where the universal link's route hands over to: the screen, with the token if there is one. */
export function resetPasswordHref(value: unknown): {
  pathname: typeof AUTH_ROUTES.ResetPassword;
  params?: { token: string };
} {
  const token = resetTokenFromParam(value);
  return token
    ? { pathname: AUTH_ROUTES.ResetPassword, params: { token } }
    : { pathname: AUTH_ROUTES.ResetPassword };
}
