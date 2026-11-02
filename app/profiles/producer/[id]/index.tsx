import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Avatar,
  BackLink,
  Button,
  RatingStars,
  Stack,
  Surface,
  Tag,
  Text,
  useConfirmSheet,
} from '@/src/design/components';
import { MoreIcon } from '@/src/design/icons/MoreIcon';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { cityLabel } from '@/src/lib/location-labels';
import { getProducerPublicProfile } from '@/src/lib/profile-client';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { ProducerTrustCard } from '@/src/screens/producer/ProducerTrustCard';
import { ProductionsPanel } from '@/src/screens/ProductionsPanel';
import { ReportSheet } from '@/src/screens/ReportSheet';
import { useProducerBlock } from '@/src/screens/block/useProducerBlock';
import type { ProducerPublicProfile } from '@/src/shared/dto/credits';
import { Roles } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';
import { AR_INTL_LOCALE } from '@/src/lib/intl-locale';

// =============================================================================
// Public producer profile screen — Phase 2 of the Credits/Productions refactor.
// -----------------------------------------------------------------------------
// Replaces the previous /profiles/producer/[id]/reviews destination.
// Shows company identity + about + Productions panel (verified work history).
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: ProducerPublicProfile };

function ProducerPublicProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const hasLoadedRef = useRef(false);
  const confirmSheet = useConfirmSheet();
  const session = useSession();
  const isTalent = session.status === 'signed-in' && session.pair.user.role === Roles.TALENT;
  const block = useProducerBlock(id, isTalent);

  const refresh = useCallback(async () => {
    if (!id) return;
    try {
      const data = await getProducerPublicProfile(id);
      setLoad({ status: 'ready', data });
      hasLoadedRef.current = true;
    } catch (err) {
      if (!hasLoadedRef.current) {
        const message =
          apiErrorCopy(err, t, { fallbackKey: 'profile.errors.load' });
        setLoad({ status: 'error', message });
      }
    }
  }, [id, t]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  // Overflow menu: Report for everyone; Block/Unblock for a talent, the
  // only side the block applies to.
  const companyName = load.status === 'ready' ? load.data.companyName : undefined;
  const openMenu = () => {
    confirmSheet.show({
      title: t('block.menuTitle'),
      cancelLabel: t('common.cancel'),
      actions: [
        {
          label: t('report.openA11y'),
          variant: 'secondary',
          onPress: () => setReportOpen(true),
        },
        ...(isTalent
          ? [
              {
                label: block.blocked ? t('block.unblockCta') : t('block.blockCta'),
                variant: 'destructive' as const,
                onPress: () => block.requestToggle(companyName),
              },
            ]
          : []),
      ],
    });
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: space[5],
          paddingTop: space[2],
          paddingBottom: space[3],
        }}
      >
        <BackLink onPress={() => safeBack(router, '/(tabs)/explore')} />
        {id ? (
          <Pressable
            onPress={openMenu}
            accessibilityRole="button"
            accessibilityLabel={t('block.moreA11y')}
            style={{
              minWidth: MIN_TOUCH_TARGET,
              minHeight: MIN_TOUCH_TARGET,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <MoreIcon color={theme.text.secondary} />
          </Pressable>
        ) : null}
      </View>

      {id ? (
        <ReportSheet
          visible={reportOpen}
          subjectType="PRODUCER_PROFILE"
          subjectId={id}
          subjectLabel={
            load.status === 'ready' ? load.data.companyName : undefined
          }
          onClose={() => setReportOpen(false)}
        />
      ) : null}

      {load.status === 'loading' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      ) : load.status === 'error' ? (
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: space[5],
          }}
        >
          <Stack gap={4} style={{ alignItems: 'center' }}>
            <Text variant="body" tone="secondary" align="center">
              {load.message}
            </Text>
            <Button
              label={t('common.back')}
              variant="secondary"
              size="md"
              onPress={() => safeBack(router, '/(tabs)/explore')}
            />
          </Stack>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: space[5],
            paddingBottom: space[16],
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={theme.accent}
            />
          }
        >
          <ProfileBody profile={load.data} lang={lang} />
        </ScrollView>
      )}
      </SafeAreaView>
    </View>
  );
}

// =============================================================================

function ProfileBody({
  profile,
  lang,
}: {
  profile: ProducerPublicProfile;
  lang: 'en' | 'ar';
}) {
  const { t } = useTranslation();

  return (
    <Stack gap={5}>
      {/* Identity */}
      <Stack gap={3} style={{ alignItems: 'center' }}>
        <Avatar name={profile.companyName} size={120} />
        <Stack gap={1} style={{ alignItems: 'center' }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: space[2],
              flexWrap: 'wrap',
              justifyContent: 'center',
            }}
          >
            <Text variant="display" tone="primary" align="center">
              {profile.companyName}
            </Text>
            {profile.verified ? (
              <Tag
                label={t('explore.verified', { defaultValue: 'Verified' })}
                tone="success"
                size="sm"
              />
            ) : null}
          </View>
          {/* Reputation — hidden until the first rating lands (avg is
              null at count 0). */}
          {profile.ratingCount > 0 && profile.ratingAvg !== null ? (
            <RatingStars
              value={profile.ratingAvg}
              count={profile.ratingCount}
              size="sm"
            />
          ) : null}
          <Text variant="body" tone="secondary" align="center">
            {[
              cityLabel(profile.city, lang),
              t('profile.memberSince', {
                defaultValue: 'Member since {{year}}',
                year: formatYear(profile.memberSince, lang),
              }),
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </Stack>
      </Stack>

      {/* About / company type */}
      <Surface padding={4} radiusKey="lg" variant="outlined">
        <Stack gap={2}>
          <Text variant="label" tone="tertiary" weight="600">
            {t('profile.about', { defaultValue: 'About' })}
          </Text>
          <Text variant="body" tone="primary">
            {t(`profile.companyTypes.${profile.companyType}`, {
              defaultValue: profile.companyType,
            })}
          </Text>
          {profile.website ? (
            <Text variant="body" tone="accent">
              {profile.website}
            </Text>
          ) : null}
        </Stack>
      </Surface>

      {/* What the platform checked (ON-SET Phase 6). Self-hides when there
          is nothing verified to show. */}
      <ProducerTrustCard profile={profile} lang={lang} audience="viewer" />

      {/* Productions — verified work history */}
      <ProductionsPanel
        productions={profile.productions}
        total={profile.productionsTotal}
      />
    </Stack>
  );
}

// =============================================================================

function formatYear(iso: string, lang: 'en' | 'ar'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(lang === 'ar' ? AR_INTL_LOCALE : 'en-GB', {
    year: 'numeric',
  });
}

export default withAuthRoute(ProducerPublicProfileScreen);
