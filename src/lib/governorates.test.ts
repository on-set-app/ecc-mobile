import { isEgyptGovernorate } from './governorates';

describe('isEgyptGovernorate', () => {
  it('accepts a taxonomy key exactly as the API stores it', () => {
    expect(isEgyptGovernorate('Cairo')).toBe(true);
    expect(isEgyptGovernorate('Kafr El Sheikh')).toBe(true);
  });

  it('rejects a display label, a localised name, or the wrong case', () => {
    // These are the shapes a legacy row or a hand-rolled client can hold;
    // re-submitting one would be a 400 the producer never asked for.
    expect(isEgyptGovernorate('CAIRO')).toBe(false);
    expect(isEgyptGovernorate('القاهرة')).toBe(false);
    expect(isEgyptGovernorate('Cairo, Cairo')).toBe(false);
  });

  it('rejects non-strings and empties', () => {
    expect(isEgyptGovernorate('')).toBe(false);
    expect(isEgyptGovernorate(null)).toBe(false);
    expect(isEgyptGovernorate(undefined)).toBe(false);
    expect(isEgyptGovernorate(7)).toBe(false);
  });
});
