import {
  isRetryableProfileLoad,
  PROFILE_LOAD_ERROR_CODES,
  profileLoadErrorKind,
} from './profile-load-error';
import { PROFILE_OPENED_FROM } from './talent-profile-route';

describe('profileLoadErrorKind', () => {
  it('reads an unverified producer refusal', () => {
    expect(profileLoadErrorKind({ status: 403, code: 'PRODUCER_NOT_VERIFIED' })).toBe(
      'notVerified',
    );
    expect(profileLoadErrorKind({ status: 403 })).toBe('unavailable');
  });

  // ecc-backend #33: the search lock also guards talent profiles and credits.
  it('reads the search lock as verify-to-view, never missing', () => {
    expect(PROFILE_LOAD_ERROR_CODES.ProducerNotApprovedForSearch).toBe(
      'PRODUCER_NOT_APPROVED_FOR_SEARCH',
    );
    expect(
      profileLoadErrorKind({ status: 403, code: PROFILE_LOAD_ERROR_CODES.ProducerNotApprovedForSearch }),
    ).toBe('notVerified');
    expect(
      profileLoadErrorKind(
        { status: 403, code: PROFILE_LOAD_ERROR_CODES.ProducerNotApprovedForSearch },
        PROFILE_OPENED_FROM.SEARCH,
      ),
    ).toBe('notVerified');
    expect(
      profileLoadErrorKind({ status: 403, code: PROFILE_LOAD_ERROR_CODES.ProducerNotVerified }),
    ).toBe('notVerified');
  });

  it('reads a missing profile and falls back to generic', () => {
    expect(profileLoadErrorKind({ status: 404 })).toBe('notFound');
    expect(profileLoadErrorKind({ status: 500 })).toBe('generic');
  });

  // Owner's phone test (2026-12-17): a producer tapped View profile on an
  // applicant and read "This profile doesn't exist or was removed." The
  // application proves the talent exists; the server answers 404 to hide a
  // profile that is not PUBLIC to this viewer, so say it is unavailable.
  it('reads a 404 reached from an application as unavailable, not missing', () => {
    expect(profileLoadErrorKind({ status: 404 }, PROFILE_OPENED_FROM.APPLICATION)).toBe(
      'unavailable',
    );
    expect(
      profileLoadErrorKind({ status: 404, code: 'NOT_FOUND' }, PROFILE_OPENED_FROM.APPLICATION),
    ).toBe('unavailable');
  });

  // A stale Discover list: the talent may have become hidden after the
  // search loaded, so a 404 from a search row is not proof they are gone.
  it('reads a 404 reached from search as unavailable', () => {
    expect(profileLoadErrorKind({ status: 404 }, PROFILE_OPENED_FROM.SEARCH)).toBe('unavailable');
  });

  it('keeps not found for an unknown entry point only', () => {
    expect(profileLoadErrorKind({ status: 404 }, undefined)).toBe('notFound');
    expect(profileLoadErrorKind({ status: 404 })).toBe('notFound');
  });

  it('reads a profile hidden by moderation as unavailable whatever the status', () => {
    expect(profileLoadErrorKind({ status: 404, code: 'CONTENT_HIDDEN_BY_MODERATION' })).toBe(
      'unavailable',
    );
    expect(profileLoadErrorKind({ status: 410, code: 'CONTENT_HIDDEN_BY_MODERATION' })).toBe(
      'unavailable',
    );
  });

  it('never reads a server or auth failure as not found', () => {
    expect(profileLoadErrorKind({ status: 502 })).toBe('generic');
    expect(profileLoadErrorKind({ status: 401 })).toBe('generic');
    expect(profileLoadErrorKind({ status: 500 }, PROFILE_OPENED_FROM.APPLICATION)).toBe('generic');
  });
});

describe('isRetryableProfileLoad', () => {
  it('offers a retry for no reply, a bad body and a server failure', () => {
    expect(isRetryableProfileLoad(new TypeError('Network request failed'))).toBe(true);
    expect(isRetryableProfileLoad(new SyntaxError('Unexpected token <'))).toBe(true);
    expect(isRetryableProfileLoad({ status: 500 })).toBe(true);
    expect(isRetryableProfileLoad({ status: 503 })).toBe(true);
    expect(isRetryableProfileLoad({ status: 408 })).toBe(true);
    expect(isRetryableProfileLoad({ status: 429 })).toBe(true);
  });

  it('offers no retry for an answer that will not change', () => {
    expect(isRetryableProfileLoad({ status: 404 })).toBe(false);
    expect(isRetryableProfileLoad({ status: 403 })).toBe(false);
    expect(isRetryableProfileLoad({ status: 400 })).toBe(false);
    expect(isRetryableProfileLoad({ status: 401 })).toBe(false);
  });
});
