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

import {
  Avatar,
  DrillInIcon,
  GlassBackdrop,
  Stack,
  Surface,
  Tag,
  Text,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { getTalentPublicProfile } from '@/src/lib/profile-client';
import { CreditsPanel } from '@/src/screens/CreditsPanel';
import { ReportSheet } from '@/src/screens/ReportSheet';
import type { TalentPublicProfile } from '@/src/shared/dto/credits';

// =============================================================================
// Public talent profile screen — Phase 2 of the Credits/Productions refactor.
// -----------------------------------------------------------------------------
// Replaces the previous /profiles/talent/[id]/reviews destination as the
// canonical "view a talent" surface. Shows identity + craft + Credits panel.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: TalentPublicProfile };

export default function TalentPublicProfileScreen() {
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
      const data = await getTalentPublicProfile(id);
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
    <GlassBackdrop>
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
          onPress={() => router.back()}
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
          subjectType="TALENT_PROFILE"
          subjectId={id}
          subjectLabel={
            load.status === 'ready' ? load.data.displayName : undefined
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
          <ProfileBody profile={load.data} talentId={id ?? ''} />
        </ScrollView>
      )}
    </GlassBackdrop>
  );
}

// =============================================================================

function ProfileBody({
  profile,
  talentId,
}: {
  profile: TalentPublicProfile;
  talentId: string;
}) {
  const { t } = useTranslation();

  const headlineMeta = [
    profile.city,
    profile.age !== null ? t('profile.ageYears', { count: profile.age }) : null,
    profile.heightCm !== null
      ? t('profile.heightCm', { value: profile.heightCm })
      : null,
  ].filter(Boolean);

  return (
    <Stack gap={5}>
      {/* Identity */}
      <Stack gap={3} style={{ alignItems: 'center' }}>
        <Avatar name={profile.displayName} photoUrl={profile.primaryPhotoUrl} size={120} />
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
              {profile.displayName}
            </Text>
            {profile.verified ? (
              <Tag
                label={t('explore.verified', { defaultValue: 'Verified' })}
                tone="success"
                size="sm"
              />
            ) : null}
          </View>
          {headlineMeta.length > 0 ? (
            <Text variant="body" tone="secondary" align="center">
              {headlineMeta.join(' · ')}
            </Text>
          ) : null}
        </Stack>
      </Stack>

      {/* About */}
      {profile.bio ? (
        <Surface padding={4} radiusKey="lg" variant="solid">
          <Stack gap={2}>
            <Text variant="caption" tone="tertiary" weight="600" style={{ letterSpacing: 0.6 }}>
              {t('profile.about', { defaultValue: 'ABOUT' }).toUpperCase()}
            </Text>
            <Text variant="body" tone="primary">
              {profile.bio}
            </Text>
          </Stack>
        </Surface>
      ) : null}

      {/* Craft — categories + skills + dialects */}
      {profile.categories.length > 0 ||
      profile.skills.length > 0 ||
      profile.dialects.length > 0 ? (
        <Surface padding={4} radiusKey="lg" variant="solid">
          <Stack gap={3}>
            <Text variant="caption" tone="tertiary" weight="600" style={{ letterSpacing: 0.6 }}>
              {t('profile.craft', { defaultValue: 'CRAFT' }).toUpperCase()}
            </Text>
            {profile.categories.length > 0 ? (
              <ChipRow
                items={profile.categories.map((c) =>
                  t(`projects.role.categoryOptions.${c}`, { defaultValue: c }),
                )}
              />
            ) : null}
            {profile.skills.length > 0 ? (
              <Stack gap={1}>
                <Text variant="caption" tone="secondary">
                  {t('profile.skills', { defaultValue: 'Skills' })}
                </Text>
                <Text variant="body" tone="primary">
                  {profile.skills.join(' · ')}
                </Text>
              </Stack>
            ) : null}
            {profile.dialects.length > 0 ? (
              <Stack gap={1}>
                <Text variant="caption" tone="secondary">
                  {t('profile.dialects', { defaultValue: 'Dialects' })}
                </Text>
                <Text variant="body" tone="primary">
                  {profile.dialects
                    .map((d) =>
                      t(`wizard.skills.dialects.${d}`, { defaultValue: d }),
                    )
                    .join(' · ')}
                </Text>
              </Stack>
            ) : null}
          </Stack>
        </Surface>
      ) : null}

      {/* Credits — verified work history */}
      <CreditsPanel
        talentId={talentId}
        credits={profile.credits}
        total={profile.creditsTotal}
      />
    </Stack>
  );
}

// =============================================================================

function ChipRow({ items }: { items: string[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
      {items.map((label) => (
        <Tag key={label} label={label} tone="accent" size="sm" />
      ))}
    </View>
  );
}
