import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, View } from 'react-native';

import { Button, ListGroup, ListRow, ScreenHeader, ScreenShell, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { formatDayYear } from '@/src/lib/date-format';
import { appendConsentPage, consentRowCopy } from '@/src/lib/my-consents';
import { listMyConsents } from '@/src/lib/account-client';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { LoadStateView } from '@/src/screens/privacy/LoadStateView';
import type { MyConsentView } from '@/src/shared/dto/consent';

// =============================================================================
// Your agreements (contract B5) — read-only, from Settings > Legal.
// -----------------------------------------------------------------------------
// Every tick the user gave and every Terms / Privacy acceptance, newest
// first (GET /v1/me/consents): what was agreed to, when, and what for. A
// kind or context this build does not know yet reads generically ("Another
// agreement"). Nothing here can be changed. Further pages load on "Show
// more"; a failed further page is said under the list and the rows stay.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: MyConsentView[]; nextCursor: string | null };

function AgreementsScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme();
  const router = useRouter();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );

  const loadFirst = useCallback(async () => {
    try {
      const page = await listMyConsents(null);
      if (mounted.current) setLoad({ status: 'ready', items: page.items, nextCursor: page.nextCursor });
    } catch (err) {
      if (mounted.current) {
        setLoad({ status: 'error', message: apiErrorCopy(err, t, { fallbackKey: 'consents.list.errors.load' }) });
      }
    }
  }, [t]);

  useFocusEffect(
    useCallback(() => {
      void loadFirst();
    }, [loadFirst]),
  );

  const loadMore = async () => {
    if (load.status !== 'ready' || !load.nextCursor || loadingMore) return;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const page = await listMyConsents(load.nextCursor);
      if (mounted.current) {
        setLoad({ status: 'ready', items: appendConsentPage(load.items, page), nextCursor: page.nextCursor });
      }
    } catch (err) {
      if (mounted.current) setMoreError(apiErrorCopy(err, t, { fallbackKey: 'consents.list.errors.load' }));
    } finally {
      if (mounted.current) setLoadingMore(false);
    }
  };

  const header = <ScreenHeader title={t('consents.list.title')} onBack={() => safeBack(router, '/settings')} />;

  if (load.status !== 'ready') {
    return (
      <ScreenShell>
        <View style={{ paddingHorizontal: space[4], paddingTop: space[2] }}>{header}</View>
        <LoadStateView
          errorMessage={load.status === 'error' ? load.message : null}
          onRetry={() => {
            setLoad({ status: 'loading' });
            void loadFirst();
          }}
        />
      </ScreenShell>
    );
  }

  return (
    <ScreenShell>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: space[16],
          gap: space[6],
        }}
      >
        {header}
        {load.items.length === 0 ? (
          <Text variant="callout" tone="secondary">
            {t('consents.list.empty')}
          </Text>
        ) : (
          <ListGroup footer={t('consents.list.footer')}>
            {load.items.map((item) => {
              const copy = consentRowCopy(item);
              const subtitle = [
                formatDayYear(item.acceptedAt, lang),
                copy.contextKey ? t(copy.contextKey) : null,
              ]
                .filter(Boolean)
                .join(' · ');
              return <ListRow key={item.id} title={t(copy.titleKey)} subtitle={subtitle} />;
            })}
          </ListGroup>
        )}
        {moreError ? (
          <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
            {moreError}
          </Text>
        ) : null}
        {load.nextCursor ? (
          loadingMore ? (
            <ActivityIndicator color={theme.text.secondary} />
          ) : (
            <Button label={t('consents.list.more')} variant="ghost" size="md" onPress={() => void loadMore()} />
          )
        ) : null}
      </ScrollView>
    </ScreenShell>
  );
}

export default withAuthRoute(AgreementsScreen);
