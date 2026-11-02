import { EgyptPhone, toEgyptE164 } from './phone';

// Mirrors the backend's src/shared/dto/phone.spec.ts.
const E164 = '+201012345678';

describe('toEgyptE164', () => {
  it.each([
    '01012345678',
    '1012345678',
    '+201012345678',
    '201012345678',
    '00201012345678',
    '010 1234 5678',
    '010-1234-5678',
    '٠١٠١٢٣٤٥٦٧٨',
    '۰۱۰۱۲۳۴۵۶۷۸',
    ' 01012345678 ',
  ])('normalises %j', (raw) => {
    expect(toEgyptE164(raw)).toBe(E164);
  });

  it.each(['', '0101234567', '01312345678', '+441012345678', 'abc'])('refuses %j', (raw) => {
    expect(toEgyptE164(raw)).toBeNull();
  });
});

describe('EgyptPhone', () => {
  it('outputs E.164', () => {
    expect(EgyptPhone.parse('٠١٠ ١٢٣٤ ٥٦٧٨')).toBe(E164);
  });

  it('refuses an invalid number', () => {
    expect(EgyptPhone.safeParse('12345').success).toBe(false);
  });
});
