import { Stack as RouterStack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState } from 'react-native';

import {
  Button,
  FormMessage,
  ListGroup,
  ListRow,
  Notice,
  Section,
  Stack,
  Surface,
  Tag,
  Text,
  type TagTone,
  useToast,
} from '@/src/design/components';
import { ApiError } from '@/src/lib/api';
import { formatDayYear } from '@/src/lib/date-format';
import {
  identityCaptureControls,
  identitySessionFailure,
  type IdentitySessionFailure,
} from '@/src/lib/identity-capture';
import { isNativeVerificationAvailable, openIdentityVerification } from '@/src/lib/identity-verification';
import type { ChecklistActionType } from '@/src/lib/producer-verification';
import { calendarDate, submitKindsParam } from '@/src/lib/producer-verification-submit';
import type { VerificationAudience } from '@/src/lib/verification-checks';
import {
  getIdentityVerificationConfig,
  loadLatestIdentityVerification,
  loadLatestProducerIdentityVerification,
  startIdentityVerification,
  type IdentityVerificationConfig,
} from '@/src/lib/verification-client';
import { VERIFY_PRODUCER_SUBMIT_ROUTE, VERIFY_SUBMIT_KIND_PARAM } from '@/src/lib/verification-routes';
import { safeBack } from '@/src/lib/safe-back';
import { identityVerificationStatusKey } from '@/src/lib/verification-status';
import { SettingsPage } from '@/src/screens/settings/SettingsPage';
import type { VerificationView } from '@/src/shared/dto/verification';

// =============================================================================
// Identity capture — the Didit flow (document + selfie), inside ON-SET.
// -----------------------------------------------------------------------------
// /verify-identity/start for a talent, and since round 4 set 2
// /verify-producer/identity for an INDIVIDUAL producer when the identity
// config says `producerIdMethod: "DIDIT"` (the result is still reviewed by an
// admin).
//
// A producer always has the upload form to fall back on, so wherever this
// flow can't run for them — the provider is off, this build has no native
// module, or the server refuses the session (it answers 409 for producers
// while Didit is in sandbox) — the screen says so in place and offers
// "Upload your ID instead". A talent has no such form.
//
// A producer's checklist may open this to renew (or re-file) an identity
// that is already approved: `action` carries that, and Start is then offered
// over the approved row. What is offered, and how a failed session start is
// read, are src/lib/identity-capture.
//
// The layout is the design's Identity verification: the Settings frame (round
// Back, compact title), one card with where the check stands (a status tag
// over the latest check's sentence) and what to use, then "Identity check"
// with the one gold action and Check status. One message at a time says what
// failed (a refused session, else a failed status read); the privacy line is
// the closing amber note.
// =============================================================================

/** The tag on the card: green once approved, gold while it runs, neutral otherwise. */
function statusTone(row: VerificationView): TagTone {
  if (row.status === 'APPROVED') return 'success';
  return row.status === 'PENDING' ? 'accent' : 'neutral';
}

interface Props {
  audience: VerificationAudience;
  /** Producer only: the checklist action that opened the screen. */
  action?: ChecklistActionType | null;
}

export function IdentityCaptureScreen({ audience, action = null }: Props) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language.startsWith('en') ? 'en' : 'ar';
  const toast = useToast();
  const router = useRouter();
  const [existing, setExisting] = useState<VerificationView | null>(null);
  const [config, setConfig] = useState<IdentityVerificationConfig | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [refused, setRefused] = useState(false);
  /** A session the server would not open, said in place. */
  const [notice, setNotice] = useState<Extract<IdentitySessionFailure, { type: 'message' }> | null>(null);
  const busyRef = useRef(false);
  const refreshing = useRef(false);

  const reload = useCallback(async () => {
    if (refreshing.current) return;
    refreshing.current = true;
    try {
      const [settings, latest] = await Promise.all([
        getIdentityVerificationConfig(),
        // A producer's ID is the national ID only: a passport row is nothing on record.
        audience === 'producer' ? loadLatestProducerIdentityVerification() : loadLatestIdentityVerification(),
      ]);
      setConfig(settings);
      setExisting(latest);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      refreshing.current = false;
      setLoading(false);
    }
  }, [audience]);

  useFocusEffect(
    useCallback(() => {
      void reload();
      const listener = AppState.addEventListener('change', (state) => {
        if (state === 'active') void reload();
      });
      return () => listener.remove();
    }, [reload]),
  );

  const start = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const session = await startIdentityVerification(lang);
      try {
        await openIdentityVerification(session.sessionToken, lang);
      } finally {
        // Closing, cancellation and capture errors all reconcile with the server.
        await reload();
      }
    } catch (error) {
      const failure = identitySessionFailure(audience, error instanceof ApiError ? error : null);
      if (failure?.type === 'refused') setRefused(true);
      else if (failure) setNotice(failure);
      else if (error instanceof ApiError) toast.showServerError(error.message);
      else toast.showError(t('verifyIdentity.camera.error'));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const nativeAvailable = isNativeVerificationAvailable();
  const sandbox = config?.environment === 'sandbox';
  const statusKey = existing ? identityVerificationStatusKey(existing) : null;
  const unavailable = (config !== null && !config.enabled) || !nativeAvailable;
  const { start: startButton, offerUpload } = identityCaptureControls({
    audience,
    latest: existing,
    refused,
    unavailable,
    action,
  });

  const openUpload = () =>
    router.replace({
      pathname: VERIFY_PRODUCER_SUBMIT_ROUTE,
      // A producer's ID is the national ID only: a passport no longer counts.
      params: { [VERIFY_SUBMIT_KIND_PARAM]: submitKindsParam(['NATIONAL_ID']) },
    } as never);

  const fallback = audience === 'producer' ? '/verify-producer' : '/verify-identity';
  const message = notice
    ? t(notice.key, notice.date ? { date: formatDayYear(calendarDate(notice.date), lang) } : undefined)
    : failed
      ? t('verifyIdentity.camera.loadError')
      : null;
  // Why the camera cannot run here, said once, in the card.
  const blocker = offerUpload
    ? t('verifyProducer.identity.unavailable')
    : config && !config.enabled
      ? t('verifyIdentity.camera.unavailable')
      : !nativeAvailable
        ? t('verifyIdentity.camera.requiresBuild')
        : null;

  return (
    <SettingsPage title={t('verifyIdentity.title')} onBack={() => (busy ? undefined : safeBack(router, fallback))}>
      {/* No swipe back while the provider's session is opening. */}
      <RouterStack.Screen options={{ gestureEnabled: !busy }} />
      <Surface padding={4}>
        <Stack gap={2}>
          {existing && statusKey ? (
            <Tag label={t(`verifyIdentity.camera.${statusKey}`)} tone={statusTone(existing)} alignSelf="flex-start" />
          ) : null}
          <Text variant="headline" accessibilityRole="header">
            {t('verifyIdentity.camera.cardTitle')}
          </Text>
          <Text variant="subhead" tone="secondary">
            {t(audience === 'producer' ? 'verifyProducer.identity.cameraIntro' : 'verifyIdentity.camera.intro')}
          </Text>
          {existing?.status === 'REJECTED' ? (
            <Text variant="subhead" tone="secondary">
              {t('verifyIdentity.camera.retryHint')}
            </Text>
          ) : null}
          {blocker ? (
            <Text variant="subhead" tone="secondary">
              {blocker}
            </Text>
          ) : null}
        </Stack>
      </Surface>

      {sandbox ? (
        <ListGroup>
          <ListRow
            icon="exclamationmark.triangle"
            title={t('verifyIdentity.camera.sandboxTitle')}
            subtitle={t('verifyIdentity.camera.sandboxBody')}
            chevron={false}
          />
        </ListGroup>
      ) : null}

      <Section title={t('verifyIdentity.camera.checkTitle')}>
        <Stack gap={3}>
          {offerUpload ? (
            <Button label={t('verifyProducer.identity.uploadInstead')} size="lg" fullWidth onPress={openUpload} />
          ) : startButton ? (
            <Button
              label={t(startButton === 'resume' ? 'verifyIdentity.camera.resume' : 'verifyIdentity.camera.start')}
              size="lg"
              fullWidth
              onPress={start}
              loading={busy}
              disabled={loading || busy || !config?.enabled || !nativeAvailable}
            />
          ) : null}
          <Button
            label={t('verifyIdentity.camera.refresh')}
            variant="secondary"
            size="lg"
            fullWidth
            onPress={() => void reload()}
            disabled={busy}
          />
          <FormMessage message={message} />
        </Stack>
      </Section>

      <Notice
        message={`${t('verifyIdentity.camera.privacy')}${sandbox ? ` ${t('verifyIdentity.camera.sandboxRetention')}` : ''}`}
      />
    </SettingsPage>
  );
}
