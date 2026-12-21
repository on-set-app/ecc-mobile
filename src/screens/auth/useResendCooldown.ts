import { useEffect, useState } from 'react';

import { resendAllowedAt, resendSecondsLeft } from '@/src/lib/resend-cooldown';

// =============================================================================
// The countdown behind "Send a new code" (src/lib/resend-cooldown.ts):
// `start()` after each send (or with the server's retryAfterSeconds), and
// `secondsLeft` ticks to 0 once a second.
// =============================================================================

const TICK_MS = 1000;

export function useResendCooldown(startedNow: boolean) {
  const [allowedAt, setAllowedAt] = useState(() => (startedNow ? resendAllowedAt(Date.now()) : 0));
  const [now, setNow] = useState(() => Date.now());
  const secondsLeft = resendSecondsLeft(allowedAt, now);
  const waiting = secondsLeft > 0;

  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, [waiting]);

  const start = (seconds?: number) => {
    const sentAt = Date.now();
    setAllowedAt(resendAllowedAt(sentAt, seconds));
    setNow(sentAt);
  };

  return { secondsLeft, start };
}
