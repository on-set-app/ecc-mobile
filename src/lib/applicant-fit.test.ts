import { applicantFit, fitLineKeys, fitsKey } from './applicant-fit';

const role = { ageMin: 20, ageMax: 30, heightMinCm: 170, heightMaxCm: 190, weightMinKg: null, weightMaxKg: null };

describe('the role-fit line', () => {
  it('names what fits: "Age and height fit the role"', () => {
    const fit = applicantFit({ ageYears: 26, ageShown: true, heightCm: 181, weightKg: 74 }, role);
    expect(fit).toEqual({ fits: ['age', 'height'], outside: [] });
    expect(fitLineKeys(fit)).toEqual(['applications.fit.fits_ageHeight']);
  });

  it('names a measure outside the range, after what fits', () => {
    const fit = applicantFit({ ageYears: 34, ageShown: true, heightCm: 181, weightKg: null }, role);
    expect(fitLineKeys(fit)).toEqual(['applications.fit.fits_height', 'applications.fit.outside_age']);
  });

  it('says nothing when nothing is known', () => {
    expect(applicantFit({ ageYears: null, ageShown: true, heightCm: null, weightKg: null }, role)).toBeNull();
    expect(fitLineKeys(null)).toEqual([]);
    // No ranges on the role: nothing to say either.
    const open = { ageMin: null, ageMax: null };
    expect(applicantFit({ ageYears: 26, ageShown: true, heightCm: 181, weightKg: 74 }, open)).toBeNull();
  });

  it('leaves out a measure the talent has not given (a gap is not a miss)', () => {
    const fit = applicantFit({ ageYears: 26, ageShown: true, heightCm: null, weightKg: null }, role);
    expect(fit).toEqual({ fits: ['age'], outside: [] });
  });

  it('never uses a hidden age, inside or outside the range', () => {
    // The application still carries a number, but the profile hides the age.
    for (const ageYears of [26, 45, 12]) {
      const fit = applicantFit({ ageYears, ageShown: false, heightCm: 181, weightKg: null }, role);
      expect(fit).toEqual({ fits: ['height'], outside: [] });
      expect(fitLineKeys(fit).some((key) => key.includes('age') && !key.includes('Height'))).toBe(false);
    }
    // The server left the age out (hidden, or a minor's): unknown.
    expect(applicantFit({ ageYears: null, ageShown: true, heightCm: null, weightKg: null }, role)).toBeNull();
  });

  it('has one key per combination', () => {
    expect(fitsKey(['age', 'height', 'weight'])).toBe('applications.fit.fitsAll');
    expect(fitsKey(['age', 'weight'])).toBe('applications.fit.fits_ageWeight');
    expect(fitsKey(['height', 'weight'])).toBe('applications.fit.fits_heightWeight');
    expect(fitsKey(['weight'])).toBe('applications.fit.fits_weight');
    expect(fitsKey([])).toBeNull();
  });
});
