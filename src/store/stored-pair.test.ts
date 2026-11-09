import { parseStoredPair } from './stored-pair';

const GOOD = {
  accessToken: 'a.b.c',
  refreshToken: 'r',
  expiresIn: 900,
  user: { id: 'u1', role: 'TALENT', roleConfirmed: true, locale: 'en' },
};

describe('parseStoredPair', () => {
  test('reads a saved session', () => {
    expect(parseStoredPair(JSON.stringify(GOOD))?.user.id).toBe('u1');
  });

  test('keeps a session saved by an older version without newer fields', () => {
    const { expiresIn: _drop, ...older } = GOOD;
    expect(parseStoredPair(JSON.stringify(older))).not.toBeNull();
  });

  test('rejects an error body saved in place of a session', () => {
    expect(parseStoredPair(JSON.stringify({ code: 'OTP_TOO_MANY_ATTEMPTS', message: 'x' }))).toBeNull();
  });

  test('rejects a session with no user', () => {
    expect(parseStoredPair(JSON.stringify({ accessToken: 'a', refreshToken: 'r' }))).toBeNull();
  });

  test('rejects nothing, non-JSON and non-objects', () => {
    expect(parseStoredPair(null)).toBeNull();
    expect(parseStoredPair('{not json')).toBeNull();
    expect(parseStoredPair('"text"')).toBeNull();
  });
});
