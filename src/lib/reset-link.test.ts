import { AUTH_ROUTES } from './auth-routes';
import { resetPasswordHref, resetTokenFromParam } from './reset-link';

const TOKEN = 'k3J9_xQ-2mZr8VtLwP0aYc';

describe('resetTokenFromParam', () => {
  it('takes a URL-safe token, trimmed', () => {
    expect(resetTokenFromParam(TOKEN)).toBe(TOKEN);
    expect(resetTokenFromParam(`  ${TOKEN}\n`)).toBe(TOKEN);
    expect(resetTokenFromParam('a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6')).toBe('a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6');
  });

  it('takes the first of a repeated param', () => {
    expect(resetTokenFromParam([TOKEN, 'other-token-value-xx'])).toBe(TOKEN);
  });

  it.each([
    undefined,
    null,
    '',
    'short',
    'has spaces in the middle of it',
    'quote"inside-the-token-value',
    'a'.repeat(513),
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
