// =============================================================================
// "Send a new code" and its wait (B1). The server keeps a 30 s resend
// cooldown on both codes: the reset send is silent inside it (204, nothing
// sent), the verification send answers 429 OTP_RESEND_COOLDOWN with
// `retryAfterSeconds`. So the app runs its own countdown from each send, and
// takes the server's number when it gives one. Pure: the screens tick it.
// =============================================================================

/** The server's resend cooldown for a 6-digit code. */
export const RESEND_COOLDOWN_SECONDS = 30;

/** When the next send is allowed, for a send made at `sentAt` (ms). */
export function resendAllowedAt(sentAt: number, seconds: number = RESEND_COOLDOWN_SECONDS): number {
  return sentAt + Math.max(0, seconds) * 1000;
}

/** Whole seconds left before `allowedAt`; 0 once a new code may be asked for. */
export function resendSecondsLeft(allowedAt: number, now: number): number {
  return Math.max(0, Math.ceil((allowedAt - now) / 1000));
}

// -----------------------------------------------------------------------------
// Each countdown is kept by what the code is for, outside the screens, so it
// outlives them: Forgot password and Reset password share the reset code's
// (a second Forgot within 30 s goes on without claiming a new code was
// sent), and Verify email does not send again on arrival while its wait
// runs. Memory only: after a restart the server's own cooldown still holds.
// -----------------------------------------------------------------------------

export const CODE_SEND_KEYS = {
  reset: (email: string) => `reset:${email}`,
  verifyEmail: (userId: string) => `verify:${userId}`,
  deleteAccount: (userId: string) => `delete:${userId}`,
} as const;

const allowedAtByKey = new Map<string, number>();

/** A code for `key` was sent at `sentAt` (ms); or the server said to wait `seconds`. */
export function noteCodeSent(key: string, sentAt: number, seconds?: number): number {
  const allowedAt = resendAllowedAt(sentAt, seconds);
  allowedAtByKey.set(key, allowedAt);
  return allowedAt;
}

/** When the next code for `key` may be asked for (ms; 0 when nothing was sent). */
export function codeSendAllowedAt(key: string): number {
  return allowedAtByKey.get(key) ?? 0;
}

export function resetCodeSendCooldownsForTests(): void {
  allowedAtByKey.clear();
}

/**
 * The line for a wait the server set (429 with `retryAfterSeconds`): in
 * seconds under two minutes, else in whole minutes, rounded up.
 */
export function waitCopy(seconds: number): { key: string; params: Record<string, number> } {
  if (seconds < 120) return { key: 'auth.code.waitSeconds', params: { seconds: Math.max(1, Math.ceil(seconds)) } };
  return { key: 'auth.code.waitMinutes', params: { minutes: Math.ceil(seconds / 60) } };
}

/** "Send a new code in 24 s", or in whole minutes once the wait is two minutes or more. */
export function resendButtonCopy(secondsLeft: number): { key: string; params: Record<string, number> } {
  if (secondsLeft < 120) return { key: 'auth.code.resendIn', params: { seconds: secondsLeft } };
  return { key: 'auth.code.resendInMinutes', params: { minutes: Math.ceil(secondsLeft / 60) } };
}
