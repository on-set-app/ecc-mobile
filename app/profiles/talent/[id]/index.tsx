import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line } from 'react-native-svg';

import { Button, NativeHeader, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { CheckGlyph } from '@/src/design/icons/glyphs';
import { MIN_TOUCH_TARGET, radius, size, space } from '@/src/design/tokens';
import { MoreIcon } from '@/src/design/icons/MoreIcon';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { getInviteRoles } from '@/src/lib/invitation-client';
import { inviteBarState, inviteRolesAfterFailure, type InviteRolesLoad } from '@/src/lib/invite-roles';
import { getTalentPublicProfile } from '@/src/lib/profile-client';
import {
  isRetryableProfileLoad,
  profileLoadErrorKind,
  type ProfileLoadError,
} from '@/src/lib/profile-load-error';
import { withAuthRoute } from '@/src/lib/route-guard';
import {
  buildTalentProfileUrl,
  IS_PUBLIC_PROFILE_WEB_LIVE,
  shareTalentProfile,
} from '@/src/lib/share-profile';
import { InviteToApplySheet } from '@/src/screens/InviteToApplySheet';
import { ReportSheet } from '@/src/screens/ReportSheet';
import { ProfileLoadErrorState } from '@/src/screens/talent-profile/ProfileLoadErrorState';
import { TalentProfileView } from '@/src/screens/talent-profile/TalentProfileView';
import type { TalentPublicProfile } from '@/src/shared/dto/credits';
import { Roles } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';
import { isolate } from '@/src/lib/bidi';

// =============================================================================
// Public talent profile screen (P-08) — the canonical "view a talent" surface.
// Renders the shared comp-card TalentProfileView; this file owns only
// load/error/refresh state plus the viewer affordances in the native bar
// (share, "…" → report) and — for producers — Invite to apply, the one
// committing action, in a bottom bar (DESIGN.md: two bars never stack).
// For a producer the producer's open roles (GET /invitations/roles) load
// beside the profile and never block it: a failure leaves the button up
// (the sheet retries), a 404 hides it, and only a successful load where
// every role is already applied to or invited to shows a quiet "Applied".
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; kind: ProfileLoadError; message: string; retryable: boolean }
  | { status: 'ready'; data: TalentPublicProfile };

function TalentPublicProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const session = useSession();
  const insets = useSafeAreaInsets();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const hasLoadedRef = useRef(false);
  // Both keyed by the talent id, so a new id starts from "loading" and a
  // closed sheet without an effect to reset them.
  const [inviteOpenFor, setInviteOpenFor] = useState<string | null>(null);
  const inviteOpen = id !== undefined && inviteOpenFor === id;
  const setInviteOpen = (open: boolean) => setInviteOpenFor(open && id ? id : null);
  const [inviteRolesFor, setInviteRolesFor] = useState<{ id: string; load: InviteRolesLoad } | null>(null);
  const inviteRoles: InviteRolesLoad =
    inviteRolesFor && inviteRolesFor.id === id ? inviteRolesFor.load : { status: 'loading' };
  // Only the newest roles request may write: an older one (a late 404
  // included) that answers after it is dropped.
  const inviteRolesSeqRef = useRef(0);

  // Invite is a producer-seat action. Producers have no talent profile of
  // their own, so the role check alone also guarantees "not own profile".
  const isProducerViewer =
    session.status === 'signed-in' && session.pair.user.role === Roles.PRODUCER;

  // The invite roles: on every profile refresh, when the sheet opens, and
  // after a send or a refusal. Never touches the profile's own state.
  const reloadInviteRoles = useCallback(async (): Promise<boolean> => {
    if (!id || !isProducerViewer) return false;
    const seq = ++inviteRolesSeqRef.current;
    const isCurrent = () => seq === inviteRolesSeqRef.current;
    const update = (next: (prev: InviteRolesLoad) => InviteRolesLoad) =>
      setInviteRolesFor((prev) => ({
        id,
        load: next(prev && prev.id === id ? prev.load : { status: 'loading' }),
      }));
    // From an error, show the sheet's spinner again; a list on screen stays.
    update((prev) => (prev.status === 'error' ? { status: 'loading' } : prev));
    try {
      const data = await getInviteRoles(id);
      if (!isCurrent()) return false;
      update(() => ({ status: 'ready', data }));
      return true;
    } catch (err) {
      if (!isCurrent()) return false;
      const httpStatus = err instanceof ApiError ? err.status : undefined;
      update((prev) => inviteRolesAfterFailure(prev, httpStatus));
      // A 404 hides the invite: close the sheet with it.
      if (inviteRolesAfterFailure({ status: 'loading' }, httpStatus).status === 'hidden') setInviteOpenFor(null);
      return false;
    }
  }, [id, isProducerViewer]);

  const refresh = useCallback(async () => {
    if (!id) return;
    void reloadInviteRoles();
    try {
      const data = await getTalentPublicProfile(id);
      setLoad({ status: 'ready', data });
      hasLoadedRef.current = true;
    } catch (err) {
      if (!hasLoadedRef.current) {
        // The kind drives the copy and next step (verify, publish, Back); the copy for an
        // unclassified failure comes from the shared apiErrorCopy mapping.
        setLoad({
          status: 'error',
          kind: err instanceof ApiError ? profileLoadErrorKind(err) : 'generic',
          message: apiErrorCopy(err, t, { fallbackKey: 'profile.errors.load' }),
          // No reply or a 5xx: offer Try again. A 4xx answer is final.
          retryable: isRetryableProfileLoad(err),
        });
      }
    }
  }, [id, reloadInviteRoles, t]);

  const onRetry = () => {
    setLoad({ status: 'loading' });
    void refresh();
  };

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
        // Readable slug URL when the row is backfilled (on-set.app/p/{slug});
        // id URL otherwise — same rule as the own-profile tab.
        url: buildTalentProfileUrl(id, load.data.slug),
      }),
    );
  }, [id, load, t]);

  const header = (
    <NativeHeader
      right={
        load.status === 'ready'
          ? () => (
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                {IS_PUBLIC_PROFILE_WEB_LIVE ? <ShareButton onPress={onShare} /> : null}
                <ReportButton onPress={() => setReportOpen(true)} />
              </View>
            )
          : undefined
      }
    />
  );

  if (load.status === 'loading') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        {header}
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      </View>
    );
  }

  if (load.status === 'error') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        {header}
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
          <ProfileLoadErrorState
            kind={load.kind}
            message={load.message}
            retryable={load.retryable}
            onRetry={onRetry}
          />
        </View>
      </View>
    );
  }

  // Bottom bar height: the button plus the bar's own padding.
  const barHeight = size.controlLg + space[3] * 2;
  const inviteBar = isProducerViewer ? inviteBarState(inviteRoles) : 'none';
  const showInviteBar = inviteBar !== 'none';

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {header}
      <TalentProfileView
        profile={load.data}
        mode="viewer"
        credits={{ items: load.data.credits, total: load.data.creditsTotal }}
        bottomInset={showInviteBar ? barHeight + insets.bottom : 0}
        onTrustPress={() =>
          router.push({ pathname: '/trust-checks', params: { id: load.data.id } } as never)
        }
        refreshing={refreshing}
        onRefresh={() => void onRefresh()}
      />
      {/* Invite is the producer's one committing action here: a bottom bar
          over the scroll, keeping the bottom safe area. */}
      {showInviteBar ? (
        <View
          style={{
            position: 'absolute',
            start: 0,
            end: 0,
            bottom: 0,
            paddingHorizontal: space[4],
            paddingTop: space[3],
            paddingBottom: insets.bottom + space[3],
            backgroundColor: theme.bg,
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: theme.border,
          }}
        >
          {inviteBar === 'applied' ? (
            <AllTakenState />
          ) : (
            <Button
              label={t('invitations.inviteCta')}
              variant="primary"
              size="lg"
              fullWidth
              onPress={() => setInviteOpen(true)}
              accessibilityLabel={t('invitations.inviteCtaA11y')}
            />
          )}
        </View>
      ) : null}
      {id ? (
        <ReportSheet
          visible={reportOpen}
          subjectType="TALENT_PROFILE"
          subjectId={id}
          subjectLabel={load.data.displayName}
          onClose={() => setReportOpen(false)}
        />
      ) : null}
      {id && isProducerViewer && inviteRoles.status !== 'hidden' ? (
        <InviteToApplySheet
          visible={inviteOpen}
          talentId={id}
          talentName={load.data.displayName}
          roles={inviteRoles}
          onReloadRoles={reloadInviteRoles}
          onClose={() => setInviteOpen(false)}
        />
      ) : null}
    </View>
  );
}

/** Bar glyph button: ink on the canvas, a full touch target. */
const barButtonStyle = {
  width: MIN_TOUCH_TARGET,
  height: MIN_TOUCH_TARGET,
  alignItems: 'center',
  justifyContent: 'center',
} as const;

/** Overflow ("…") — opens Report. */
function ReportButton({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('report.openA11y')}
      style={({ pressed }) => [barButtonStyle, { opacity: pressed ? 0.6 : 1 }]}
    >
      <MoreIcon size={22} color={theme.text.primary} />
    </Pressable>
  );
}

/** Share glyph button beside "…". */
function ShareButton({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('share.openA11y')}
      style={({ pressed }) => [barButtonStyle, { opacity: pressed ? 0.6 : 1 }]}
    >
      <ShareGlyph color={theme.text.primary} />
    </Pressable>
  );
}

// Standard "share node" glyph (three dots joined by two struts) drawn
// inline like the filter sheet's ✕ — src/design/icons has no share icon
// yet and a one-off doesn't justify a new design-system entry.
function ShareGlyph({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Circle cx={18} cy={5} r={3} stroke={color} strokeWidth={2} />
      <Circle cx={6} cy={12} r={3} stroke={color} strokeWidth={2} />
      <Circle cx={18} cy={19} r={3} stroke={color} strokeWidth={2} />
      <Line x1={8.6} y1={10.5} x2={15.4} y2={6.6} stroke={color} strokeWidth={2} />
      <Line x1={8.6} y1={13.5} x2={15.4} y2={17.4} stroke={color} strokeWidth={2} />
    </Svg>
  );
}

const ALL_TAKEN_GLYPH_SIZE = 16;

/**
 * In place of "Invite to apply" once every open role is applied to or
 * invited to: the button's footprint, not a button. Says why to VoiceOver.
 */
function AllTakenState() {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={t('invitations.allTakenA11y')}
      style={{
        minHeight: size.controlLg,
        borderRadius: radius.button,
        backgroundColor: theme.chip,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: space[2],
        paddingHorizontal: space[5],
      }}
    >
      <CheckGlyph size={ALL_TAKEN_GLYPH_SIZE} color={theme.text.secondary} />
      <Text variant="headline" tone="secondary">
        {t('invitations.allTaken')}
      </Text>
    </View>
  );
}

export default withAuthRoute(TalentPublicProfileScreen);
