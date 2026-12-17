import { AUTH_ROUTES } from './auth-routes';
import { RESET_TOKEN_LENGTH, resetPasswordHref, resetTokenFromParam } from './reset-link';

// 32 bytes as base64url, no padding: 43 characters.
const TOKEN = 'k3J9_xQ-2mZr8VtLwP0aYcN5bH7dF1gR4sT6uW8eX0z';

describe('resetTokenFromParam', () => {
  it('takes a 43-character base64url token, trimmed', () => {
    expect(RESET_TOKEN_LENGTH).toBe(43);
    expect(TOKEN).toHaveLength(RESET_TOKEN_LENGTH);
    expect(resetTokenFromParam(TOKEN)).toBe(TOKEN);
    expect(resetTokenFromParam(`  ${TOKEN}\n`)).toBe(TOKEN);
    expect(resetTokenFromParam('_'.repeat(43))).toBe('_'.repeat(43));
  });

  it('takes the first of a repeated param', () => {
    expect(resetTokenFromParam([TOKEN, 'other'])).toBe(TOKEN);
  });

  it.each([
    undefined,
    null,
    '',
    'short',
    'has spaces in the middle of it',
    'quote"inside-the-token-value',
    'a'.repeat(42),
    'a'.repeat(44),
    `${TOKEN.slice(0, 42)}=`,
    `${TOKEN.slice(0, 42)}+`,
    `${TOKEN.slice(0, 42)}/`,
    `${TOKEN.slice(0, 42)}.`,
    `${TOKEN.slice(0, 42)}~`,
    'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6',
    123,
    [],
  ])('refuses %j', (value) => {
    expect(resetTokenFromParam(value)).toBeNull();
  });
});

describe('resetPasswordHref', () => {
  it('hands the token on to the screen', () => {
    expect(resetPasswordHref(TOKEN)).toEqual({ pathname: AUTH_ROUTES.ResetPassword, params: { token: TOKEN } });
  });

  it('opens the screen without one, which offers a new link', () => {
    expect(resetPasswordHref(undefined)).toEqual({ pathname: AUTH_ROUTES.ResetPassword });
  });
});
