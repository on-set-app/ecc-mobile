import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, ListGroup, ListRow, NativeHeader, Stack, Text, useToast } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { isNativeVerificationAvailable, openIdentityVerification } from '@/src/lib/identity-verification';
import { withTalentRoute } from '@/src/lib/route-guard';
import { getIdentityVerificationConfig, listOwnVerifications, refreshIdentityVerification, startIdentityVerification } from '@/src/lib/verification-client';
import type { VerificationView } from '@/src/shared/dto/verification';

function VerifyIdentityScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language.startsWith('en') ? 'en' : 'ar';
  const theme = useTheme(lang);
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const [existing, setExisting] = useState<VerificationView | null>(null);
  const [config, setConfig] = useState<Awaited<ReturnType<typeof getIdentityVerificationConfig>> | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const busyRef = useRef(false);
  const refreshing = useRef(false);

  const reload = useCallback(async () => {
    if (refreshing.current) return;
    refreshing.current = true;
    try {
      const [settings, rows] = await Promise.all([getIdentityVerificationConfig(), listOwnVerifications()]);
      setConfig(settings);
      const latest = rows.find((r) => r.kind === 'NATIONAL_ID' || r.kind === 'PASSPORT') ?? null;
      setExisting(latest);
      // Reconcile on return even if the webhook was delayed. The server owns the verdict.
      if (latest?.provider === 'DIDIT' && latest.status === 'PENDING') {
        setExisting(await refreshIdentityVerification(latest.id));
      }
      setFailed(false);
    } catch { setFailed(true); }
    finally { refreshing.current = false; setLoading(false); }
  }, []);

  useFocusEffect(useCallback(() => {
    void reload();
    const listener = AppState.addEventListener('change', (state) => { if (state === 'active') void reload(); });
    return () => listener.remove();
  }, [reload]));

  const start = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const session = await startIdentityVerification(lang);
      try {
        await openIdentityVerification(session.sessionToken, lang);
      } finally {
        // Closing, cancellation and capture errors all reconcile with the server.
        await reload();
      }
    } catch (error) {
      if (error instanceof ApiError) toast.showServerError(error.message);
      else toast.showError(t('verifyIdentity.camera.error'));
    } finally { busyRef.current = false; setBusy(false); }
  };

  const nativeAvailable = isNativeVerificationAvailable();
  const sandbox = config?.environment === 'sandbox';
  const approved = existing?.status === 'APPROVED';
  const pending = existing?.status === 'PENDING' && existing.provider === 'DIDIT';
  const reviewing = pending && existing?.providerStatus === 'In Review';
  const statusKey = approved ? (existing.providerEnvironment === 'sandbox' ? 'testApproved' : 'approved')
    : reviewing ? 'reviewing' : pending ? 'pending' : existing?.status === 'REJECTED' ? 'rejected' : 'expired';

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <NativeHeader title={t('verifyIdentity.title')} gestureEnabled={!busy} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingHorizontal: space[4], paddingTop: space[4], paddingBottom: insets.bottom + space[8], gap: space[6] }}>
        <Text variant="callout" tone="secondary">{t('verifyIdentity.camera.intro')}</Text>
        {sandbox && <ListGroup><ListRow title={t('verifyIdentity.camera.sandboxTitle')} subtitle={t('verifyIdentity.camera.sandboxBody')} /></ListGroup>}
        {existing && <ListGroup><ListRow title={t(`verifyIdentity.camera.${statusKey}`)} subtitle={existing.status === 'REJECTED' ? t('verifyIdentity.camera.retryHint') : undefined} /></ListGroup>}
        {failed && <Text variant="callout" tone="secondary">{t('verifyIdentity.camera.loadError')}</Text>}
        {config && !config.enabled && <Text variant="callout" tone="secondary">{t('verifyIdentity.camera.unavailable')}</Text>}
        {!nativeAvailable && <Text variant="callout" tone="secondary">{t('verifyIdentity.camera.requiresBuild')}</Text>}
        <Stack gap={3}>
          {!approved && !reviewing && <Button label={t(pending ? 'verifyIdentity.camera.resume' : 'verifyIdentity.camera.start')} onPress={start} loading={busy} disabled={loading || busy || !config?.enabled || !nativeAvailable} />}
          <Button label={t('verifyIdentity.camera.refresh')} onPress={() => void reload()} disabled={busy} />
          <Text variant="footnote" tone="secondary">{t('verifyIdentity.camera.privacy')}{sandbox ? ` ${t('verifyIdentity.camera.sandboxRetention')}` : ''}</Text>
        </Stack>
      </ScrollView>
    </View>
  );
}

export default withTalentRoute(VerifyIdentityScreen);
