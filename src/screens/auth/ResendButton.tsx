import { useTranslation } from 'react-i18next';

import { Button, Stack } from '@/src/design/components';
import { resendButtonCopy } from '@/src/lib/resend-cooldown';

// =============================================================================
// "Send a new code" under a 6-digit code field (B1: Reset password, Verify
// email), with the app's own resend countdown (src/lib/resend-cooldown.ts).
// =============================================================================

/**
 * "Send a new code", or "Send a new code in 24 s" (in minutes for a long
 * wait) while the countdown runs (disabled, so it is read as such). `emphasized`: the code was refused,
 * and a new one is the way on.
 */
export function ResendButton({
  secondsLeft,
  busy,
  emphasized = false,
  onPress,
}: {
  secondsLeft: number;
  busy: boolean;
  emphasized?: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const waiting = secondsLeft > 0;
  const wait = resendButtonCopy(secondsLeft);
  return (
    <Stack style={{ alignItems: 'flex-start' }}>
      <Button
        label={waiting ? t(wait.key, wait.params) : t('auth.code.resend')}
        variant={emphasized ? 'tinted' : 'ghost'}
        size="sm"
        loading={busy}
        disabled={waiting || busy}
        onPress={onPress}
      />
    </Stack>
  );
}
