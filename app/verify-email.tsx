import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type ScrollViewInstance } from 'react-native';

import { Button, FormMessage, Stack, Text } from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useFormErrors } from '@/src/design/use-form-errors';
import { getMe, sendEmailVerification, verifyEmail } from '@/src/lib/auth-client';
import { verifyCheckPlacement, verifySendOutcome } from '@/src/lib/code-auth';
import { normalizeOneTimeCode, oneTimeCodeIssueKey } from '@/src/lib/one-time-code';
import { CODE_SEND_KEYS, waitCopy } from '@/src/lib/resend-cooldown';
import { SIGNED_IN_GATE_HREF } from '@/src/lib/route-access';
import { withAuthRoute } from '@/src/lib/route-guard';
import { AuthScreen } from '@/src/screens/auth/AuthScreen';
import { CodeInput } from '@/src/screens/auth/CodeInput';
import { ResendButton } from '@/src/screens/auth/ResendButton';
import { AUTH_FINISH_ERROR_KEY } from '@/src/screens/auth/useAuthFinish';
import { useLocalizedIssues } from '@/src/screens/auth/use-localized-issues';
import { useResendCooldown } from '@/src/screens/auth/useResendCooldown';
import { clearEmailVerifyOffer } from '@/src/store/email-verify-offer';
import { setSessionUser, useSession } from '@/src/store/session';

// =============================================================================
// Verify your email (B1) — /verify-email. Offered once, right after a
// password sign-up whose address is not verified (after Choose your
// account); the gate sends the account here until it verifies or skips.
//   * On arrival the server emails a 6-digit code (POST
//     /auth/email/verify/send). "Send a new code" waits 30 s after each send
//     (the server's OTP_RESEND_COOLDOWN says how long when it refuses); the
//     send limit (OTP_TOO_MANY_ATTEMPTS with retryAfterSeconds) says how long
//     to wait and holds the button that long. No send on arrival while a
//     wait runs.
//   * Verify: POST /auth/email/verify; the answer may carry a new session,
//     stored at once (auth-client). Wrong, expired and used-up codes are
//     said under the code; the last two offer a new one.
//   * EMAIL_ALREADY_VERIFIED: read the account again (GET /me) and go on.
//   * "Skip for now" goes on unverified; the offer is not made again.
// =============================================================================

const FIELDS = ['code'] as const;
type VerifyField = (typeof FIELDS)[number];

function VerifyEmailScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const session = useSession();
  const email = session.status === 'signed-in' ? session.pair.user.email : null;
  const userId = session.status === 'signed-in' ? session.pair.user.id : '';
  const scrollRef = useRef<ScrollViewInstance>(null);
  const cooldown = useResendCooldown(CODE_SEND_KEYS.verifyEmail(userId));

  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sending, setSending] = useState(false);
  const [offerResend, setOfferResend] = useState(false);
  const [sentAgain, setSentAgain] = useState(false);
  const inFlight = useRef(false);

  const errors = useLocalizedIssues<VerifyField>({ code: oneTimeCodeIssueKey(code) ?? undefined });
  const form = useFormErrors<VerifyField>({ order: FIELDS, errors, values: { code }, scrollRef });

  async function goOn() {
    await clearEmailVerifyOffer();
    router.replace(SIGNED_IN_GATE_HREF as never);
  }

  async function alreadyVerified() {
    try {
      const me = await getMe();
      // The account as GET /me has it now, B7's guardian mark included.
      await setSessionUser({ emailVerified: me.emailVerified ?? true, guardian: me.guardian });
    } catch {
      await setSessionUser({ emailVerified: true });
    }
    await goOn();
  }

  async function send(again: boolean) {
    setSending(true);
    let failure: unknown = null;
    try {
      await sendEmailVerification();
    } catch (error) {
      failure = error;
    } finally {
      setSending(false);
    }
    const outcome = verifySendOutcome(failure);
    if (outcome.kind === 'alreadyVerified') {
      await alreadyVerified();
      return;
    }
    if (outcome.kind === 'message') {
      form.setMessage(t(outcome.key));
      return;
    }
    cooldown.start(outcome.kind === 'sent' ? undefined : outcome.seconds);
    if (outcome.kind === 'limited') {
      const wait = waitCopy(outcome.seconds);
      form.setMessage(t(wait.key, wait.params));
      return;
    }
    if (again) {
      setOfferResend(false);
      setCode('');
      setSentAgain(outcome.kind === 'sent');
    }
  }

  // Once, on arrival, unless a wait from an earlier send still runs (the
  // screen was reopened, or the send limit was hit): then the button's.
  // Started after the first render (the cleanup cancels it, so a remount
  // sends once).
  const waitingOnArrival = useRef(cooldown.secondsLeft > 0);
  useEffect(() => {
    if (waitingOnArrival.current) return;
    const handle = setTimeout(() => void send(false), 0);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onResend() {
    if (sending || cooldown.secondsLeft > 0) return;
    form.setMessage(null);
    await send(true);
  }

  async function onVerify() {
    if (inFlight.current || !form.validate()) return;
    inFlight.current = true;
    setSubmitting(true);
    setOfferResend(false);
    form.setMessage(null);
    try {
      try {
        await verifyEmail({ code: normalizeOneTimeCode(code) });
      } catch (error) {
        const placement = verifyCheckPlacement(error);
        if (placement.kind === 'code') {
          setOfferResend(placement.offerResend);
          form.showServerErrors({ fields: { code: t(placement.key) }, message: null });
        } else {
          form.setMessage(t(placement.key));
        }
        return;
      }
      await goOn();
    } catch {
      form.setMessage(t(AUTH_FINISH_ERROR_KEY));
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  const waiting = cooldown.secondsLeft > 0;

  return (
    <AuthScreen
      title={t('auth.verify.title')}
      scrollRef={scrollRef}
      footer={
        <>
          <Button
            label={t('auth.verify.submit')}
            variant="primary"
            size="lg"
            fullWidth
            loading={submitting}
            onPress={() => void onVerify()}
          />
          <Button
            label={t('auth.verify.skip')}
            variant="ghost"
            fullWidth
            disabled={submitting}
            onPress={() => void goOn()}
          />
        </>
      }
    >
      <WithPageIllustration kind="envelope">
        <Text variant="callout" tone="secondary">
          {email ? t('auth.verify.lead', { email }) : t('auth.verify.leadNoEmail')}
        </Text>
      </WithPageIllustration>
      <Stack gap={4}>
        <Stack gap={1}>
          <CodeInput
            ref={form.inputRef('code')}
            value={code}
            onChangeText={(next) => {
              setCode(next);
              setSentAgain(false);
            }}
            onBlur={() => form.blur('code')}
            onSubmitEditing={() => void onVerify()}
            returnKeyType="go"
            readOnly={submitting}
            helper={sentAgain ? t('auth.code.sentAgain') : undefined}
            error={form.errorFor('code')}
          />
          <ResendButton
            secondsLeft={cooldown.secondsLeft}
            busy={sending}
            emphasized={offerResend && !waiting}
            onPress={() => void onResend()}
          />
        </Stack>
        <FormMessage ref={form.messageRef()} message={form.message} />
      </Stack>
    </AuthScreen>
  );
}

export default withAuthRoute(VerifyEmailScreen);
