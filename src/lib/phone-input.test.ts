import { PHONE_DISPLAY_PREFIX, phoneInputToE164, stripPhonePrefix } from './phone-input';

describe('stripPhonePrefix', () => {
  it('keeps only the digits typed after the "+20 " prefix', () => {
    expect(stripPhonePrefix(`${PHONE_DISPLAY_PREFIX}1012345678`)).toBe('1012345678');
  });

  it('tolerates the user deleting into the prefix', () => {
    expect(stripPhonePrefix('+201012345678')).toBe('1012345678');
    expect(stripPhonePrefix('+2 1012')).toBe('21012');
  });

  it('accepts Arabic-Indic digits', () => {
    expect(stripPhonePrefix(`${PHONE_DISPLAY_PREFIX}١٠١٢٣٤٥٦٧٨`)).toBe('1012345678');
  });

  it('caps at eleven digits', () => {
    expect(stripPhonePrefix('0101234567899')).toBe('01012345678');
  });
});

describe('phoneInputToE164', () => {
  it.each([
    ['1012345678', '+201012345678'],
    ['01012345678', '+201012345678'],
  ])('normalises %j', (raw, e164) => {
    expect(phoneInputToE164(raw)).toBe(e164);
  });

  it('is null for an incomplete or foreign number', () => {
    expect(phoneInputToE164('10123')).toBeNull();
    expect(phoneInputToE164('')).toBeNull();
  });
});
