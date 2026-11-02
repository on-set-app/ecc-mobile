import { extractOtpCode, maskEmail } from './otp-code';

describe('extractOtpCode', () => {
  it.each([
    ['123456', '123456'],
    ['Your ON-SET sign-in code: 482913', '482913'],
    ['رمز الدخول إلى ON-SET: ٤٨٢٩١٣', '482913'],
    [' 482 913 ', '482913'],
    ['12345678', '123456'],
  ])('reads %j as %j', (raw, code) => {
    expect(extractOtpCode(raw)).toBe(code);
  });

  it('returns the partial digits when fewer than six are present', () => {
    expect(extractOtpCode('12a')).toBe('12');
  });
});

describe('maskEmail', () => {
  it('keeps enough to recognise the address', () => {
    expect(maskEmail('james@demo.on-set.app')).toBe('ja•••@demo.on-set.app');
  });

  it('does not reveal more than the first character of a short local part', () => {
    expect(maskEmail('jo@x.co')).toBe('j•••@x.co');
  });

  it('returns an empty string for a missing address', () => {
    expect(maskEmail(undefined)).toBe('');
  });
});
