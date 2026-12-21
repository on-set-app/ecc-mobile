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
