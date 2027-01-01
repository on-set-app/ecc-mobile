import {
  DELETION_FAILURE_KEYS,
  chooseDeletionMethod,
  deletionCodeSendOutcome,
  deletionFailure,
  deletionFlow,
  deletionMethodOrder,
  isAccountRestored,
  isAccountRestoredPartly,
  isDeletionRouteMissing,
  readDeletionMethods,
  readDeletionResult,
  restorableUntilText,
  switchDeletionMethod,
} from './account-deletion';

const FSI = String.fromCharCode(0x2068);
const PDI = String.fromCharCode(0x2069);
const strip = (text: string | null) => (text ?? '').replace(new RegExp(`[${FSI}${PDI}]`, 'g'), '');

describe('readDeletionMethods', () => {
  it('keeps known methods once, in the server order', () => {
    expect(readDeletionMethods({ methods: ['GOOGLE', 'PASSWORD', 'PASSKEY', 'GOOGLE'] })).toEqual([
      'GOOGLE',
      'PASSWORD',
    ]);
    expect(readDeletionMethods({ methods: [] })).toEqual([]);
  });

  it('is null for an answer with no list', () => {
    expect(readDeletionMethods(null)).toBeNull();
    expect(readDeletionMethods({ methods: 'PASSWORD' })).toBeNull();
  });
});

describe('readDeletionResult', () => {
  it('reads both dates, and releaseAt when sent', () => {
    const result = { deletedAt: '2027-01-01T10:00:00.000Z', restorableUntil: '2027-01-31T10:00:00.000Z' };
    expect(readDeletionResult(result)).toEqual({ ...result, releaseAt: null });
    const withRelease = { ...result, releaseAt: '2027-01-08T10:00:00.000Z' };
    expect(readDeletionResult(withRelease)).toEqual(withRelease);
    expect(readDeletionResult({ ...result, releaseAt: 'soon' })).toEqual({ ...result, releaseAt: null });
  });

  it('is null when a date is missing or not a date', () => {
    expect(readDeletionResult({ deletedAt: '2027-01-01T10:00:00.000Z' })).toBeNull();
    expect(readDeletionResult({ deletedAt: 'x', restorableUntil: 'y' })).toBeNull();
    expect(readDeletionResult(undefined)).toBeNull();
  });
});

describe('the older-server fallback', () => {
  it('treats a missing route as an older server', () => {
    expect(isDeletionRouteMissing({ status: 404, code: 'HTTP_404' })).toBe(true);
    // A gateway's HTML page: no code at all.
    expect(isDeletionRouteMissing({ status: 404 })).toBe(true);
    expect(isDeletionRouteMissing({ status: 405 })).toBe(true);
  });

  it('does not fall back for the server’s own answers', () => {
    expect(isDeletionRouteMissing({ status: 404, code: 'NOT_FOUND' })).toBe(false);
    expect(isDeletionRouteMissing({ status: 500 })).toBe(false);
    expect(isDeletionRouteMissing({ status: 403, code: 'ACCOUNT_SUSPENDED' })).toBe(false);
    expect(isDeletionRouteMissing(new TypeError('Network request failed'))).toBe(false);
  });

  it('decides the flow from the read', () => {
    expect(deletionFlow({ ok: true, payload: { methods: ['PASSWORD'] } })).toEqual({
      kind: 'reauth',
      methods: ['PASSWORD'],
    });
    expect(deletionFlow({ ok: false, error: { status: 404, code: 'HTTP_404' } })).toEqual({ kind: 'legacy' });
    expect(deletionFlow({ ok: false, error: { status: 500 } }).kind).toBe('error');
    expect(deletionFlow({ ok: true, payload: {} }).kind).toBe('error');
  });
});

describe('chooseDeletionMethod', () => {
  const ios = { platform: 'ios', apple: true, google: true };
  const android = { platform: 'android', apple: false, google: true };

  it('orders the password first, then the platform’s own provider, then the email code', () => {
    expect(deletionMethodOrder('ios')).toEqual(['PASSWORD', 'APPLE', 'GOOGLE', 'EMAIL_CODE']);
    expect(deletionMethodOrder('android')).toEqual(['PASSWORD', 'GOOGLE', 'APPLE', 'EMAIL_CODE']);
  });

  it('asks for the password when the account has one, offering the rest', () => {
    expect(chooseDeletionMethod(['GOOGLE', 'APPLE', 'PASSWORD'], ios)).toEqual({
      primary: 'PASSWORD',
      others: ['APPLE', 'GOOGLE'],
    });
  });

  it('prefers Apple on iOS and Google on Android', () => {
    expect(chooseDeletionMethod(['GOOGLE', 'APPLE'], ios).primary).toBe('APPLE');
    expect(chooseDeletionMethod(['APPLE', 'GOOGLE'], { ...android, apple: true }).primary).toBe('GOOGLE');
  });

  it('leaves out what this device cannot open', () => {
    expect(chooseDeletionMethod(['APPLE', 'GOOGLE'], android)).toEqual({ primary: 'GOOGLE', others: [] });
    expect(chooseDeletionMethod(['APPLE'], android)).toEqual({ primary: null, others: [] });
    expect(chooseDeletionMethod(['GOOGLE'], { ...ios, google: false })).toEqual({ primary: null, others: [] });
  });

  it('uses the email code for an account with nothing else', () => {
    expect(chooseDeletionMethod(['EMAIL_CODE'], android)).toEqual({ primary: 'EMAIL_CODE', others: [] });
  });

  it('switches to another offered method', () => {
    const choice = chooseDeletionMethod(['PASSWORD', 'APPLE', 'GOOGLE'], ios);
    expect(switchDeletionMethod(choice, 'GOOGLE')).toEqual({ primary: 'GOOGLE', others: ['PASSWORD', 'APPLE'] });
    // Not offered: nothing changes.
    expect(switchDeletionMethod(choice, 'EMAIL_CODE')).toBe(choice);
  });
});

describe('deletionFailure', () => {
  const reauth = { status: 401, code: 'REAUTH_FAILED' };

  it('puts a wrong password or code under its field', () => {
    expect(deletionFailure(reauth, 'PASSWORD')).toEqual({ kind: 'field', key: DELETION_FAILURE_KEYS.passwordWrong });
    expect(deletionFailure(reauth, 'EMAIL_CODE')).toEqual({ kind: 'field', key: DELETION_FAILURE_KEYS.codeWrong });
  });

  it('says a wrong Apple ID or Google account in the message', () => {
    expect(deletionFailure(reauth, 'APPLE')).toEqual({ kind: 'message', key: DELETION_FAILURE_KEYS.appleWrong });
    expect(deletionFailure(reauth, 'GOOGLE')).toEqual({ kind: 'message', key: DELETION_FAILURE_KEYS.googleWrong });
  });

  it('reads the methods again when the one sent went away', () => {
    expect(deletionFailure({ status: 400, code: 'REAUTH_METHOD_UNAVAILABLE' }, 'PASSWORD')).toEqual({
      kind: 'reload',
      key: DELETION_FAILURE_KEYS.methodUnavailable,
    });
  });

  it('keeps the suspended dialog, the rate limit and everything else', () => {
    expect(deletionFailure({ status: 403, code: 'ACCOUNT_SUSPENDED' }, 'PASSWORD')).toEqual({ kind: 'suspended' });
    expect(deletionFailure({ status: 429 }, 'PASSWORD')).toEqual({ kind: 'message', key: DELETION_FAILURE_KEYS.tooMany });
    expect(deletionFailure({ status: 500 }, 'PASSWORD')).toEqual({ kind: 'other' });
    expect(deletionFailure(new TypeError('offline'), 'PASSWORD')).toEqual({ kind: 'other' });
  });
});

describe('deletionCodeSendOutcome', () => {
  it('is sent, a wait the server named, or a failure', () => {
    expect(deletionCodeSendOutcome(null)).toEqual({ kind: 'sent' });
    expect(deletionCodeSendOutcome({ status: 429, params: { retryAfterSeconds: 24.2 } })).toEqual({
      kind: 'wait',
      seconds: 25,
    });
    expect(deletionCodeSendOutcome({ status: 429 })).toEqual({ kind: 'failed' });
    expect(deletionCodeSendOutcome({ status: 500 })).toEqual({ kind: 'failed' });
  });
});

describe('restorableUntilText', () => {
  const until = '2027-01-08T13:36:00.000Z';

  it('writes the weekday, date, year and time in English', () => {
    // The engine's own punctuation (a comma after the weekday, "pm" or "PM") may differ.
    expect(strip(restorableUntilText(until, 'en', 'Africa/Cairo'))).toMatch(/^Friday,? 8 January 2027, 3:36\s[ap]m$/i);
  });

  it('writes Arabic with Latin digits', () => {
    const text = strip(restorableUntilText(until, 'ar', 'Africa/Cairo'));
    expect(text).toContain('8');
    expect(text).toContain('2027');
    expect(text).toContain('3:36');
    expect(text).toContain('يناير');
    expect(text).not.toMatch(/[٠-٩]/);
  });

  it('keeps the date in one isolate, and is null for a bad value', () => {
    const text = restorableUntilText(until, 'ar', 'Africa/Cairo') ?? '';
    expect(text.startsWith(FSI)).toBe(true);
    expect(text.endsWith(PDI)).toBe(true);
    expect(restorableUntilText('soon', 'en')).toBeNull();
  });
});

describe('isAccountRestored', () => {
  it('is true only when the sign-in says so', () => {
    expect(isAccountRestored({ accountRestored: true })).toBe(true);
    expect(isAccountRestored({ accountRestored: false })).toBe(false);
    expect(isAccountRestored({})).toBe(false);
    expect(isAccountRestored(null)).toBe(false);
  });

  it('tells a partial restore apart (after the day-7 step)', () => {
    expect(isAccountRestoredPartly({ accountRestored: true, accountRestoredPartly: true })).toBe(true);
    expect(isAccountRestoredPartly({ accountRestored: true })).toBe(false);
    expect(isAccountRestoredPartly({ accountRestoredPartly: true })).toBe(false);
    expect(isAccountRestoredPartly(null)).toBe(false);
  });
});
