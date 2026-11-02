import { adultRoleAgeBelowFloor } from './role-age-rule';

describe('adultRoleAgeBelowFloor', () => {
  it('refuses an ADULT role reaching below 18', () => {
    expect(adultRoleAgeBelowFloor('ADULT', 12, 16)).toBe(true);
    expect(adultRoleAgeBelowFloor('ADULT', 17, 30)).toBe(true);
    expect(adultRoleAgeBelowFloor('ADULT', undefined, 16)).toBe(true);
  });

  it('allows 18 and over, and open bounds', () => {
    expect(adultRoleAgeBelowFloor('ADULT', 18, 30)).toBe(false);
    expect(adultRoleAgeBelowFloor('ADULT', undefined, undefined)).toBe(false);
  });

  it('does not apply when the age group is not ADULT', () => {
    expect(adultRoleAgeBelowFloor(null, 12, 16)).toBe(false);
  });
});
