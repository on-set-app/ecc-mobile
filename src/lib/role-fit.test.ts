import { isMinorApplicant, roleFitMismatches, talentFactsOf } from './role-fit';

describe('isMinorApplicant', () => {
  it('trusts the server-computed flag', () => {
    expect(isMinorApplicant({ isMinor: true, ageYears: 30 })).toBe(true);
  });

  it('falls back to the age the row itself shows (P-27)', () => {
    // The exact row from the report: a talent rendered "Female · 16" in an
    // 18–54 role's inbox, with isMinor false and no badge.
    expect(isMinorApplicant({ isMinor: false, ageYears: 16 })).toBe(true);
    expect(isMinorApplicant({ ageYears: 17 })).toBe(true);
  });

  it('leaves adults alone', () => {
    expect(isMinorApplicant({ isMinor: false, ageYears: 18 })).toBe(false);
    expect(isMinorApplicant({ isMinor: false, ageYears: 54 })).toBe(false);
  });

  it('says nothing when there is nothing to go on', () => {
    expect(isMinorApplicant({ isMinor: false, ageYears: null })).toBe(false);
    expect(isMinorApplicant({})).toBe(false);
  });
});

describe('roleFitMismatches', () => {
  const open = { gender: null, ageMin: null, ageMax: null };

  it('says nothing when the role asked for nothing', () => {
    expect(roleFitMismatches({ gender: 'FEMALE', age: 31 }, open)).toEqual([]);
  });

  it('names a gender the role wrote and the talent is not (T-20)', () => {
    expect(
      roleFitMismatches({ gender: 'FEMALE', age: 31 }, { ...open, gender: 'MALE' }),
    ).toEqual([{ kind: 'gender', required: 'MALE' }]);
  });

  it('says nothing about gender when the talent\'s own is unknown', () => {
    // No read available to this client carries the talent's gender; a
    // warning invented from a null would be a guess about a person.
    expect(roleFitMismatches({ gender: null, age: 31 }, { ...open, gender: 'MALE' })).toEqual(
      [],
    );
  });

  it('names an age range the talent is outside of, at either end', () => {
    expect(
      roleFitMismatches({ gender: null, age: 19 }, { ...open, ageMin: 25, ageMax: 40 }),
    ).toEqual([{ kind: 'ageBelow', bound: 25, age: 19 }]);
    expect(
      roleFitMismatches({ gender: null, age: 52 }, { ...open, ageMin: 25, ageMax: 40 }),
    ).toEqual([{ kind: 'ageAbove', bound: 40, age: 52 }]);
  });

  it('treats the bounds as inclusive', () => {
    expect(
      roleFitMismatches({ gender: null, age: 25 }, { ...open, ageMin: 25, ageMax: 40 }),
    ).toEqual([]);
    expect(
      roleFitMismatches({ gender: null, age: 40 }, { ...open, ageMin: 25, ageMax: 40 }),
    ).toEqual([]);
  });

  it('says nothing about age when the talent has none on file', () => {
    expect(
      roleFitMismatches({ gender: null, age: null }, { ...open, ageMin: 25, ageMax: 40 }),
    ).toEqual([]);
  });

  it('reports both axes at once', () => {
    expect(
      roleFitMismatches(
        { gender: 'FEMALE', age: 19 },
        { gender: 'MALE', ageMin: 25, ageMax: 40 },
      ),
    ).toEqual([
      { kind: 'gender', required: 'MALE' },
      { kind: 'ageBelow', bound: 25, age: 19 },
    ]);
  });
});

describe('talentFactsOf', () => {
  const role = { gender: 'MALE', ageMin: null, ageMax: null };

  it("warns on a gender mismatch once the talent's own gender is known", () => {
    const facts = talentFactsOf({ gender: 'FEMALE', age: 30 });
    expect(roleFitMismatches(facts, role)).toEqual([{ kind: 'gender', required: 'MALE' }]);
  });

  it('stays silent when the server does not send the gender', () => {
    expect(roleFitMismatches(talentFactsOf({ age: 30 }), role)).toEqual([]);
  });
});
