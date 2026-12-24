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

  // Arabic, right to left: a tap in the field put the caret before "+20", so
  // typing 1 gave "1+20 " — read as 120, and 1000000001 ended as 00000000120.
  it('removes "+20" wherever it is, keeping a digit typed before it', () => {
    expect(stripPhonePrefix('1+20 ')).toBe('1');
    expect(stripPhonePrefix(`1${PHONE_DISPLAY_PREFIX}000000001`)).toBe('1000000001');
    expect(stripPhonePrefix(`10${PHONE_DISPLAY_PREFIX}00000001`)).toBe('1000000001');
    expect(stripPhonePrefix('+20 10000+20 00001')).toBe('1000000001');
  });

  it('types 1000000001 into the field as 1000000001, whatever the caret did', () => {
    // Each keystroke: the field shows "+20 " + digits, and one digit lands
    // either before the prefix (the old Arabic case) or at the end.
    const typed = '1000000001';
    let digits = '';
    typed.split('').forEach((d, i) => {
      const shown = PHONE_DISPLAY_PREFIX + digits;
      digits = stripPhonePrefix(i === 0 ? d + shown : shown + d);
    });
    expect(digits).toBe('1000000001');
    expect(phoneInputToE164(digits)).toBe('+201000000001');
  });

  it('ignores direction marks a right-to-left field adds', () => {
    expect(stripPhonePrefix('\u200f+20 \u200e1012345678')).toBe('1012345678');
    expect(stripPhonePrefix('\u2067+20 1012345678\u2069')).toBe('1012345678');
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
