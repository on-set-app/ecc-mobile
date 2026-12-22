import {
  PHONE_DISPLAY_PREFIX,
  phoneInputToE164,
  spokenPhone,
  stripPhonePrefix,
  telLink,
} from './phone-input';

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

describe('telLink', () => {
  it('keeps the plus and the digits, converting Arabic-Indic ones', () => {
    expect(telLink('+20 100 123 4567')).toBe('tel:+201001234567');
    expect(telLink('٠١٠٠١٢٣٤٥٦٧')).toBe('tel:01001234567');
  });
});

describe('spokenPhone', () => {
  it('spaces the digits out', () => {
    expect(spokenPhone('+20 10-12')).toBe('+ 2 0 1 0 1 2');
    expect(spokenPhone('٠١٢')).toBe('0 1 2');
  });
});
