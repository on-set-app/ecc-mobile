import { useFocusEffect, useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';

import {
  Button,
  DisclosureChevron,
  FloatingActionBar,
  Hero,
  ListGroup,
  ListRow,
  ScreenHeader,
  Section,
  Stack,
  Surface,
  Tag,
  Text,
  useConfirmSheet,
  useFloatingActionBarInset,
  useToast,
  type FloatingActionPrimary,
  type FloatingActionSecondary,
} from '@/src/design/components';
import { BookmarkGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, size, space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { withdrawApplication } from '@/src/lib/application-client';
import { formatDay } from '@/src/lib/date-format';
import { roleDetailActions, roleMatchNote, shootFact, shootFactLine } from '@/src/lib/detail-layout';
import { visibleMatchTier } from '@/src/lib/discover-chips';
import { getOpenRole, saveRole, unsaveRole } from '@/src/lib/discovery-client';
import { getProducerPublicProfile } from '@/src/lib/profile-client';
import { roleFitMismatches, talentFactsOf, type RoleFitMismatch } from '@/src/lib/role-fit';
import { formatLookRange } from '@/src/lib/role-look';
import { getOwnTalentProfile } from '@/src/lib/talent-client';
import { cityLabel, locationLabel } from '@/src/lib/location-labels';
import type { TalentPublicView } from '@/src/shared/dto/talent';
import {
  PROJECT_FROM_ROLE,
  ROLE_INTENT_APPLY,
  roleApplyState,
  shouldStartApplyIntent,
  takeApplyIntent,
} from '@/src/lib/role-apply-gate';
import { withTalentRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { DetailShell } from '@/src/screens/detail/DetailShell';
import { ProducerTrustRow } from '@/src/screens/detail/ProducerTrustRow';
import { RoleRequirements } from '@/src/screens/search/RoleRequirements';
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
// Back and "Role details" drawn in the page; the project's cover when it has
// one; the lead card (the talent type, the role, the project as a link to
// its page, the project type and city, the match and apply-by line); then
// "Casting brief" (the description and the deciding facts: where, when,
// the fee, the deadline), "Who they want", "What to submit" and "Project
// owner". The floating bar holds Save and the one amber Apply, or an inert
// label once applied, ended or closed (src/lib/detail-layout.ts).
//
// Apply checks the role against the talent's own profile first (a speed
// bump, never a gate), then pushes the apply screen (roles/[id]/apply).
// =============================================================================

/** How long a tap on Apply blocks a second one if the push does not land. */
const APPLY_GUARD_MS = 1000;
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
  const { id, applicationId, intent } = useLocalSearchParams<{
    id: string;
    projectId?: string;
    applicationId?: string;
    intent?: string;
  }>();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const barInset = useFloatingActionBarInset();

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  // ON-SET Phase 7: the trust card is fetched separately rather than
  // widened into DiscoverRoleProducer. Embedding six trust fields in the
  // feed row would ship them on every card of an infinite scroll where
  // none of them render; one extra request on a screen the user
  // deliberately opened is the cheaper trade.
  const [producer, setProducer] = useState<ProducerPublicProfile | null>(null);
  const [saving, setSaving] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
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
      if (!hasLoadedRef.current) {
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

  const onApplyPressed = () => {
    if (mismatches.length === 0) {
      openApply();
      return;
    }
    confirmSheet.show({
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

  // T-21 — withdrawing is destructive and irreversible (the unique
  // (role, talent) pair blocks a re-apply), so it goes through the ON-SET
  // confirm sheet rather than firing on the first tap.
  const onWithdraw = () => {
    if (!applicationId || withdrawing) return;
    confirmSheet.show({
      title: t('applications.withdrawConfirmTitle'),
      message: t('applications.withdrawConfirmBody'),
      cancelLabel: t('common.cancel'),
      actions: [
        {
          label: t('applications.withdrawCta'),
          variant: 'destructive',
          onPress: () => {
            void (async () => {
              setWithdrawing(true);
              try {
                await withdrawApplication(applicationId);
                toast.showSuccess(t('applications.withdrawSuccess'));
                // Back to the applications list, which refetches on focus.
                safeBack(router, '/my-applications');
              } catch (err) {
                toast.showError(
                  apiErrorCopy(err, t, { fallbackKey: 'applications.errors.withdrawFailed' }),
                );
              } finally {
                setWithdrawing(false);
              }
            })();
          },
        },
      ],
    });
  };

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
        <View
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[5] }}
          accessibilityLiveRegion="polite"
        >
          <Stack gap={4} style={{ alignItems: 'center' }}>
            <Text variant="title3" tone="primary" align="center">
              {t('roles.errors.title')}
            </Text>
            <Text variant="callout" tone="secondary" align="center">
              {load.message}
            </Text>
            <Button label={t('common.back')} variant="secondary" size="md" onPress={goBack} />
          </Stack>
        </View>
      </DetailShell>
    );
  }

  const { role } = load;
  const project = role.project;
  const matchTier = visibleMatchTier(role.matchPct, {
    genderMismatch: mismatches.some((m) => m.kind === 'gender'),
  });
  // Q1 (T-18): the discovery endpoint's "open" filter is `closedAt: null`
  // and nothing else, so a call whose shoot finished in June is still
  // served in September — and used to be served with "Apply for this role"
  // under it. Applying to a shoot that has happened wastes the talent's
  // time and puts a dead row in the producer's inbox. Anything else the
  // server considers non-open would also land here.
  // One gate for the Apply button and the intent=apply auto-start
  // (role-apply-gate): applied, shoot ended, deadline passed, or open.
  const applyState = roleApplyState({
    myApplicationStatus: role.myApplicationStatus,
    shootEnd: project.shootEnd,
    applyDeadline: project.applyDeadline,
  });
  const actions = roleDetailActions({
    applyState,
    myApplicationStatus: role.myApplicationStatus,
    applicationId,
  });
  const matchNote = roleMatchNote({
    applyState,
    tier: matchTier,
    applyDeadline: project.applyDeadline,
  });

  // The deciding facts, once, under the brief.
  const shoot = shootFact(project, lang);
  const placeText = locationLabel(project.city, project.governorate, lang);
  const city = project.city?.trim();
  const metaLine = [describeType(project).label, city ? cityLabel(city, lang) : null]
    .filter(Boolean)
    .join(' · ');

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

  const statusLabel = role.myApplicationStatus
    ? t(`applications.status.${role.myApplicationStatus}`, { defaultValue: role.myApplicationStatus })
    : '';
  // The floating bar's primary: Apply while open; otherwise an inert label
  // that says why (applied with its status, shoot over, applications closed).
  const primary: FloatingActionPrimary =
    actions.primary === 'apply'
      ? {
          label: t('applications.applyCta'),
          accessibilityHint: t('roles.detail.freeToApply'),
          onPress: onApplyPressed,
        }
      : actions.primary === 'applied'
        ? {
            label: `${t('applications.alreadyAppliedLabel')} · ${statusLabel}`,
            done: true,
            onPress: () => undefined,
          }
        : {
            label: actions.primary === 'ended' ? t('search.endedTitle') : t('roles.detail.closedTitle'),
            disabled: true,
            onPress: () => undefined,
          };
  const saveItem: FloatingActionSecondary = {
    key: 'save',
    accessibilityLabel: role.savedByMe ? t('search.saved.remove') : t('search.saved.add'),
    selected: role.savedByMe,
    onPress: () => void onToggleSave(),
    icon: ({ color, selected }) => <BookmarkGlyph size={size.iconLg} color={color} filled={selected} />,
  };

  return (
    <DetailShell dock={<FloatingActionBar primary={primary} secondary={[saveItem]} />}>
      <ScrollView
        scrollIndicatorInsets={barInset.scrollIndicatorInsets}
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: barInset.contentPadding,
          gap: space[4],
        }}
      >
        {header}

        {project.coverUrl ? (
          <Hero source={{ uri: project.coverUrl }} accessibilityLabel={project.title} />
        ) : null}

        {/* The lead card: the talent type, the role, its project, the match. */}
        <Surface padding={4} style={{ gap: space[3] }}>
          <Tag
            label={talentCategoryLabel(t, role.category)}
            tone="accent"
            alignSelf="flex-start"
          />
          <View style={{ gap: space[1] }}>
            <Text variant="title1" accessibilityRole="header" uiDirection>
              {role.title}
            </Text>
            {/* The project name links to the project page with every role on it. */}
            <Pressable
              onPress={openProject}
              accessibilityRole="link"
              accessibilityLabel={t('roles.project.openA11y', { title: project.title })}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: space[2],
                minHeight: MIN_TOUCH_TARGET,
                opacity: pressed ? PRESSED_OPACITY : 1,
              })}
            >
              <Text variant="headline" tone="secondary" numberOfLines={2} uiDirection style={{ flexShrink: 1 }}>
                {project.title}
              </Text>
              <DisclosureChevron />
            </Pressable>
            {metaLine ? (
              <Text variant="subhead" tone="secondary" uiDirection>
                {metaLine}
              </Text>
            ) : null}
          </View>
          {matchNote ? (
            <View style={{ gap: space[1] }}>
              {matchNote.tier ? (
                <Text variant="headline" tone={matchNote.tier === 'STRONG' ? 'accent' : 'secondary'}>
                  {matchNote.tier === 'STRONG' ? t('search.match.strong') : t('search.match.good')}
                </Text>
              ) : null}
              {matchNote.applyBy ? (
                <Text variant="callout" tone="secondary">
                  {t('search.deadline.applyBy', { date: formatDay(matchNote.applyBy, lang) })}
                </Text>
              ) : null}
            </View>
          ) : null}
          {/* Ended or closed: the bar names it; the reason reads here. */}
          {actions.primary === 'ended' || actions.primary === 'closed' ? (
            <Text variant="callout" tone="secondary">
              {actions.primary === 'ended' ? t('search.endedBody') : t('roles.detail.closedBody')}
            </Text>
          ) : null}
        </Surface>

        {/* Withdraw is offered only while the application is still live and
            only when the list handed us its id. Destructive, so a row in
            the page, never in the floating bar. */}
        {actions.canWithdraw ? (
          <ListGroup>
            <ListRow
              title={t('applications.withdrawCta')}
              tone="danger"
              chevron={false}
              disabled={withdrawing}
              onPress={onWithdraw}
            />
          </ListGroup>
        ) : null}

        <Section title={t('roles.detail.brief')}>
          {role.description ? (
            <Surface padding={4}>
              <Text variant="body" uiDirection>
                {role.description}
              </Text>
            </Surface>
          ) : null}
          <ListGroup>
            {placeText ? (
              <ListRow kind="fact" title={t('offerCard.whereLabel')} value={placeText} />
            ) : null}
            {shoot ? (
              <ListRow kind="fact" title={t('bookings.shootDatesLabel')} value={shootFactLine(shoot, t)} />
            ) : null}
            <ListRow kind="fact" title={t('bookings.payLabel')} value={payLabel(role, lang, t)} />
            {project.applyDeadline ? (
              <ListRow
                kind="fact"
                title={t('roles.detail.deadline')}
                value={formatDay(project.applyDeadline, lang)}
              />
            ) : null}
          </ListGroup>
        </Section>

        <Section title={t('roles.detail.whoTheyWant')}>
          <RoleRequirements role={role} lang={lang} />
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

        <View style={{ gap: space[2], paddingHorizontal: space[1] }}>
          <Text variant="footnote" tone="secondary">
            {t('roles.detail.payNote')}
          </Text>
          {producer?.paidOnTimePct != null ? (
            <Text variant="footnote" tone="secondary">
              {t('roles.detail.paidOnTimeNote')}
            </Text>
          ) : null}
          <Text variant="footnote" tone="secondary">
            {actions.primary === 'apply' ? t('roles.project.footnote') : t('roles.detail.addressNote')}
          </Text>
        </View>
      </ScrollView>
    </DetailShell>
  );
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
