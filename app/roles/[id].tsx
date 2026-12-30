import { useFocusEffect, useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';

import {
  Button,
  ConfirmAnchor,
  DisclosureChevron,
  EmptyState,
  Hero,
  ListGroup,
  ListRow,
  Notice,
  RoundButton,
  ScreenHeader,
  Section,
  Stack,
  Surface,
  Tag,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { BookmarkGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, size, space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { isolate, numberRange } from '@/src/lib/bidi';
import { formatDay } from '@/src/lib/date-format';
import { roleDetailActions, shootFact, shootFactLine } from '@/src/lib/detail-layout';
import { getOpenRole, saveRole, unsaveRole } from '@/src/lib/discovery-client';
import { findMyInvitation, invitedByOf, recallInvitation, type InvitedBy } from '@/src/lib/invitation-note';
import { getProducerPublicProfile } from '@/src/lib/profile-client';
import { roleFitMismatches, talentFactsOf, type RoleFitMismatch } from '@/src/lib/role-fit';
import { formatLookRange, lookSummaryParts } from '@/src/lib/role-look';
import { getOwnTalentProfile } from '@/src/lib/talent-client';
import { cityLabel, locationLabel } from '@/src/lib/location-labels';
import type { TalentPublicView } from '@/src/shared/dto/talent';
import {
  PROJECT_FROM_ROLE,
  ROLE_INTENT_APPLY,
  roleAfterFailedRefresh,
  roleApplyState,
  shouldStartApplyIntent,
  takeApplyIntent,
} from '@/src/lib/role-apply-gate';
import { withTalentRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { DetailShell } from '@/src/screens/detail/DetailShell';
import { ProducerTrustRow } from '@/src/screens/detail/ProducerTrustRow';
import type { ProducerPublicProfile } from '@/src/shared/dto/credits';
import type { DiscoverRoleView } from '@/src/shared/dto/discovery';
import { formatEgp, payDisplayOf } from '@/src/lib/pay-display';
import { talentCategoryLabel } from '@/src/lib/talent-types';
import { useProjectTypeDisplay } from '@/src/store/project-types';

// =============================================================================
// Role details — one role and its project, for the talent.
// -----------------------------------------------------------------------------
// GET /v1/discover/roles/:id returns the role with its project joined.
// `projectId` in the route is accepted for old links and ignored.
//
// The design's page: Back, "Role details" and the round Save bookmark; the
// project's cover as a banner; the talent type chip, the role as the large
// title, the project (a link to its page) and "type · city · dates"; then
// opened from an invitation (`invitationId`), "Invited by {producer}" with
// the producer's note, whole (src/lib/invitation-note.ts); then
// "Casting brief" (one card: the description and the deciding facts:
// playing age, the look asked for, where, when, the fee, the deadline),
// "What to submit", "Project owner", the amber note and, in the page, the
// one action: Apply, View application once applied, or a disabled label
// once ended or closed (src/lib/detail-layout.ts). Withdraw lives on the
// application's own page.
//
// Apply checks the role against the talent's own profile first (a speed
// bump, never a gate), then pushes the apply screen (roles/[id]/apply).
// =============================================================================

/** How long a tap on Apply blocks a second one if the push does not land. */
const APPLY_GUARD_MS = 1000;
/** The cover banner's height (the design's 210 pt). */
const BANNER_HEIGHT = 210;
/** Press feedback on the project link (a text row, not a filled card). */
const PRESSED_OPACITY = 0.6;

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; role: DiscoverRoleView };

function RoleDetailScreen() {
  const { t, i18n } = useTranslation();
  const describeType = useProjectTypeDisplay();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  // projectId is no longer needed — the discovery endpoint joins the project
  // server-side and returns it inside DiscoverRoleView. Kept the route
  // accepting it (for backward-compat with deep links from the old flow)
  // but ignored at the screen level.
  // `applicationId` is passed by the talent's applications list so this
  // screen can double as the application detail (withdraw lives here — the
  // discovery payload carries the status but not the application's own id).
  // `intent=apply` (round 4): the project page's Apply buttons open the role
  // with the apply step started, once the role and the talent's profile are
  // in (so the fit check can run first).
  // `invitationId`: opened from an invitation's row (Invitations, the Roles
  // tab's Invited segment), so the page says who invited the talent and
  // shows the producer's note.
  const { id, applicationId, intent, invitationId } = useLocalSearchParams<{
    id: string;
    projectId?: string;
    applicationId?: string;
    intent?: string;
    invitationId?: string;
  }>();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  // ON-SET Phase 7: the trust card is fetched separately rather than
  // widened into DiscoverRoleProducer. Embedding six trust fields in the
  // feed row would ship them on every card of an infinite scroll where
  // none of them render; one extra request on a screen the user
  // deliberately opened is the cheaper trade.
  const [producer, setProducer] = useState<ProducerPublicProfile | null>(null);
  const [saving, setSaving] = useState(false);
  // The invitation this page was opened from: painted from the row just
  // tapped, else read from the pending list. Best-effort, like the trust
  // card: a failed read only leaves the line out.
  const [invitedBy, setInvitedBy] = useState<InvitedBy | null>(() => {
    const seen = invitationId ? recallInvitation(invitationId) : null;
    return seen && seen.roleId === id ? invitedByOf(seen) : null;
  });
  // Q1 (T-20): the talent's own facts, so the app can say "this role asked
  // for something you are not" BEFORE the apply screen. Best-effort and
  // nullable — a profile that fails to load costs a warning, never the
  // Apply button.
  const [ownProfile, setOwnProfile] = useState<TalentPublicView | null>(null);
  const [profileSettled, setProfileSettled] = useState(false);
  // The project page can also hand the intent back when it returns here
  // (role-apply-gate's queue), instead of stacking a second copy of this role.
  const [queuedIntent, setQueuedIntent] = useState(false);
  const applyIntentHandledRef = useRef(false);
  const focused = useIsFocused();
  const wasFocusedRef = useRef(false);
  const hasLoadedRef = useRef(false);

  const refresh = useCallback(async () => {
    if (!id) {
      setLoad({ status: 'error', message: t('roles.errors.body') });
      return;
    }
    try {
      // Single talent-side discovery endpoint — returns the role + embedded
      // project. Backend filters to PUBLISHED + open only, so a 404 means
      // the role isn't currently available (closed or project withdrawn).
      const role = await getOpenRole(id);
      setLoad({ status: 'ready', role });
      hasLoadedRef.current = true;
      // Best-effort: a producer profile that fails to load hides the trust
      // card. It must never block the role the talent came here to read.
      void getProducerPublicProfile(role.project.producer.id)
        .then(setProducer)
        .catch(() => setProducer(null));
      void getOwnTalentProfile()
        .then(setOwnProfile)
        .catch(() => setOwnProfile(null))
        .finally(() => setProfileSettled(true));
    } catch (err) {
      if (hasLoadedRef.current) {
        // A 404 on a re-read: the role closed while it was open here, so it
        // shows as closed with no Apply. Other failures keep it as it was.
        setLoad((prev) => {
          if (prev.status !== 'ready') return prev;
          const closed = roleAfterFailedRefresh(prev.role, err);
          return closed ? { status: 'ready', role: closed } : prev;
        });
      } else {
        const message =
          apiErrorCopy(err, t, { fallbackKey: 'roles.errors.body' });
        setLoad({ status: 'error', message });
      }
    }
  }, [id, t]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  useEffect(() => {
    if (!invitationId || recallInvitation(invitationId)) return;
    let live = true;
    findMyInvitation(invitationId)
      .then((invite) => {
        if (live && invite && invite.roleId === id) setInvitedBy(invitedByOf(invite));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [id, invitationId]);

  /**
   * Optimistic bookmark toggle — the label flips before the request lands
   * and reverts with a toast if the server disagrees. A save that waits on
   * a round-trip reads as a dead button.
   */
  const onToggleSave = async () => {
    if (load.status !== 'ready' || saving) return;
    const next = !load.role.savedByMe;
    setSaving(true);
    setLoad((prev) =>
      prev.status === 'ready'
        ? { ...prev, role: { ...prev.role, savedByMe: next } }
        : prev,
    );
    try {
      await (next ? saveRole(load.role.id) : unsaveRole(load.role.id));
    } catch (err) {
      setLoad((prev) =>
        prev.status === 'ready'
          ? { ...prev, role: { ...prev.role, savedByMe: !next } }
          : prev,
      );
      toast.showError(
        apiErrorCopy(err, t, { fallbackKey: 'search.saved.error' }),
      );
    } finally {
      setSaving(false);
    }
  };

  // Q1 (T-20): a talent could apply to a role whose stated requirements they
  // do not meet in two taps — "Female, 31" into a role written "Male, 20–50"
  // — with no warning and no mismatch chip, even though the search list
  // computes a match score. This is a speed bump, not a gate: the producer
  // wrote a brief, not a rule, and casting against the brief is normal.
  //
  // The talent's gender comes from the owner-only field on /talents/me
  // (null on a server that does not send it yet, which skips that half).
  // Production round 2 (decision 14): the role's height / weight range is
  // checked against the same profile read; a blank value is never warned.
  const mismatches: RoleFitMismatch[] =
    load.status === 'ready' && ownProfile
      ? roleFitMismatches(
          talentFactsOf(ownProfile),
          {
            gender: load.role.gender,
            ageMin: load.role.ageMin,
            ageMax: load.role.ageMax,
            heightMinCm: load.role.heightMinCm,
            heightMaxCm: load.role.heightMaxCm,
            weightMinKg: load.role.weightMinKg,
            weightMaxKg: load.role.weightMaxKg,
          },
        )
      : [];

  const describeMismatch = (m: RoleFitMismatch): string => {
    if (m.kind === 'gender') {
      return t('applications.fit.gender', {
        gender: t(`projects.role.genderOptions.${m.required}`, {
          defaultValue: m.required,
        }),
      });
    }
    if (m.kind === 'ageBelow') {
      return t('applications.fit.ageBelow', { bound: m.bound, age: m.age });
    }
    if (m.kind === 'ageAbove') {
      return t('applications.fit.ageAbove', { bound: m.bound, age: m.age });
    }
    // Height / weight: the range as the role page words it, and the value
    // the talent's own profile gives.
    return t(`applications.fit.${m.kind}`, {
      range: formatLookRange(m.kind, m.min, m.max, t),
      value: m.value,
    });
  };

  // One push per tap: a double tap must not stack two apply screens. The
  // guard lifts on focus and blur, and after a moment by itself, so a push
  // that never happened cannot leave Apply dead.
  const applyPushedRef = useRef(false);
  const applyGuardTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useFocusEffect(
    useCallback(() => {
      applyPushedRef.current = false;
      return () => {
        applyPushedRef.current = false;
      };
    }, []),
  );
  useEffect(
    () => () => {
      if (applyGuardTimer.current) clearTimeout(applyGuardTimer.current);
    },
    [],
  );
  const openApply = () => {
    if (applyPushedRef.current) return;
    applyPushedRef.current = true;
    if (applyGuardTimer.current) clearTimeout(applyGuardTimer.current);
    applyGuardTimer.current = setTimeout(() => {
      applyPushedRef.current = false;
    }, APPLY_GUARD_MS);
    router.push({ pathname: '/roles/[id]/apply', params: { id: id as string } } as never);
  };

  // `anchor`: the Apply button when it was tapped; an apply queued by the
  // project page has none, and asks from the bottom centre.
  const onApplyPressed = (anchor?: string) => {
    if (mismatches.length === 0) {
      openApply();
      return;
    }
    confirmSheet.show({
      anchor,
      title: t('applications.fit.title'),
      message: mismatches.map(describeMismatch).join('\n'),
      actions: [
        {
          label: t('applications.fit.applyAnyway'),
          variant: 'primary',
          onPress: openApply,
        },
      ],
      cancelLabel: t('common.cancel'),
    });
  };

  // Take an intent queued by the project page each time this screen regains
  // focus (it went back here rather than pushing a copy).
  useFocusEffect(
    useCallback(() => {
      if (id && takeApplyIntent(id)) {
        applyIntentHandledRef.current = false;
        setQueuedIntent(true);
      }
    }, [id]),
  );
  // Leaving the screen (blur) before the auto-start ran cancels it, so no
  // apply screen opens over another screen. Unmounting cancels it by itself.
  useEffect(() => {
    if (focused) {
      wasFocusedRef.current = true;
    } else if (wasFocusedRef.current) {
      applyIntentHandledRef.current = true;
      setQueuedIntent(false);
    }
  }, [focused]);

  // Started once per visit, and only for a role the talent can still apply
  // to (src/lib/role-apply-gate.ts).
  const intentRole =
    load.status === 'ready'
      ? {
          myApplicationStatus: load.role.myApplicationStatus,
          shootEnd: load.role.project.shootEnd,
          applyDeadline: load.role.project.applyDeadline,
          closedAt: load.role.closedAt,
        }
      : null;
  const effectiveIntent = queuedIntent ? ROLE_INTENT_APPLY : intent;
  const roleLoaded = intentRole !== null;
  useEffect(() => {
    if (
      !shouldStartApplyIntent({
        intent: effectiveIntent,
        role: intentRole,
        profileSettled,
        focused,
        handled: applyIntentHandledRef.current,
      })
    ) {
      return;
    }
    applyIntentHandledRef.current = true;
    setQueuedIntent(false);
    onApplyPressed();
    // Keyed on the inputs that can change the answer; onApplyPressed is
    // rebuilt every render and the ref makes this fire once per visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    effectiveIntent,
    intentRole?.myApplicationStatus,
    intentRole?.shootEnd,
    intentRole?.applyDeadline,
    roleLoaded,
    profileSettled,
    focused,
  ]);

  const goBack = () => safeBack(router, '/(tabs)/explore');

  const header = <ScreenHeader title={t('roles.detail.title')} onBack={goBack} />;


  if (load.status === 'loading') {
    return (
      <DetailShell>
        <View style={{ paddingHorizontal: space[4], paddingTop: space[2] }}>{header}</View>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} accessibilityLabel={t('common.loading')} />
        </View>
      </DetailShell>
    );
  }

  if (load.status === 'error') {
    return (
      <DetailShell>
        <View style={{ paddingHorizontal: space[4], paddingTop: space[2] }}>{header}</View>
        <View style={{ paddingHorizontal: space[4], paddingTop: space[4] }}>
          <EmptyState message={load.message} action={{ label: t('common.back'), onPress: goBack }} />
        </View>
      </DetailShell>
    );
  }

  const { role } = load;
  const project = role.project;
  // Q1 (T-18): the discovery endpoint's "open" filter is `closedAt: null`
  // and nothing else, so a call whose shoot finished in June is still
  // served in September. One gate for the Apply button and the intent=apply
  // auto-start (role-apply-gate): applied, shoot ended, deadline passed, or
  // open.
  const applyState = roleApplyState({
    myApplicationStatus: role.myApplicationStatus,
    shootEnd: project.shootEnd,
    applyDeadline: project.applyDeadline,
    closedAt: role.closedAt,
  });
  const actions = roleDetailActions({
    applyState,
    myApplicationStatus: role.myApplicationStatus,
    applicationId,
  });

  // The deciding facts, once, in the brief card.
  const shoot = shootFact(project, lang);
  const placeText = locationLabel(project.city, project.governorate, lang);
  const city = project.city?.trim();
  // "Drama · Cairo · February": type, city, the shoot dates.
  const metaLine = [describeType(project).label, city ? cityLabel(city, lang) : null, shoot?.span ?? null]
    .filter(Boolean)
    .join(' · ');
  const playingAge =
    role.ageMin !== null || role.ageMax !== null ? formatAgeRange(role.ageMin, role.ageMax, t) : null;
  // "170–185 cm · up to 85 kg": only when the role asks for a look.
  const look = lookSummaryParts(role, t).join(' · ');

  // `from=role`: the project page may come back here (with the apply intent)
  // instead of pushing a second copy of this role.
  const openProject = () =>
    router.push({
      pathname: '/roles/project/[id]',
      params: { id: role.id, from: PROJECT_FROM_ROLE },
    } as never);

  const openProducer = () =>
    router.push({
      pathname: '/profiles/producer/[id]',
      params: { id: project.producer.id },
    } as never);

  // Once applied, the button opens the application (its timeline holds
  // Withdraw); the list hands its id over, else the list itself opens.
  const openApplication = () =>
    applicationId
      ? router.push({ pathname: '/my-applications/[id]', params: { id: applicationId } } as never)
      : router.push('/my-applications' as never);

  const savedLabel = role.savedByMe ? t('search.saved.remove') : t('search.saved.add');

  return (
    <DetailShell>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: space[12],
          gap: space[6],
        }}
      >
        {/* Back, the title, and Save as the round bookmark (the design's
            header): saving is a toggle, never the page's action. */}
        <ScreenHeader
          title={t('roles.detail.title')}
          onBack={goBack}
          actions={
            <RoundButton
              accessibilityLabel={savedLabel}
              accessibilityState={{ selected: role.savedByMe, busy: saving }}
              onPress={() => void onToggleSave()}
            >
              {({ color }) => <BookmarkGlyph size={size.icon} color={color} filled={role.savedByMe} />}
            </RoundButton>
          }
        />

        {/* The banner, the talent type, the role, its project, the line. */}
        <Stack gap={3}>
          {project.coverUrl ? (
            <Hero source={{ uri: project.coverUrl }} accessibilityLabel={project.title} height={BANNER_HEIGHT} />
          ) : null}
          <Tag
            label={talentCategoryLabel(t, role.category)}
            tone="accent"
            alignSelf="flex-start"
          />
          <Text variant="largeTitle" accessibilityRole="header" uiDirection>
            {role.title}
          </Text>
          {/* The project name opens the project page with every role on it. */}
          <Pressable
            onPress={openProject}
            accessibilityRole="link"
            accessibilityLabel={t('roles.project.openA11y', { title: project.title })}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: space[1],
              minHeight: MIN_TOUCH_TARGET,
              opacity: pressed ? PRESSED_OPACITY : 1,
            })}
          >
            <Text variant="headline" numberOfLines={2} uiDirection style={{ flexShrink: 1 }}>
              {project.title}
            </Text>
            <DisclosureChevron />
          </Pressable>
          {metaLine ? (
            <Text variant="callout" tone="secondary" uiDirection>
              {metaLine}
            </Text>
          ) : null}
          {/* Ended or closed: the button names it; the reason reads here. */}
          {actions.primary === 'ended' ||
          actions.primary === 'closed' ||
          actions.primary === 'unavailable' ? (
            <Text variant="callout" tone="secondary">
              {actions.primary === 'ended'
                ? t('search.endedBody')
                : actions.primary === 'unavailable'
                  ? t('common.errors.codes.roleNotOpen')
                  : t('roles.detail.closedBody')}
            </Text>
          ) : null}
        </Stack>

        {/* Opened from an invitation: who sent it, and their note whole
            (at most 300 characters; the row clamps it, this does not). */}
        {invitedBy ? (
          <ListGroup>
            <ListRow
              icon="paperplane.fill"
              title={t('invitations.invitedBy', {
                producer: isolate(invitedBy.producer ?? t('invitations.unknownProducer')),
              })}
              subtitle={invitedBy.note ? t('invitations.noteQuote', { note: isolate(invitedBy.note) }) : undefined}
            />
          </ListGroup>
        ) : null}

        {/* One card: the brief, then the facts that decide. */}
        <Section title={t('roles.detail.brief')}>
          <ListGroup>
            {role.description ? (
              <View key="brief" style={{ paddingHorizontal: space[4], paddingVertical: space[4] }}>
                <Text variant="body" uiDirection>
                  {role.description}
                </Text>
              </View>
            ) : null}
            {playingAge ? (
              <ListRow key="age" kind="fact" title={t('roles.detail.playingAge')} value={playingAge} />
            ) : null}
            {look ? <ListRow key="look" kind="fact" title={t('roles.req.look')} value={look} /> : null}
            {placeText ? (
              <ListRow key="where" kind="fact" title={t('roles.detail.location')} value={placeText} />
            ) : null}
            {shoot ? (
              <ListRow
                key="shoot"
                kind="fact"
                title={t('bookings.shootDatesLabel')}
                value={shootFactLine(shoot, t)}
              />
            ) : null}
            <ListRow key="pay" kind="fact" title={t('roles.detail.compensation')} value={payLabel(role, lang, t)} />
            {project.applyDeadline ? (
              <ListRow
                key="deadline"
                kind="fact"
                title={t('roles.detail.deadline')}
                value={formatDay(project.applyDeadline, lang)}
              />
            ) : null}
          </ListGroup>
        </Section>

        <Section title={t('roles.detail.whatToSubmit')}>
          <Surface padding={4}>
            <Text variant="callout">{t('roles.detail.whatToSubmitBody')}</Text>
          </Surface>
        </Section>

        <Section title={t('roles.detail.owner')}>
          <ProducerTrustRow
            name={project.producer.companyName}
            verified={project.producer.verified}
            profile={producer}
            onPress={openProducer}
          />
        </Section>

        {/* The closing note, then the page's one action, in the page. */}
        <Stack gap={3}>
          <Notice message={t('roles.detail.payNote')} />
          {actions.primary === 'apply' ? (
            <ConfirmAnchor id="apply">
              <Button
                label={t('roles.detail.applyCta')}
                accessibilityHint={t('roles.detail.freeToApply')}
                variant="primary"
                fullWidth
                onPress={() => onApplyPressed('apply')}
              />
            </ConfirmAnchor>
          ) : actions.primary === 'applied' ? (
            <Button
              label={t('roles.detail.viewApplication')}
              variant="primary"
              fullWidth
              onPress={openApplication}
            />
          ) : (
            <Button
              label={actions.primary === 'ended' ? t('search.endedTitle') : t('roles.detail.closedTitle')}
              variant="primary"
              fullWidth
              disabled
              onPress={() => undefined}
            />
          )}
        </Stack>
      </ScrollView>
    </DetailShell>
  );
}

function formatAgeRange(
  min: number | null,
  max: number | null,
  t: (key: string, opts?: Record<string, unknown>) => string,
): string {
  if (min !== null && max !== null) return numberRange(min, max);
  if (min !== null) return t('roles.req.ageFrom', { age: min });
  return t('roles.req.ageUpTo', { age: max });
}

/** The fee as text the producer wrote, or the localised pay status. */
function payLabel(
  role: DiscoverRoleView,
  lang: 'en' | 'ar',
  t: (key: string) => string,
): string {
  const pay = payDisplayOf(role.payStatus, role.payAmountEgp);
  return pay.kind === 'amount'
    ? formatEgp(pay.amountEgp, lang)
    : t(`projects.role.payStatus.${pay.status}`);
}

export default withTalentRoute(RoleDetailScreen);
