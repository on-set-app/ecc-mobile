import { TALENT_PROFILE_PATHNAME, talentProfileHref } from './talent-profile-route';

describe('talentProfileHref', () => {
  it('routes to the talent profile screen with the TalentProfile id only', () => {
    expect(talentProfileHref('tp-1')).toEqual({
      pathname: '/profiles/talent/[id]',
      params: { id: 'tp-1' },
    });
    expect(TALENT_PROFILE_PATHNAME).toBe('/profiles/talent/[id]');
  });

  it('carries no entry-point tag: the server code decides what a 404 says', () => {
    expect(Object.keys(talentProfileHref('tp-2').params)).toEqual(['id']);
  });
});
