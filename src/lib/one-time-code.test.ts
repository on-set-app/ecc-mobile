import { OneTimeCodeInput } from '../shared/dto/auth';

import {
  isCompleteOneTimeCode,
  normalizeOneTimeCode,
  oneTimeCodeFieldValue,
  oneTimeCodeIssueKey,
} from './one-time-code';

describe('normalising a 6-digit code before it is sent', () => {
  it.each([
    ['123456', '123456'],
    [' 123456 ', '123456'],
    ['123 456', '123456'],
    ['123-456', '123456'],
    ['١٢٣٤٥٦', '123456'],
    ['١٢٣ ٤٥٦', '123456'],
    ['۱۲۳۴۵۶', '123456'],
    ['12\u00a034\u202f56', '123456'],
  ])('%j → %j', (raw, sent) => {
    expect(normalizeOneTimeCode(raw)).toBe(sent);
    expect(OneTimeCodeInput.safeParse(normalizeOneTimeCode(raw)).success).toBe(true);
  });

  it('knows a complete code only at six digits', () => {
    expect(isCompleteOneTimeCode('١٢٣٤٥٦')).toBe(true);
    expect(isCompleteOneTimeCode('12345')).toBe(false);
    expect(isCompleteOneTimeCode('1234567')).toBe(false);
    expect(isCompleteOneTimeCode('12345a')).toBe(false);
  });
});

describe('the code field while typing', () => {
  it('keeps digits of any script, drops the rest, stops at six', () => {
    expect(oneTimeCodeFieldValue('12 34-56')).toBe('123456');
    expect(oneTimeCodeFieldValue('١٢٣ ٤٥٦')).toBe('١٢٣٤٥٦');
    expect(oneTimeCodeFieldValue('Your code: 987654.')).toBe('987654');
    expect(oneTimeCodeFieldValue('12345678')).toBe('123456');
  });

  it('says what is missing before sending', () => {
    expect(oneTimeCodeIssueKey('')).toBe('auth.code.errors.required');
    expect(oneTimeCodeIssueKey('123')).toBe('auth.code.errors.incomplete');
    expect(oneTimeCodeIssueKey('١٢٣٤٥٦')).toBeNull();
  });
});
