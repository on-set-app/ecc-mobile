import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, View } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';

import { Button, Stack, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { getTalentPublicProfile } from '@/src/lib/profile-client';
import { profileLoadErrorKind, type ProfileLoadError } from '@/src/lib/profile-load-error';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { buildTalentProfileUrl, shareTalentProfile } from '@/src/lib/share-profile';
import { InviteToApplySheet } from '@/src/screens/InviteToApplySheet';
import { ReportSheet } from '@/src/screens/ReportSheet';
import { TalentProfileView } from '@/src/screens/talent-profile/TalentProfileView';
import type { TalentPublicProfile } from '@/src/shared/dto/credits';
import { Roles } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';
import { isolate } from '@/src/lib/bidi';

// =============================================================================
// Public talent profile screen — the canonical "view a talent" surface.
// Renders the shared cinematic TalentProfileView (full-bleed hero, stats,
// gallery, credits, socials); this file owns only load/error/refresh
// state plus the viewer affordances: report, share, and — for producers —
// the invite-to-apply CTA (Sprint 10).
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; kind: ProfileLoadError }
  | { status: 'ready'; data: TalentPublicProfile };

function TalentPublicProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const session = useSession();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const hasLoadedRef = useRef(false);

  // Invite is a producer-seat action. Producers have no talent profile of
  // their own, so the role check alone also guarantees "not own profile".
  const isProducerViewer =
    session.status === 'signed-in' && session.pair.user.role === Roles.PRODUCER;

  const refresh = useCallback(async () => {
    if (!id) return;
    try {
      const data = await getTalentPublicProfile(id);
      setLoad({ status: 'ready', data });
      hasLoadedRef.current = true;
    } catch (err) {
      if (!hasLoadedRef.current) {
        setLoad({
          status: 'error',
          kind: err instanceof ApiError ? profileLoadErrorKind(err) : 'generic',
        });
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

  const onShare = useCallback(() => {
    if (load.status !== 'ready' || !id) return;
    void shareTalentProfile(
      t('share.talentMessage', {
        defaultValue: 'Check out {{name}} on ON-SET: {{url}}',
        name: isolate(load.data.displayName),
        // Readable slug URL when the row is backfilled (onset.app/p/{slug});
        // id URL otherwise — same rule as the own-profile tab.
        url: buildTalentProfileUrl(id, load.data.slug),
      }),
    );
  }, [id, load, t]);

  if (load.status === 'loading') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      </View>
    );
  }

  if (load.status === 'error') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: space[5],
          }}
        >
          {/* QA 2026-11-02: this was raw English server text with no way
              out. Say what happened in the producer's language, offer the
              next step when there is one, and always a Back. */}
          <Stack gap={4} style={{ alignItems: 'center' }}>
            <Text variant="body" tone="secondary" align="center">
              {t(`profile.errors.talentLoad.${load.kind}`)}
            </Text>
            {load.kind === 'notVerified' ? (
              <Button
                label={t('projects.verifyBanner.cta')}
                variant="primary"
                size="md"
                onPress={() => router.push('/verify-producer' as never)}
              />
            ) : null}
            <Button
              label={t('common.back')}
              variant="secondary"
              size="md"
              onPress={() => safeBack(router, '/(tabs)/explore')}
            />
          </Stack>
        </View>
      </View>
    );
  }

  return (
    <>
      <TalentProfileView
        profile={load.data}
        mode="viewer"
        credits={{ items: load.data.credits, total: load.data.creditsTotal }}
        onBack={() => safeBack(router, '/(tabs)/explore')}
        topEndAction={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
            <ShareButton onPress={onShare} />
            <ReportButton onPress={() => setReportOpen(true)} />
          </View>
        }
        footerSlot={
          // Primary producer action lives in the scroll flow's footer — a
          // full-width CTA after the producer has seen the whole comp card
          // (photos, stats, credits), which is exactly when the invite
          // decision happens. The hero top row stays reserved for the
          // quiet utilities (share / report).
          isProducerViewer ? (
            <Button
              label={t('invitations.inviteCta', { defaultValue: 'Invite to apply' })}
              variant="primary"
              size="lg"
              fullWidth
              onPress={() => setInviteOpen(true)}
              accessibilityLabel={t('invitations.inviteCtaA11y', {
                defaultValue: 'Invite this talent to apply to one of your roles',
              })}
            />
          ) : undefined
        }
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
      {id && isProducerViewer ? (
        <InviteToApplySheet
          visible={inviteOpen}
          talentId={id}
          talentName={load.data.displayName}
          talentGender={talentGenderOf(load.data)}
          onClose={() => setInviteOpen(false)}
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

/** Share icon button — same scrim disc as the report action beside it. */
function ShareButton({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={12}
      accessibilityRole="button"
      accessibilityLabel={t('share.openA11y', { defaultValue: 'Share this profile' })}
      style={{
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: 'rgba(0,0,0,0.35)',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <ShareGlyph />
    </Pressable>
  );
}

// Standard "share node" glyph (three dots joined by two struts) drawn
// inline like the filter sheet's ✕ — src/design/icons has no share icon
// yet and a one-off doesn't justify a new design-system entry.
function ShareGlyph() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <Circle cx={18} cy={5} r={3} stroke="#FFFFFF" strokeWidth={2} />
      <Circle cx={6} cy={12} r={3} stroke="#FFFFFF" strokeWidth={2} />
      <Circle cx={18} cy={19} r={3} stroke="#FFFFFF" strokeWidth={2} />
      <Line x1={8.6} y1={10.5} x2={15.4} y2={6.6} stroke="#FFFFFF" strokeWidth={2} />
      <Line x1={8.6} y1={13.5} x2={15.4} y2={17.4} stroke="#FFFFFF" strokeWidth={2} />
    </Svg>
  );
}

/** The public profile does not carry gender yet; read it if it ever does. */
function talentGenderOf(profile: unknown): string | null {
  const value = (profile as { gender?: unknown }).gender;
  return typeof value === 'string' ? value : null;
}

export default withAuthRoute(TalentPublicProfileScreen);
