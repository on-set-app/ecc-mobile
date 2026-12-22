import ar from '../i18n/locales/ar.json';
import en from '../i18n/locales/en.json';

import {
  CODE_SEND_KEYS,
  RESEND_COOLDOWN_SECONDS,
  codeSendAllowedAt,
  noteCodeSent,
  resendAllowedAt,
  resendSecondsLeft,
  resendButtonCopy,
  resetCodeSendCooldownsForTests,
  waitCopy,
} from './resend-cooldown';

describe('the resend countdown', () => {
  it('waits the server cooldown, 30 s, after a send', () => {
    expect(RESEND_COOLDOWN_SECONDS).toBe(30);
    const allowedAt = resendAllowedAt(1_000);
    expect(resendSecondsLeft(allowedAt, 1_000)).toBe(30);
    expect(resendSecondsLeft(allowedAt, 1_001)).toBe(30);
    expect(resendSecondsLeft(allowedAt, 30_000)).toBe(1);
    expect(resendSecondsLeft(allowedAt, 31_000)).toBe(0);
    expect(resendSecondsLeft(allowedAt, 99_000)).toBe(0);
  });

  it("takes the server's retryAfterSeconds when it gives one", () => {
    expect(resendSecondsLeft(resendAllowedAt(0, 12), 0)).toBe(12);
    expect(resendSecondsLeft(resendAllowedAt(0, -5), 0)).toBe(0);
  });
});

describe('the countdown kept per code', () => {
  beforeEach(() => resetCodeSendCooldownsForTests());

  it('is shared by everything that sends the same code', () => {
    const key = CODE_SEND_KEYS.reset('mona@example.com');
    expect(codeSendAllowedAt(key)).toBe(0);
    noteCodeSent(key, 1_000);
    expect(resendSecondsLeft(codeSendAllowedAt(key), 1_000)).toBe(30);
    expect(codeSendAllowedAt(CODE_SEND_KEYS.reset('omar@example.com'))).toBe(0);
  });

  it("takes the server's wait", () => {
    const key = CODE_SEND_KEYS.verifyEmail('u1');
    noteCodeSent(key, 0, 600);
    expect(resendSecondsLeft(codeSendAllowedAt(key), 0)).toBe(600);
  });
});

describe('the wait line', () => {
  it('says seconds under two minutes, else whole minutes', () => {
    expect(waitCopy(45)).toEqual({ key: 'auth.code.waitSeconds', params: { seconds: 45 } });
    expect(waitCopy(119.2)).toEqual({ key: 'auth.code.waitSeconds', params: { seconds: 120 } });
    expect(waitCopy(120)).toEqual({ key: 'auth.code.waitMinutes', params: { minutes: 2 } });
    expect(waitCopy(601)).toEqual({ key: 'auth.code.waitMinutes', params: { minutes: 11 } });
  });

  it('has copy in both languages', () => {
    for (const key of ['waitSeconds', 'waitMinutes'] as const) {
      expect(typeof en.auth.code[key]).toBe('string');
      expect(typeof ar.auth.code[key]).toBe('string');
    }
  });
});

describe('the Send a new code label', () => {
  it('counts seconds under two minutes, then whole minutes', () => {
    expect(resendButtonCopy(24)).toEqual({ key: 'auth.code.resendIn', params: { seconds: 24 } });
    expect(resendButtonCopy(119)).toEqual({ key: 'auth.code.resendIn', params: { seconds: 119 } });
    expect(resendButtonCopy(120)).toEqual({ key: 'auth.code.resendInMinutes', params: { minutes: 2 } });
    expect(resendButtonCopy(3599)).toEqual({ key: 'auth.code.resendInMinutes', params: { minutes: 60 } });
  });

  it('has copy in both languages', () => {
    for (const key of ['resendIn', 'resendInMinutes'] as const) {
      expect(typeof en.auth.code[key]).toBe('string');
      expect(typeof ar.auth.code[key]).toBe('string');
    }
  });
});
