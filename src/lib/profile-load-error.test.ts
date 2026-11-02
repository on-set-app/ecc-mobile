import { profileLoadErrorKind } from './profile-load-error';

describe('profileLoadErrorKind', () => {
  it('reads an unverified producer refusal', () => {
    expect(profileLoadErrorKind({ status: 403, code: 'PRODUCER_NOT_VERIFIED' })).toBe(
      'notVerified',
    );
    expect(profileLoadErrorKind({ status: 403 })).toBe('unavailable');
  });

  it('reads a missing profile and falls back to generic', () => {
    expect(profileLoadErrorKind({ status: 404 })).toBe('notFound');
    expect(profileLoadErrorKind({ status: 500 })).toBe('generic');
  });
});
