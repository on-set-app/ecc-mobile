import {
  PHONE_COUNTRY_CODE,
  phoneDigitsFromInput,
  phoneInputToE164,
  spokenPhone,
  telLink,
} from './phone-input';

describe('phoneDigitsFromInput', () => {
  it('keeps the digits typed; "+20" is the box, not the text', () => {
    expect(PHONE_COUNTRY_CODE).toBe('+20');
    expect(phoneDigitsFromInput('1012345678')).toBe('1012345678');
    expect(phoneDigitsFromInput('01012345678')).toBe('01012345678');
  });

  // The Arabic bug: "+20 " was in the text and a digit could land inside it
  // ("+120 "), so 1000000713 came out as 00000071120. The field now holds the
  // digits only, so each keystroke just adds a digit.
  it('types 1000000713 as 1000000713, keystroke by keystroke', () => {
    let digits = '';
    for (const d of '1000000713') digits = phoneDigitsFromInput(digits + d);
    expect(digits).toBe('1000000713');
    expect(phoneInputToE164(digits)).toBe('+201000000713');
  });

  it.each([
    ['+201012345678', '1012345678'],
    ['+20 10 1234 5678', '1012345678'],
    ['+ 20 1012345678', '1012345678'],
    ['00201012345678', '1012345678'],
    ['0020 10 1234 5678', '1012345678'],
    ['201012345678', '1012345678'],
    ['010-1234-5678', '01012345678'],
  ])('takes a pasted or autofilled %j as %j', (pasted, digits) => {
    expect(phoneDigitsFromInput(pasted)).toBe(digits);
    expect(phoneInputToE164(phoneDigitsFromInput(pasted))).toBe('+201012345678');
  });

  it('keeps a number that only starts with 20 as typed', () => {
    expect(phoneDigitsFromInput('2012')).toBe('2012');
  });

  it('accepts Arabic-Indic digits and ignores direction marks', () => {
    expect(phoneDigitsFromInput('١٠١٢٣٤٥٦٧٨')).toBe('1012345678');
    expect(phoneDigitsFromInput('\u200f+20\u200e 1012345678')).toBe('1012345678');
  });

  it('caps at eleven digits', () => {
    expect(phoneDigitsFromInput('0101234567899')).toBe('01012345678');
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
