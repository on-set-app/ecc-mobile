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
  DrillInIcon,
  RatingStars,
  Stack,
  Surface,
  Tag,
  Text,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { getProducerPublicProfile } from '@/src/lib/profile-client';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { ProducerTrustCard } from '@/src/screens/producer/ProducerTrustCard';
import { ProductionsPanel } from '@/src/screens/ProductionsPanel';
import { ReportSheet } from '@/src/screens/ReportSheet';
import type { ProducerPublicProfile } from '@/src/shared/dto/credits';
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

  const refresh = useCallback(async () => {
    if (!id) return;
    try {
      const data = await getProducerPublicProfile(id);
      setLoad({ status: 'ready', data });
      hasLoadedRef.current = true;
    } catch (err) {
      if (!hasLoadedRef.current) {
        const message =
          err instanceof ApiError
            ? err.message
            : t('profile.errors.load', { defaultValue: 'Could not load profile.' });
        setLoad({ status: 'error', message });
      }
    }
  }, [id, t]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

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
        <Pressable
          onPress={() => safeBack(router, '/(tabs)/explore')}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}
        >
          <DrillInIcon direction="back" size={20} tone="secondary" />
          <Text variant="label" tone="secondary">
            {t('common.back')}
          </Text>
        </Pressable>
        {id ? (
          <Pressable
            onPress={() => setReportOpen(true)}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t('report.openA11y', {
              defaultValue: 'Report this profile',
            })}
          >
            <Text variant="h3" tone="secondary" weight="600">
              ⋯
            </Text>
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
          <Text variant="body" tone="secondary" align="center">
            {load.message}
          </Text>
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
              profile.city,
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
          <Text variant="caption" tone="tertiary" weight="600" style={{ letterSpacing: 0.6 }}>
            {t('profile.about', { defaultValue: 'ABOUT' }).toUpperCase()}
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
