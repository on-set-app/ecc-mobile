import {
  isRetryableProfileLoad,
  PROFILE_LOAD_ERROR_CODES,
  profileLoadErrorKind,
  profileLoadErrorView,
} from './profile-load-error';
import { CREATE_PROJECT_ROUTE } from './producer-onboarding-flow';
import { VERIFY_PRODUCER_ROUTE } from './verification-routes';

const codes = PROFILE_LOAD_ERROR_CODES;

describe('PROFILE_LOAD_ERROR_CODES', () => {
  it('mirrors the backend codes byte for byte', () => {
    expect(codes).toEqual({
      ProducerNotVerified: 'PRODUCER_NOT_VERIFIED',
      ProducerNotApprovedForSearch: 'PRODUCER_NOT_APPROVED_FOR_SEARCH',
      TalentProfileUnavailable: 'TALENT_PROFILE_UNAVAILABLE',
    });
  });
});

describe('profileLoadErrorKind (ecc-backend #33)', () => {
  it('reads 403 PRODUCER_NOT_VERIFIED as verify', () => {
    expect(profileLoadErrorKind({ status: 403, code: codes.ProducerNotVerified })).toBe(
      'notVerified',
    );
  });

  it('reads 403 PRODUCER_NOT_APPROVED_FOR_SEARCH as the search lock, its own kind', () => {
    expect(profileLoadErrorKind({ status: 403, code: codes.ProducerNotApprovedForSearch })).toBe(
      'searchLocked',
    );
  });

  // Owner's phone test 2026-12-17: an existing talent read "doesn't exist".
  it('reads 404 TALENT_PROFILE_UNAVAILABLE as unavailable, never not found', () => {
    expect(profileLoadErrorKind({ status: 404, code: codes.TalentProfileUnavailable })).toBe(
      'unavailable',
    );
  });

  it('reads a plain 404 NOT_FOUND, or a 404 with no code, as not found', () => {
    expect(profileLoadErrorKind({ status: 404, code: 'NOT_FOUND' })).toBe('notFound');
    expect(profileLoadErrorKind({ status: 404 })).toBe('notFound');
  });

  it('reads a moderation hide and any other 403 as unavailable', () => {
    expect(profileLoadErrorKind({ status: 404, code: 'CONTENT_HIDDEN_BY_MODERATION' })).toBe(
      'unavailable',
    );
    expect(profileLoadErrorKind({ status: 403 })).toBe('unavailable');
    expect(profileLoadErrorKind({ status: 403, code: 'SOMETHING_ELSE' })).toBe('unavailable');
  });

  it('never reads a server or auth failure as not found', () => {
    expect(profileLoadErrorKind({ status: 500 })).toBe('generic');
    expect(profileLoadErrorKind({ status: 502 })).toBe('generic');
    expect(profileLoadErrorKind({ status: 401 })).toBe('generic');
  });
});

describe('profileLoadErrorView', () => {
  it('sends an unverified producer to verify', () => {
    expect(profileLoadErrorView('notVerified')).toEqual({
      titleKey: null,
      messageKey: 'profile.errors.talentLoad.notVerified',
      cta: { labelKey: 'projects.verifyBanner.cta', route: VERIFY_PRODUCER_ROUTE },
    });
  });

  it('answers the search lock with Discover copy and Create a project, not verify', () => {
    const view = profileLoadErrorView('searchLocked');
    expect(view).toEqual({
      titleKey: 'discover.locked.title',
      messageKey: 'discover.locked.body',
      cta: { labelKey: 'discover.locked.cta', route: CREATE_PROJECT_ROUTE },
    });
    expect(view.cta?.route).toBe('/projects/new');
    expect(view.cta?.route).not.toBe(VERIFY_PRODUCER_ROUTE);
  });

  it('gives unavailable and not found their own lines and no action', () => {
    expect(profileLoadErrorView('unavailable')).toEqual({
      titleKey: null,
      messageKey: 'profile.errors.talentLoad.unavailable',
      cta: null,
    });
    expect(profileLoadErrorView('notFound')).toEqual({
      titleKey: null,
      messageKey: 'profile.errors.talentLoad.notFound',
      cta: null,
    });
  });

  it('leaves the generic line to apiErrorCopy', () => {
    expect(profileLoadErrorView('generic')).toEqual({ titleKey: null, messageKey: null, cta: null });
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
