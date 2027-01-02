import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View, type ScrollViewInstance } from 'react-native';

import {
  BottomBar,
  Button,
  ConfirmAnchor,
  FormCard,
  FormMessage,
  Section,
  Stack,
  Surface,
  Text,
} from '@/src/design/components';
import { useFormErrors } from '@/src/design/use-form-errors';
import {
  DELETION_METHODS,
  deletionCodeSendOutcome,
  type DeletionMethod,
  type DeletionProof,
} from '@/src/lib/account-deletion';
import { sendDeletionCode } from '@/src/lib/account-deletion-client';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { signInWithAppleSheet, signInWithGoogleSheet } from '@/src/lib/native-sign-in';
import { normalizeOneTimeCode, oneTimeCodeIssueKey } from '@/src/lib/one-time-code';
import { signInPasswordIssueKey } from '@/src/lib/password-auth';
import { CODE_SEND_KEYS, waitCopy } from '@/src/lib/resend-cooldown';
import { withAuthRoute } from '@/src/lib/route-guard';
import { SUPPORT_EMAIL } from '@/src/lib/support-requests';
import { CodeInput } from '@/src/screens/auth/CodeInput';
import { PasswordInput } from '@/src/screens/auth/PasswordInput';
import { ResendButton } from '@/src/screens/auth/ResendButton';
import { useLocalizedIssues } from '@/src/screens/auth/use-localized-issues';
import { useResendCooldown } from '@/src/screens/auth/useResendCooldown';
import { SettingsPage, SettingsPageState } from '@/src/screens/settings/SettingsPage';
import {
  DELETE_ACCOUNT_ANCHOR,
  isProviderMethod,
  useDeleteAccount,
  type DeleteAccountProblem,
} from '@/src/screens/settings/use-delete-account';
import { Roles } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';

// =============================================================================
// /delete-account — Delete my account (Privacy & security → Safety).
// -----------------------------------------------------------------------------
// What happens, in plain words, before anything is asked: applications and
// offers (a producer's live projects) go on hold for 7 days, then open ones are
// cancelled, and the profile is hidden; a sign-in within 30 days brings the
// account back (everything in the first 7 days); after 30 days it is erased,
// except what the privacy policy keeps for legal
// reasons (a link to it). Then "Confirm it's you", by the account's method
// (src/screens/settings/use-delete-account.ts):
//   PASSWORD   — the password field;
//   APPLE      — a line: Apple asks to sign in after the confirmation;
//   GOOGLE     — the same with Google;
//   EMAIL_CODE — "Email me a code", then the 6-digit code field.
// The account's other methods are text buttons under it. "Delete my
// account" (red, pinned at the bottom, riding on the keyboard) opens the
// confirmation dialog, whose red "Delete account" sends it. A server
// without the new routes shows the explanation and the button alone (today's
// DELETE /v1/me). One error at a time: under the field, or the one message
// above the button.
// =============================================================================

const FIELDS = ['password', 'code'] as const;
type DeleteField = (typeof FIELDS)[number];

const FIELD_FOR: Partial<Record<DeletionMethod, DeleteField>> = {
  [DELETION_METHODS.Password]: 'password',
  [DELETION_METHODS.EmailCode]: 'code',
};

function DeleteAccountScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const session = useSession();
  const user = session.status === 'signed-in' ? session.pair.user : null;
  const isProducer = user?.role === Roles.PRODUCER;
  const scrollRef = useRef<ScrollViewInstance>(null);
  const deletion = useDeleteAccount();
  const { load, method, deleting } = deletion;
  const cooldown = useResendCooldown(CODE_SEND_KEYS.deleteAccount(user?.id ?? ''));

  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  // A code sent moments ago (the page was left and opened again) is still on its way.
  const [codeSent, setCodeSent] = useState(() => cooldown.secondsLeft > 0);
  const [sentAgain, setSentAgain] = useState(false);
  const [sending, setSending] = useState(false);

  const errors = useLocalizedIssues<DeleteField>({
    password: method === DELETION_METHODS.Password ? (signInPasswordIssueKey(password) ?? undefined) : undefined,
    code: method === DELETION_METHODS.EmailCode ? (oneTimeCodeIssueKey(code) ?? undefined) : undefined,
  });
  const form = useFormErrors<DeleteField>({ order: FIELDS, errors, values: { password, code }, scrollRef });

  const onProblem = (problem: DeleteAccountProblem) => {
    const field = problem.kind === 'field' ? FIELD_FOR[problem.method] : undefined;
    if (field) form.showServerErrors({ fields: { [field]: problem.message }, message: null });
    else form.setMessage(problem.message);
  };

  const proof = async (): Promise<DeletionProof | null> => {
    switch (method) {
      case DELETION_METHODS.Password:
        return { method: 'PASSWORD', password };
      case DELETION_METHODS.EmailCode:
        return { method: 'EMAIL_CODE', code: normalizeOneTimeCode(code) };
      case DELETION_METHODS.Apple: {
        const credential = await signInWithAppleSheet();
        return credential
          ? { method: 'APPLE', identityToken: credential.identityToken, rawNonce: credential.rawNonce }
          : null;
      }
      case DELETION_METHODS.Google: {
        const credential = await signInWithGoogleSheet();
        return credential ? { method: 'GOOGLE', idToken: credential.idToken } : null;
      }
      default:
        return null;
    }
  };

  const onDelete = () => {
    if (deleting) return;
    const field = method ? FIELD_FOR[method] : undefined;
    if (load.status === 'reauth' && field && !form.validate([field])) return;
    form.setMessage(null);
    deletion.confirm({ proof, onProblem });
  };

  const onSendCode = async (again: boolean) => {
    if (sending || cooldown.secondsLeft > 0) return;
    form.setMessage(null);
    setSending(true);
    let failure: unknown = null;
    try {
      await sendDeletionCode();
    } catch (error) {
      failure = error;
    } finally {
      setSending(false);
    }
    const outcome = deletionCodeSendOutcome(failure);
    if (outcome.kind === 'failed') {
      form.setMessage(apiErrorCopy(failure, t, { fallbackKey: 'settings.errors.delete' }));
      return;
    }
    cooldown.start(outcome.kind === 'wait' ? outcome.seconds : undefined);
    if (outcome.kind === 'wait') {
      const wait = waitCopy(outcome.seconds);
      form.setMessage(t(wait.key, wait.params));
      return;
    }
    if (again) setCode('');
    setCodeSent(true);
    setSentAgain(again);
  };

  const onSwitch = (next: DeletionMethod) => {
    form.setMessage(null);
    deletion.switchTo(next);
  };

  const state =
    load.status === 'loading' ? (
      <SettingsPageState message={null} />
    ) : load.status === 'error' ? (
      <SettingsPageState message={load.message} retryLabel={t('common.retry')} onRetry={deletion.retry} />
    ) : undefined;

  const reauth = load.status === 'reauth' ? load.choice : null;
  // Nothing to confirm with on this device, or the code not asked for yet.
  const blocked = reauth !== null && (method === null || (method === DELETION_METHODS.EmailCode && !codeSent));

  return (
    <SettingsPage
      title={t('settings.deleteAccount')}
      backFallback="/privacy"
      scrollRef={scrollRef}
      scrollProps={{ keyboardDismissMode: 'interactive', keyboardShouldPersistTaps: 'handled' }}
      state={state}
      bottomBar={
        // Pinned under the page, it rides on the keyboard: never covered.
        <BottomBar>
          <FormMessage ref={form.messageRef()} message={form.message} />
          <ConfirmAnchor id={DELETE_ACCOUNT_ANCHOR}>
            <Button
              // The end-to-end flow taps it by id: the bar title reads the same.
              testID="delete-account-submit"
              label={t('accountDeletion.submit')}
              variant="destructive"
              size="lg"
              fullWidth
              loading={deleting}
              disabled={blocked}
              onPress={onDelete}
            />
          </ConfirmAnchor>
        </BottomBar>
      }
    >
      <Section title={t('accountDeletion.whatHappens')}>
        <Surface padding={4}>
          <Stack gap={3}>
            <Text variant="callout">{t(isProducer ? 'accountDeletion.holdProducer' : 'accountDeletion.hold')}</Text>
            <Text variant="callout">{t('accountDeletion.comeBack')}</Text>
            <Text variant="callout">{t('accountDeletion.erase')}</Text>
            {isProducer ? (
              <Text variant="callout" tone="secondary">
                {t('settings.deleteConfirmProducer')}
              </Text>
            ) : null}
          </Stack>
        </Surface>
        <View style={{ alignItems: 'flex-start' }}>
          <Button
            label={t('accountDeletion.privacyLink')}
            variant="ghost"
            size="sm"
            onPress={() => router.push({ pathname: '/legal', params: { tab: 'privacy' } } as never)}
          />
        </View>
      </Section>

      {reauth ? (
        <Section title={t('accountDeletion.verifyTitle')}>
          {method === DELETION_METHODS.Password ? (
            <FormCard>
              <PasswordInput
                testID="delete-password-input"
                ref={form.inputRef('password')}
                purpose="current"
                label={t('auth.form.password')}
                value={password}
                onChangeText={setPassword}
                onBlur={() => form.blur('password')}
                onSubmitEditing={onDelete}
                returnKeyType="done"
                readOnly={deleting}
                error={form.errorFor('password')}
              />
            </FormCard>
          ) : null}

          {isProviderMethod(method) ? (
            <Text variant="callout">
              {t(method === DELETION_METHODS.Apple ? 'accountDeletion.appleLead' : 'accountDeletion.googleLead')}
            </Text>
          ) : null}

          {method === DELETION_METHODS.EmailCode ? (
            <Stack gap={3}>
              <Text variant="callout">
                {user?.email
                  ? t('accountDeletion.codeLead', { email: user.email })
                  : t('accountDeletion.codeLeadNoEmail')}
              </Text>
              {codeSent ? (
                <>
                  <FormCard>
                    <CodeInput
                      testID="delete-code-input"
                      ref={form.inputRef('code')}
                      value={code}
                      onChangeText={(next) => {
                        setCode(next);
                        setSentAgain(false);
                      }}
                      onBlur={() => form.blur('code')}
                      onSubmitEditing={onDelete}
                      returnKeyType="done"
                      readOnly={deleting}
                      helper={sentAgain ? t('auth.code.sentAgain') : t('accountDeletion.codeSent')}
                      error={form.errorFor('code')}
                    />
                  </FormCard>
                  <ResendButton
                    secondsLeft={cooldown.secondsLeft}
                    busy={sending}
                    onPress={() => void onSendCode(true)}
                  />
                </>
              ) : (
                <View style={{ alignItems: 'flex-start' }}>
                  <Button
                    label={t('accountDeletion.sendCode')}
                    variant="secondary"
                    loading={sending}
                    disabled={cooldown.secondsLeft > 0 || deleting}
                    onPress={() => void onSendCode(false)}
                  />
                </View>
              )}
            </Stack>
          ) : null}

          {method === null ? (
            <Text variant="callout">{t('accountDeletion.noMethod', { email: SUPPORT_EMAIL })}</Text>
          ) : null}

          {reauth.others.length > 0 ? (
            <View style={{ alignItems: 'flex-start' }}>
              {reauth.others.map((other) => (
                <Button
                  key={other}
                  label={t(`accountDeletion.use.${other}`)}
                  variant="ghost"
                  size="sm"
                  disabled={deleting}
                  onPress={() => onSwitch(other)}
                />
              ))}
            </View>
          ) : null}
        </Section>
      ) : null}
    </SettingsPage>
  );
}

export default withAuthRoute(DeleteAccountScreen);
