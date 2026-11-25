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
