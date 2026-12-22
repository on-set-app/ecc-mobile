import { useEffect, useState } from 'react';

import { codeSendAllowedAt, noteCodeSent, resendSecondsLeft } from '@/src/lib/resend-cooldown';

// =============================================================================
// The countdown behind "Send a new code" for one code (`key`, from
// CODE_SEND_KEYS in src/lib/resend-cooldown.ts): it starts from the last send
// on any screen, `start()` after each send (or with the server's wait), and
// `secondsLeft` ticks to 0 once a second.
// =============================================================================

const TICK_MS = 1000;

export function useResendCooldown(key: string) {
  const [allowedAt, setAllowedAt] = useState(() => codeSendAllowedAt(key));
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
    setAllowedAt(noteCodeSent(key, sentAt, seconds));
    setNow(sentAt);
  };

  return { secondsLeft, start };
}
