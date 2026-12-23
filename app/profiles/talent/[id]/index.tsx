import { Stack as RouterStack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { IconSymbol } from '@/components/ui/icon-symbol';
import {
  FloatingActionBar,
  useConfirmSheet,
  useFloatingActionBarInset,
  useToast,
  type FloatingActionSecondary,
} from '@/src/design/components';
import { BookmarkGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { API_ERROR_AUDIENCES, apiErrorCopy } from '@/src/lib/api-error-copy';
import { getInviteRoles } from '@/src/lib/invitation-client';
import { inviteBarState, inviteRolesAfterFailure, type InviteRolesLoad } from '@/src/lib/invite-roles';
import { getTalentPublicProfile } from '@/src/lib/profile-client';
import { createSingleFlightSync, type SingleFlightSync } from '@/src/lib/single-flight-sync';
import {
  isRetryableProfileLoad,
  profileLoadErrorKind,
  type ProfileLoadError,
} from '@/src/lib/profile-load-error';
import {
  asAudienceSees,
  asProducerSees,
  ProfileModes,
  withoutProducerHiddenFields,
  type OwnAgePrivacy,
  type ProfileAudience,
} from '@/src/lib/profile-view-model';
import { withAuthRoute } from '@/src/lib/route-guard';
import { canProducerShareTalent } from '@/src/lib/profile-visibility';
import { safeBack } from '@/src/lib/safe-back';
import {
  buildTalentProfileUrl,
  IS_PUBLIC_PROFILE_WEB_LIVE,
  shareTalentProfile,
} from '@/src/lib/share-profile';
import { getOwnTalentProfile, saveTalent, unsaveTalent } from '@/src/lib/talent-client';
import { InviteToApplySheet } from '@/src/screens/InviteToApplySheet';
import { ProjectPage, ProjectPageState } from '@/src/screens/projects/ProjectPage';
import { ReportSheet } from '@/src/screens/ReportSheet';
import { ProfileLoadErrorState } from '@/src/screens/talent-profile/ProfileLoadErrorState';
import { PREVIEW_ON } from '@/src/screens/talent-profile/profile-routes';
import { TalentProfileView } from '@/src/screens/talent-profile/TalentProfileView';
import type { TalentPublicProfile } from '@/src/shared/dto/credits';
import { Roles } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';

// =============================================================================
// Public talent profile screen (P-08) — the canonical "view a talent" surface.
// Renders the shared TalentProfileView in the producer layout (talent profile
// phase, M2: ProducerHero / ProducerOverview boards); this file owns the
// load/error/refresh state, the round "…" (the "Profile options" sheet:
// Report profile), Trust & safety's Report profile and — for producers —
// "Invite to project", the one committing action, as the amber primary of
// the floating action bar (UI/UX step 4b: the dock is Save, Share and
// Invite to project).
// For a producer the producer's open roles (GET /invitations/roles) load
// beside the profile and never block it: a failure leaves the button up
// (the sheet retries), a 404 hides it, and only a successful load where
// every role is already applied to or invited to shows a quiet "Applied".
// Save (saved talent, contract B5) is the bar's round secondary: a bookmark
// toggle from the profile's `saved`, flipped at once and written one request
// at a time (single-flight-sync); a failure puts back the last value the
// server confirmed, with a toast (SAVED_TALENT_LIMIT included). A fresh
// profile read while nothing is in flight is the truth, so unsaving from
// the Saved list and coming back shows it. With no invite action the bar
// is Save alone (no primary). A server that does not send `saved` gets no
// Save. Share opens the system share sheet with the talent's public link
// (the slug link), and shows only when that link opens for anyone: the
// no-signup web profile is live (IS_PUBLIC_PROFILE_WEB_LIVE, contract B6)
// and the server says the profile is `shareable` now
// (canProducerShareTalent). An absent flag hides Share.
//
// `?preview=1` is the owner's "Producer preview": the same layout over what
// a producer would be sent (asProducerSees), with no actions at all (no
// "…", no Trust & safety, no dock).
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; kind: ProfileLoadError; message: string; retryable: boolean }
  | { status: 'ready'; data: TalentPublicProfile; own?: OwnAgePrivacy };

function TalentPublicProfileScreen() {
  const { id, preview } = useLocalSearchParams<{ id: string; preview?: string }>();
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const session = useSession();
  const isPreview = preview === PREVIEW_ON;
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
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  // The producer's Save writes for this talent id. Its shown value is
  // written into the loaded profile's `saved`.
  const saveSyncRef = useRef<{ id: string; sync: SingleFlightSync<boolean> } | null>(null);
  const copyRef = useRef({ t, toast });
  useEffect(() => {
    copyRef.current = { t, toast };
  }, [t, toast]);
  // A refresh that lands after the screen went away must not start a sync
  // nobody disposes.
  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      saveSyncRef.current?.sync.dispose();
      saveSyncRef.current = null;
    };
  }, []);

  // Invite is a producer-seat action. Producers have no talent profile of
  // their own, so the role check alone also guarantees "not own profile".
  const isProducerViewer =
    !isPreview && session.status === 'signed-in' && session.pair.user.role === Roles.PRODUCER;

  // The bar shows for Invite (or "Applied"), or for Save (and Share) alone
  // when there is no invite action; the scroll leaves room only while it shows.
  const inviteBar = isProducerViewer ? inviteBarState(inviteRoles) : 'none';
  const saved = isProducerViewer && load.status === 'ready' ? load.data.saved : undefined;
  const shareable =
    isProducerViewer &&
    load.status === 'ready' &&
    canProducerShareTalent(load.data.shareable, IS_PUBLIC_PROFILE_WEB_LIVE);
  const barShown = inviteBar !== 'none' || saved !== undefined || shareable;
  const barInset = useFloatingActionBarInset({ shown: barShown });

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

  /** The Save sync for this talent, started from the server's `saved` (none once unmounted). */
  const saveSyncFor = useCallback((talentId: string, saved: boolean): SingleFlightSync<boolean> | null => {
    if (!mountedRef.current) return null;
    const current = saveSyncRef.current;
    if (current && current.id === talentId) return current.sync;
    current?.sync.dispose();
    const sync = createSingleFlightSync<boolean, { saved: boolean }>({
      initial: saved,
      send: (next) => (next ? saveTalent(talentId) : unsaveTalent(talentId)),
      confirmedOf: (reply) => reply.saved,
      onShow: (shown) =>
        setLoad((prev) =>
          prev.status === 'ready' && prev.data.id === talentId
            ? { ...prev, data: { ...prev.data, saved: shown } }
            : prev,
        ),
      onFailure: (err, _confirmed, attempted) => {
        const { t: tr, toast: tst } = copyRef.current;
        tst.showError(
          apiErrorCopy(err, tr, {
            fallbackKey: attempted ? 'talentSaved.errors.save' : 'talentSaved.errors.unsave',
            audience: API_ERROR_AUDIENCES.PRODUCER,
          }),
        );
      },
    });
    saveSyncRef.current = { id: talentId, sync };
    return sync;
  }, []);

  const refresh = useCallback(async () => {
    if (!id) return;
    void reloadInviteRoles();
    try {
      // The preview takes the age switches from the owner's own profile
      // (/talents/me): the public read is not the place they are sent.
      // Writes started after this point win over the read (see observe).
      const current = saveSyncRef.current;
      const startedAt = current && current.id === id ? current.sync.generation : 0;
      const [fresh, own] = await Promise.all([
        getTalentPublicProfile(id),
        isPreview ? getOwnTalentProfile() : Promise.resolve(undefined),
      ]);
      // A Save write in flight, or started since the read was sent, wins
      // over the read; otherwise the read wins.
      const sync = isProducerViewer && fresh.saved !== undefined ? saveSyncFor(id, fresh.saved) : null;
      const data = sync && fresh.saved !== undefined ? { ...fresh, saved: sync.observe(fresh.saved, startedAt) } : fresh;
      setLoad({
        status: 'ready',
        data,
        own: own ? { hideAge: own.hideAge, ageAlwaysHidden: own.ageAlwaysHidden } : undefined,
      });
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
  }, [id, isPreview, isProducerViewer, reloadInviteRoles, saveSyncFor, t]);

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

  // Loading and error states draw the page header; the loaded profile
  // draws its own compact header ("Talent profile", Back, "…").
  const onBack = () => safeBack(router, isPreview ? '/(tabs)/me' : '/(tabs)/explore');

  // Never render what a producer must not see, even from an older server;
  // the preview also applies the talent's own privacy choices. The preview
  // is projected ON THE DEVICE: the owner's own fetch returns everything, so
  // asProducerSees mirrors the server's producer projection (age, governorate
  // city, owner-only fields). If the server ever adds a preview endpoint,
  // load that instead and drop the projection here.
  // B9: nationality is for casting viewers (producers, admins, the owner's
  // preview); another talent never sees it, even if a server sent it.
  const audience: ProfileAudience =
    isPreview ||
    (session.status === 'signed-in' &&
      (session.pair.user.role === Roles.PRODUCER || session.pair.user.role === Roles.ADMIN))
      ? 'casting'
      : 'public';
  const shown = useMemo(
    () =>
      load.status !== 'ready'
        ? null
        : asAudienceSees(
            isPreview ? asProducerSees(load.data, load.own) : withoutProducerHiddenFields(load.data),
            audience,
          ),
    [load, isPreview, audience],
  );

  if (load.status === 'loading') {
    return (
      <ProjectPage title={t('profile.talentProfileTitle')} onBack={onBack}>
        <ProjectPageState error={null} errorTitle={t('profile.errors.load')} />
      </ProjectPage>
    );
  }

  if (load.status === 'error') {
    return (
      <ProjectPage title={t('profile.talentProfileTitle')} onBack={onBack}>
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
      </ProjectPage>
    );
  }

  if (!shown) return null;

  const toggleSave = () => {
    if (!id || saved === undefined) return;
    saveSyncFor(id, saved)?.set(!saved);
  };
  const openReport = () => setReportOpen(true);
  // "…": Profile options. Share stays in the dock (only when the link opens
  // for anyone); the sheet holds Report profile.
  const openOptions = () =>
    confirmSheet.show({
      title: t('profile.options.title'),
      presentation: 'menu',
      actions: [{ label: t('profile.safety.report'), onPress: openReport }],
      cancelLabel: t('common.cancel'),
    });
  const onShare = () => {
    const url = buildTalentProfileUrl(load.data.id, load.data.slug);
    void shareTalentProfile(t('share.talentMessage', { name: load.data.displayName, url }));
  };
  const secondary: FloatingActionSecondary[] = [
    ...(saved === undefined
      ? []
      : [
          {
            key: 'save',
            // One fixed label; the selected state says whether it is saved.
            accessibilityLabel: t('talentSaved.saveA11y', { name: load.data.displayName }),
            selected: saved,
            icon: ({ color, selected }: { color: string; selected: boolean }) => (
              <BookmarkGlyph size={22} color={color} filled={selected} />
            ),
            onPress: toggleSave,
          },
        ]),
    ...(shareable
      ? [
          {
            key: 'share',
            accessibilityLabel: t('profile.shareTalentA11y', { name: load.data.displayName }),
            icon: ({ color }: { color: string }) => (
              <IconSymbol name="square.and.arrow.up" size={22} color={color} />
            ),
            onPress: onShare,
          },
        ]
      : []),
  ];

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {/* The native bar of the loading state goes; the page draws its own header. */}
      <RouterStack.Screen options={{ headerShown: false }} />
      <TalentProfileView
        profile={shown}
        mode={isPreview ? ProfileModes.Preview : ProfileModes.Producer}
        credits={{ items: load.data.credits, total: load.data.creditsTotal }}
        onBack={onBack}
        onMore={isPreview ? undefined : openOptions}
        onReport={isPreview ? undefined : openReport}
        bottomInset={barShown ? barInset.contentPadding : 0}
        scrollIndicatorInsets={barShown ? barInset.scrollIndicatorInsets : undefined}
        refreshing={refreshing}
        onRefresh={() => void onRefresh()}
      />
      {/* Invite is the producer's one committing action: the amber primary
          of the floating bar. "Applied" once every open role is taken. With
          no invite action (no open roles, a 404), Save stands alone. */}
      {barShown ? (
        <FloatingActionBar
          secondary={secondary}
          primary={
            inviteBar === 'none'
              ? undefined
              : inviteBar === 'applied'
              ? {
                  label: t('invitations.allTaken'),
                  accessibilityLabel: t('invitations.allTakenA11y'),
                  done: true,
                  onPress: () => undefined,
                }
              : {
                  label: t('invitations.inviteCta'),
                  accessibilityHint: t('invitations.inviteCtaA11y'),
                  onPress: () => setInviteOpen(true),
                }
          }
        />
      ) : null}
      {id && !isPreview ? (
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

export default withAuthRoute(TalentPublicProfileScreen);
