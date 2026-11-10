import { TRUST_COMPLETENESS_MIN, trustChecks, trustChecksDone } from './trust-checks';

describe('trustChecks', () => {
  test('lists the four checks in a fixed order, phone never among them', () => {
    const checks = trustChecks({ verifiedCount: 1, completeness: 10, idVerifiedAt: null });
    expect(checks.map((c) => c.key)).toEqual(['email', 'profile', 'age', 'id']);
  });

  test('an adult with a complete profile and no ID is 3 of 4', () => {
    const checks = trustChecks({ verifiedCount: 3, completeness: 96, idVerifiedAt: null });
    expect(checks.map((c) => c.done)).toEqual([true, true, true, false]);
    expect(trustChecksDone(checks)).toBe(3);
  });

  test('the ID check carries its date', () => {
    const at = '2026-10-12T09:00:00.000Z';
    const checks = trustChecks({ verifiedCount: 4, completeness: 100, idVerifiedAt: at });
    expect(checks.find((c) => c.key === 'id')).toEqual({ key: 'id', done: true, doneAt: at });
    expect(trustChecksDone(checks)).toBe(4);
  });

  test('profile slot uses the backend bar, inclusive', () => {
    const at = trustChecks({ verifiedCount: 3, completeness: TRUST_COMPLETENESS_MIN, idVerifiedAt: null });
    const below = trustChecks({ verifiedCount: 2, completeness: TRUST_COMPLETENESS_MIN - 1, idVerifiedAt: null });
    expect(at[1].done).toBe(true);
    expect(below[1].done).toBe(false);
  });

  test('a minor without approved consent leaves the age slot open', () => {
    // email + profile only: the server counted 2, so age is not done.
    const checks = trustChecks({ verifiedCount: 2, completeness: 90, idVerifiedAt: null });
    expect(checks.find((c) => c.key === 'age')?.done).toBe(false);
    expect(trustChecksDone(checks)).toBe(2);
  });

  test('ticks always equal verifiedCount for every consistent combination', () => {
    for (const completeness of [0, 50, 80, 100]) {
      for (const id of [null, '2026-01-01T00:00:00Z']) {
        for (const adult of [false, true]) {
          const count = 1 + (completeness >= 80 ? 1 : 0) + (id ? 1 : 0) + (adult ? 1 : 0);
          const checks = trustChecks({ verifiedCount: count, completeness, idVerifiedAt: id });
          expect(trustChecksDone(checks)).toBe(count);
        }
      }
    }
  });

  test('clamps an out-of-range count instead of inventing checks', () => {
    const checks = trustChecks({ verifiedCount: 9, completeness: 0, idVerifiedAt: null });
    expect(trustChecksDone(checks)).toBe(2);
  });
});
