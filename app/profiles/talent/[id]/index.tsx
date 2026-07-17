import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { GlassBackdrop, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { getTalentPublicProfile } from '@/src/lib/profile-client';
import { ReportSheet } from '@/src/screens/ReportSheet';
import { TalentProfileView } from '@/src/screens/talent-profile/TalentProfileView';
import type { TalentPublicProfile } from '@/src/shared/dto/credits';

// =============================================================================
// Public talent profile screen — the canonical "view a talent" surface.
// Renders the shared cinematic TalentProfileView (full-bleed hero, stats,
// gallery, credits, socials); this file owns only load/error/refresh
// state and the report affordance.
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

  if (load.status === 'loading') {
    return (
      <GlassBackdrop>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      </GlassBackdrop>
    );
  }

  if (load.status === 'error') {
    return (
      <GlassBackdrop>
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
      </GlassBackdrop>
    );
  }

  return (
    <>
      <TalentProfileView
        profile={load.data}
        mode="viewer"
        credits={{ items: load.data.credits, total: load.data.creditsTotal }}
        onBack={() => router.back()}
        topEndAction={<ReportButton onPress={() => setReportOpen(true)} />}
        refreshing={refreshing}
        onRefresh={() => void onRefresh()}
      />
      {id ? (
        <ReportSheet
          visible={reportOpen}
          subjectType="TALENT_PROFILE"
          subjectId={id}
          subjectLabel={load.data.displayName}
          onClose={() => setReportOpen(false)}
        />
      ) : null}
    </>
  );
}

/** ⋯ overflow button, scrim-backed to stay legible over the hero photo. */
function ReportButton({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={12}
      accessibilityRole="button"
      accessibilityLabel={t('report.openA11y', { defaultValue: 'Report this profile' })}
      style={{
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: 'rgba(0,0,0,0.35)',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text variant="h3" weight="700" compact style={{ color: '#FFFFFF' }}>
        ⋯
      </Text>
    </Pressable>
  );
}
