import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, View } from 'react-native';

import {
  Avatar,
  ListGroup,
  ListRow,
  NativeHeader,
  Text,
  VerifiedMark,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { withoutBlockedProducer } from '@/src/lib/profile-visibility';
import { withTalentRoute } from '@/src/lib/route-guard';
import { listBlockedProducers, unblockProducer } from '@/src/lib/talent-client';
import { LoadStateView } from '@/src/screens/privacy/LoadStateView';
import { BLOCKED_PRODUCERS_LIST_MAX, type BlockedProducerView } from '@/src/shared/dto/talent';
import { ProducerCompanyTypeValues, type ProducerCompanyType } from '@/src/shared/enums';

// =============================================================================
// N-07 Blocked accounts (talent).
// -----------------------------------------------------------------------------
// The producers this talent blocked, newest first, straight from the server
// (GET /v1/talents/me/blocks), refetched on focus so it matches a block made
// in a chat or on a profile. Tapping a row asks to unblock (the same sheet
// and copy as the profile and thread menus); the row goes only once the
// server said yes. The empty state is one sentence with no button: there is
// nothing to do here until someone is blocked.
// =============================================================================

const LOGO_SIZE = 40;

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: BlockedProducerView[] };

function BlockedAccountsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const hasLoadedRef = useRef(false);

  const fetchList = useCallback(async () => {
    try {
      const list = await listBlockedProducers();
      setLoad({ status: 'ready', items: list.items });
      hasLoadedRef.current = true;
    } catch (err) {
      if (!hasLoadedRef.current) {
        setLoad({ status: 'error', message: apiErrorCopy(err, t, { fallbackKey: 'blockedList.errors.load' }) });
      }
    }
  }, [t]);

  useFocusEffect(
    useCallback(() => {
      void fetchList();
    }, [fetchList]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchList();
    setRefreshing(false);
  }, [fetchList]);

  const unblock = async (producerId: string) => {
    setBusyId(producerId);
    try {
      await unblockProducer(producerId);
      setLoad((prev) =>
        prev.status === 'ready' ? { status: 'ready', items: withoutBlockedProducer(prev.items, producerId) } : prev,
      );
      toast.showSuccess(t('block.unblockedToast'));
    } catch (err) {
      toast.showError(apiErrorCopy(err, t, { fallbackKey: 'block.errors.failed' }));
    } finally {
      setBusyId(null);
    }
  };

  const confirmUnblock = (item: BlockedProducerView) => {
    if (busyId) return;
    confirmSheet.show({
      title: t('block.unblockTitle', { name: item.companyName }),
      message: t('block.unblockBody'),
      cancelLabel: t('common.cancel'),
      actions: [
        {
          label: t('block.unblockCta'),
          variant: 'primary',
          onPress: () => void unblock(item.producerId),
        },
      ],
    });
  };

  if (load.status !== 'ready') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <NativeHeader title={t('blockedList.title')} />
        <LoadStateView
          errorMessage={load.status === 'error' ? load.message : null}
          onRetry={() => {
            setLoad({ status: 'loading' });
            void fetchList();
          }}
        />
      </View>
    );
  }

  const { items } = load;
  const footer =
    items.length >= BLOCKED_PRODUCERS_LIST_MAX
      ? `${t('blockedList.footer')} ${t('blockedList.capped', { count: BLOCKED_PRODUCERS_LIST_MAX })}`
      : t('blockedList.footer');

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <NativeHeader title={t('blockedList.title')} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[4],
          paddingBottom: space[16],
          gap: space[8],
        }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={theme.text.secondary} />
        }
      >
        {items.length === 0 ? (
          <View style={{ gap: space[2], paddingHorizontal: space[4], paddingTop: space[8] }}>
            <Text variant="headline" align="center">
              {t('blockedList.emptyTitle')}
            </Text>
            <Text variant="callout" tone="secondary" align="center">
              {t('blockedList.emptyBody')}
            </Text>
          </View>
        ) : (
          <ListGroup footer={footer}>
            {items.map((item) => (
              <ListRow
                key={item.producerId}
                title={item.companyName}
                titleAccessory={item.verified ? <VerifiedMark size={16} /> : undefined}
                subtitle={companyTypeLabel(item.companyType, t)}
                leading={<Avatar name={item.companyName} photoUrl={item.logoUrl} size={LOGO_SIZE} />}
                trailing={
                  <Text variant="label" tone="accent">
                    {t('block.unblockCta')}
                  </Text>
                }
                chevron={false}
                disabled={busyId === item.producerId}
                onPress={() => confirmUnblock(item)}
                accessibilityLabel={t('blockedList.rowA11y', { name: item.companyName })}
              />
            ))}
          </ListGroup>
        )}
      </ScrollView>
    </View>
  );
}

function isCompanyType(value: string): value is ProducerCompanyType {
  return (ProducerCompanyTypeValues as readonly string[]).includes(value);
}

/** "Casting agency"; nothing for a type this app version does not know. */
function companyTypeLabel(value: string, t: (key: string) => string): string | undefined {
  return isCompanyType(value) ? t(`producerWizard.role.options.${value}.title`) : undefined;
}

export default withTalentRoute(BlockedAccountsScreen);
