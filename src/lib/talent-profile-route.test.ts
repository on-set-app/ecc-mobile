import {
  PROFILE_OPENED_FROM,
  readOpenedFrom,
  TALENT_PROFILE_PATHNAME,
  talentProfileHref,
} from './talent-profile-route';

describe('talentProfileHref', () => {
  it('tags the application entry with from=application', () => {
    expect(talentProfileHref('tp-1', PROFILE_OPENED_FROM.APPLICATION)).toEqual({
      pathname: '/profiles/talent/[id]',
      params: { id: 'tp-1', from: 'application' },
    });
  });

  it('tags the Discover entry with from=search', () => {
    expect(talentProfileHref('tp-2', PROFILE_OPENED_FROM.SEARCH).params).toEqual({
      id: 'tp-2',
      from: 'search',
    });
  });

  it('leaves from out when no entry is named', () => {
    const href = talentProfileHref('tp-3');
    expect(href.pathname).toBe(TALENT_PROFILE_PATHNAME);
    expect(href.params).toEqual({ id: 'tp-3' });
    expect('from' in href.params).toBe(false);
  });
});

describe('readOpenedFrom', () => {
  it('reads a known value', () => {
    expect(readOpenedFrom('application')).toBe(PROFILE_OPENED_FROM.APPLICATION);
    expect(readOpenedFrom('search')).toBe(PROFILE_OPENED_FROM.SEARCH);
  });

  it('takes the first value of a repeated param', () => {
    expect(readOpenedFrom(['search', 'application'])).toBe(PROFILE_OPENED_FROM.SEARCH);
    expect(readOpenedFrom(['nope', 'application'])).toBeUndefined();
    expect(readOpenedFrom([])).toBeUndefined();
  });

  it('drops a missing or unknown value', () => {
    expect(readOpenedFrom(undefined)).toBeUndefined();
    expect(readOpenedFrom('')).toBeUndefined();
    expect(readOpenedFrom('notification')).toBeUndefined();
    expect(readOpenedFrom('APPLICATION')).toBeUndefined();
  });
});
