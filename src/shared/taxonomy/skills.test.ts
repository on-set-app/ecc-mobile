import { ALL_SKILL_VALUES, isKnownSkill, LEGACY_DIALECT_SKILL_VALUES, SKILL_GROUPS } from './skills';

// Production round 2 (decisions 12 + 13). The backend's skills.spec.ts holds
// the full contract; this guards the mirror against drifting from it.
describe('skills taxonomy mirror', () => {
  it('orders the groups Performance first, School last', () => {
    expect(SKILL_GROUPS.map((g) => g.id)).toEqual([
      'perform',
      'talk',
      'move',
      'sport',
      'music',
      'drive',
      'work',
      'school',
    ]);
  });

  it('carries the same 108 values as the backend, each once', () => {
    expect(ALL_SKILL_VALUES).toHaveLength(108);
    expect(new Set(ALL_SKILL_VALUES).size).toBe(ALL_SKILL_VALUES.length);
  });

  it('no longer offers dialects as skills', () => {
    for (const value of Object.keys(LEGACY_DIALECT_SKILL_VALUES)) {
      expect(isKnownSkill(value)).toBe(false);
    }
  });
});
