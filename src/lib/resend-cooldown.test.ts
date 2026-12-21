import { RESEND_COOLDOWN_SECONDS, resendAllowedAt, resendSecondsLeft } from './resend-cooldown';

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
