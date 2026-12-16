import { SkillsDetailedInput, TALENT_SKILLS_DETAILED_MAX } from './talent';

// Production round 3 (decision 4): the taxonomy is admin-managed, so the
// shared DTO checks shape only; the server validates picks against the live
// taxonomy. A skill the admin added after this build shipped must pass here.
describe('SkillsDetailedInput', () => {
  it('accepts skills this build does not know, with or without a level', () => {
    const parsed = SkillsDetailedInput.safeParse([
      { skill: 'سباحة', level: 'احترافي' },
      { skill: 'مهارة أضافها الأدمن', level: 'متقدم' },
      { skill: 'رقص' },
    ]);
    expect(parsed.success).toBe(true);
  });

  it('accepts a null level (clears a stored level, SET3 §2.2)', () => {
    const parsed = SkillsDetailedInput.safeParse([
      { skill: 'سواقة عربية', level: null },
      { skill: 'نجارة', level: 'مؤهل' },
    ]);
    expect(parsed.success).toBe(true);
    expect(parsed.data?.[0]).toEqual({ skill: 'سواقة عربية', level: null });
  });

  it('still rejects a blank level string', () => {
    expect(SkillsDetailedInput.safeParse([{ skill: 'رقص', level: ' ' }]).success).toBe(false);
  });

  it('rejects duplicate skills', () => {
    const parsed = SkillsDetailedInput.safeParse([{ skill: 'سباحة' }, { skill: 'سباحة' }]);
    expect(parsed.success).toBe(false);
  });

  it('caps the list', () => {
    const picks = Array.from({ length: TALENT_SKILLS_DETAILED_MAX + 1 }, (_, i) => ({
      skill: `skill ${i}`,
    }));
    expect(SkillsDetailedInput.safeParse(picks).success).toBe(false);
    expect(SkillsDetailedInput.safeParse(picks.slice(1)).success).toBe(true);
  });

  it('still rejects blank values', () => {
    expect(SkillsDetailedInput.safeParse([{ skill: '  ' }]).success).toBe(false);
  });
});
