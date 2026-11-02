import { roleAgeBelowFloor } from './role-age-rule';

describe('roleAgeBelowFloor', () => {
  it('refuses any bound below 18', () => {
    expect(roleAgeBelowFloor(12, 16)).toBe(true);
    expect(roleAgeBelowFloor(17, 30)).toBe(true);
    expect(roleAgeBelowFloor(undefined, 16)).toBe(true);
    expect(roleAgeBelowFloor(0, undefined)).toBe(true);
  });

  it('allows 18 and over, and open bounds', () => {
    expect(roleAgeBelowFloor(18, 30)).toBe(false);
    expect(roleAgeBelowFloor(18, 18)).toBe(false);
    expect(roleAgeBelowFloor(undefined, undefined)).toBe(false);
  });
});
