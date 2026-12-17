import { AUTH_ROUTES } from './auth-routes';

// =============================================================================
// The password-reset link (2026-12-17). The email carries
// `https://on-set.app/reset-password?token=…` (a universal / app link: iOS
// associatedDomains, the Android intent filter); the custom-scheme form
// `onset://auth/reset-password?token=…` reaches the screen directly. Both end
// on AUTH_ROUTES.ResetPassword with the token, read through this helper.
// The token is opaque: it is only checked for being something a link can
// carry, and the server judges it.
// =============================================================================

/** URL-safe characters only (base64url, hex, and `.` / `~`). */
const RESET_TOKEN_PATTERN = /^[A-Za-z0-9._~-]+$/;
const RESET_TOKEN_MIN_LENGTH = 16;
const RESET_TOKEN_MAX_LENGTH = 512;

/** The `token` param as the server should see it, or null when unusable. */
export function resetTokenFromParam(value: unknown): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== 'string') return null;
  const token = raw.trim();
  if (token.length < RESET_TOKEN_MIN_LENGTH || token.length > RESET_TOKEN_MAX_LENGTH) return null;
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
