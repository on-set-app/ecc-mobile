import { numericInput } from './numeric-input';

describe('numericInput', () => {
  it('keeps Western digits and drops everything else', () => {
    expect(numericInput('1a7-5 cm')).toBe('175');
  });

  it('reads Arabic-Indic digits from an Arabic keyboard as Western ones', () => {
    expect(numericInput('١٧٥')).toBe('175');
  });

  it('reads Persian digits too', () => {
    expect(numericInput('۱۸۰')).toBe('180');
  });

  it('handles a mix of digit systems in one string', () => {
    expect(numericInput('1٧5')).toBe('175');
  });

  it('caps the length after converting, so three Arabic digits stay three', () => {
    expect(numericInput('١٧٥٩', 3)).toBe('175');
    expect(numericInput('2026', 4)).toBe('2026');
  });

  it('returns an empty string for no digits', () => {
    expect(numericInput('')).toBe('');
    expect(numericInput('abc')).toBe('');
  });
});
