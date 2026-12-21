import { useFocusEffect, useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import {
  Button,
  DisclosureChevron,
  FloatingActionBar,
  HeaderTextButton,
  ListGroup,
  ListRow,
  Stack,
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
import {
  fontFamilyFor,
  MIN_TOUCH_TARGET,
  radius,
  size,
  space,
  typography,
} from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { applyToRole, withdrawApplication } from '@/src/lib/application-client';
import { redactedFields } from '@/src/lib/redaction-notice';
import { formatDay } from '@/src/lib/date-format';
import { detailFactCells, roleDetailActions, roleMatchNote, shootFact } from '@/src/lib/detail-layout';
import { visibleMatchTier } from '@/src/lib/discover-chips';
import { getOpenRole, saveRole, unsaveRole } from '@/src/lib/discovery-client';
import { getProducerPublicProfile } from '@/src/lib/profile-client';
import {
  APPLICATION_ERROR_CODES,
  APPLY_PRODUCER_BLOCKED_COPY_KEY,
  isApplyProducerBlockedError,
} from '@/src/lib/application-error-codes';
import { roleFitMismatches, talentFactsOf, type RoleFitMismatch } from '@/src/lib/role-fit';
import { formatLookRange } from '@/src/lib/role-look';
import { getOwnTalentProfile } from '@/src/lib/talent-client';
import { locationLabel } from '@/src/lib/location-labels';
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
import { CONSENT_TICKS_FOR } from '@/src/lib/consent-ticks';
import { ConsentTicks, useConsentTicks } from '@/src/screens/consents/ConsentTicks';
import type { ConsentItem } from '@/src/shared/dto/consent';
import { DetailSection, FactsRow, SectionCard } from '@/src/screens/detail/DetailCards';
import { DetailTopBar, useDetailTopInset } from '@/src/screens/detail/DetailTopBar';
import { ProducerTrustRow } from '@/src/screens/detail/ProducerTrustRow';
import { ConflictNotice } from '@/src/screens/schedule/ConflictNotice';
import { RoleRequirements } from '@/src/screens/search/RoleRequirements';
import type { ConflictInfo } from '@/src/shared/dto/availability';
import type { ProducerPublicProfile } from '@/src/shared/dto/credits';
import type { DiscoverRoleView } from '@/src/shared/dto/discovery';
import { noteApplicationSent } from '@/src/screens/notifications/use-notifications-off-tip';
import { formatEgp, payDisplayOf } from '@/src/lib/pay-display';
import { useProjectTypeDisplay } from '@/src/store/project-types';

// =============================================================================
// Talent role detail — Sprint 4.
// -----------------------------------------------------------------------------
// Shows a single role + parent project context. The talent decides whether
// to apply from this screen. Apply opens a modal sheet for an optional
// cover note (≤ 500 chars), then POSTs to the role's applications
// endpoint. On success → routes to the talent's "my applications" tab.
//
// Note: this screen needs the role + project together. The backend doesn't
// yet expose a public `GET /v1/roles/:id` endpoint — we fetch the parent
// project via `GET /v1/projects/:id` (which is currently producer-only) and
// extract the role. For Sprint 4 we route via params, passing the project
// id alongside the role id; Sprint 5 will add a proper public role endpoint.
//
// Layout (UI pass, RoleDetail board): round Back floating on top; the lead
// card (project type, role title, project link, who's casting, the Pay /
// Shoot / Where facts); the match card (tier, apply-by); About the role; Who
// they want. The floating bar holds Save and the one amber Apply, or an inert
// label once applied, ended or closed (src/lib/detail-layout.ts).
// =============================================================================

const NOTE_MAX = 500;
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
  // Room for the floating round buttons on top and the action bar below.
  const topInset = useDetailTopInset();
  const barInset = useFloatingActionBarInset();

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  // ON-SET Phase 7: the trust card is fetched separately rather than
  // widened into DiscoverRoleProducer. Embedding six trust fields in the
  // feed row would ship them on every card of an infinite scroll where
  // none of them render; one extra request on a screen the user
  // deliberately opened is the cheaper trade.
  const [producer, setProducer] = useState<ProducerPublicProfile | null>(null);
  const [saving, setSaving] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  // Q1 (T-20): the talent's own facts, so the app can say "this role asked
  // for something you are not" BEFORE the apply sheet. Best-effort and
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

  const onApplyPressed = () => {
    if (mismatches.length === 0) {
      setSheetOpen(true);
      return;
    }
    confirmSheet.show({
      title: t('applications.fit.title'),
      message: mismatches.map(describeMismatch).join('\n'),
      actions: [
        {
          label: t('applications.fit.applyAnyway'),
          variant: 'primary',
          onPress: () => setSheetOpen(true),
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
  // sheet opens over another screen. Unmounting cancels it by itself.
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

  const onSubmit = async (consents: ConsentItem[] | undefined) => {
    if (!id || submitting) return;
    setSubmitting(true);
    try {
      const sentNote = note.trim() || undefined;
      const application = await applyToRole(id, {
        note: sentNote,
        selectedMediaIds: [],
        consents,
      });
      setSheetOpen(false);
      setNote('');
      // T-20: applying used to drop the talent on /applications with no
      // acknowledgement at all, which reads as a screen that lost the tap.
      // A note whose contact details were hidden says so (QA 2026-11-02).
      if (redactedFields({ note: sentNote }, { note: application.note }).length > 0) {
        toast.showInfo(t('applications.applySuccessRedacted'));
      } else {
        toast.showSuccess(t('applications.applySuccess'));
      }
      // C2: the applications tab may now offer its notifications-off tip.
      noteApplicationSent();
      // Route to "my applications" so talent sees their newly-submitted app.
      router.replace('/my-applications' as never);
    } catch (err) {
      if (isApplyProducerBlockedError(err)) {
        // Step 2: the talent blocked this producer. Say so, and offer the
        // way back (unblocking lets them apply again).
        setSheetOpen(false);
        toast.showError(t(APPLY_PRODUCER_BLOCKED_COPY_KEY), {
          action: {
            label: t('blockedList.title'),
            onPress: () => router.push('/blocked-accounts' as never),
          },
        });
      } else if (err instanceof ApiError && err.code === APPLICATION_ERROR_CODES.NotAllowed) {
        toast.showError(t('applications.errors.notAllowed'));
      } else {
        // APPLICATION_EXISTS, ROLE_NOT_OPEN (deadline passed, call closed,
        // producer gone) and the rest map to localized copy.
        toast.showError(apiErrorCopy(err, t, { fallbackKey: 'applications.errors.applyFailed' }));
        if (err instanceof ApiError && err.code === APPLICATION_ERROR_CODES.RoleNotOpen) {
          setSheetOpen(false);
          void refresh();
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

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

  if (load.status === 'loading') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <DetailTopBar onBack={goBack} />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      </View>
    );
  }

  if (load.status === 'error') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <DetailTopBar onBack={goBack} />
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: space[5],
          }}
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
      </View>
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

  // The deciding facts, once: pay · shoot · where (RoleDetail board).
  const shoot = shootFact(project, lang);
  const placeText = locationLabel(project.city, project.governorate, lang);
  const facts = detailFactCells({ pay: payLabel(role, lang, t), shoot, place: placeText }, t);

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
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <DetailTopBar onBack={goBack} />
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        scrollIndicatorInsets={barInset.scrollIndicatorInsets}
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: topInset,
          paddingBottom: barInset.contentPadding,
          gap: space[5],
        }}
      >
        {/* The lead card: type, title, project, who's casting, the facts. */}
        <SectionCard gap={4}>
          <Tag label={describeType(project).label} alignSelf="flex-start" />
          <View style={{ gap: space[1] }}>
            <Text variant="title1" accessibilityRole="header" uiDirection>
              {role.title}
            </Text>
            {/* Round 4: projects have no photo or video. The project name is
                a link to the project page with every role on it. */}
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
          </View>
          <ProducerTrustRow
            name={project.producer.companyName}
            verified={project.producer.verified}
            profile={producer}
            onPress={openProducer}
          />
          <FactsRow cells={facts} />
        </SectionCard>

        {matchNote ? (
          <SectionCard gap={1}>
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
          </SectionCard>
        ) : null}

        {/* Ended or closed: the bar names it; the reason reads here. */}
        {actions.primary === 'ended' || actions.primary === 'closed' ? (
          <SectionCard gap={1}>
            <Text variant="callout" tone="secondary">
              {actions.primary === 'ended' ? t('search.endedBody') : t('roles.detail.closedBody')}
            </Text>
          </SectionCard>
        ) : null}

        {/* T-21 — withdraw is only offered while the application is still
            live and only when the list handed us its id. Destructive, so a
            solid row in the page, never in the floating bar. */}
        {actions.canWithdraw ? (
          <ListGroup>
            <ListRow
              title={t('roles.detail.withdraw')}
              tone="danger"
              chevron={false}
              disabled={withdrawing}
              onPress={onWithdraw}
            />
          </ListGroup>
        ) : null}

        {role.description ? (
          <DetailSection title={t('roles.detail.about')}>
            <SectionCard>
              <Text variant="body" uiDirection>
                {role.description}
              </Text>
            </SectionCard>
          </DetailSection>
        ) : null}

        <DetailSection title={t('roles.detail.whoTheyWant')}>
          <RoleRequirements role={role} lang={lang} />
        </DetailSection>

        <View style={{ gap: space[2], paddingHorizontal: space[1] }}>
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

      <FloatingActionBar primary={primary} secondary={[saveItem]} />

      <ApplySheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        note={note}
        onNoteChange={setNote}
        submitting={submitting}
        onSubmit={onSubmit}
        conflict={role.conflict}
        context={`${role.title} · ${project.title}`}
      />
    </View>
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

// =============================================================================
// ApplySheet — the high-stakes commit sheet (T-07): Cancel leading, the title,
// one big footer button. The role it is for sits under the title once.
// =============================================================================
function ApplySheet({
  visible,
  onClose,
  note,
  onNoteChange,
  submitting,
  onSubmit,
  conflict,
  context,
}: {
  visible: boolean;
  onClose: () => void;
  note: string;
  onNoteChange: (next: string) => void;
  submitting: boolean;
  onSubmit: (consents: ConsentItem[] | undefined) => void;
  conflict: ConflictInfo | null;
  context: string;
}) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  // Contract B5: the two apply ticks; Send waits for both. They clear
  // whenever the sheet closes, however it closed (Cancel, a sent
  // application, or a refusal that closes it), never on a failed send.
  const ticks = useConsentTicks(CONSENT_TICKS_FOR.apply);
  const [wasVisible, setWasVisible] = useState(visible);
  if (wasVisible !== visible) {
    setWasVisible(visible);
    if (!visible) ticks.reset();
  }
  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
      statusBarTranslucent
    >
      {/* The avoider wraps the whole modal viewport so the bottom-anchored
          sheet rises with the keyboard instead of sitting behind it. */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        {/* The scrim is a sibling behind the sheet, not its parent: a
            button wrapping the sheet hid every control in it from
            VoiceOver and nested <button>s on web. */}
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t('common.cancel')}
            style={[StyleSheet.absoluteFill, { backgroundColor: theme.scrimSheet }]}
          />
          <View
            style={{
              backgroundColor: theme.surface,
              borderTopLeftRadius: radius.xl,
              borderTopRightRadius: radius.xl,
              paddingBottom: Platform.OS === 'ios' ? space[8] : space[5],
            }}
          >
            <View
              style={{
                alignSelf: 'center',
                width: 36,
                height: 5,
                borderRadius: radius.pill,
                backgroundColor: theme.borderControl,
                marginTop: space[2],
              }}
            />
            {/* Equal flex on both sides keeps the title centred whatever
                the Cancel label's width. */}
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space[3] }}>
              <View style={{ flex: 1, alignItems: 'flex-start' }}>
                <HeaderTextButton label={t('common.cancel')} onPress={onClose} />
              </View>
              <Text variant="headline" align="center" accessibilityRole="header">
                {t('applications.applyTitle')}
              </Text>
              <View style={{ flex: 1 }} />
            </View>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingHorizontal: space[4], paddingBottom: space[2] }}
              showsVerticalScrollIndicator={false}
            >
              <Stack gap={4}>
                <Text variant="subhead" tone="secondary" align="center" numberOfLines={1}>
                  {context}
                </Text>
                {/* The clash is shown here, one step before the commit, rather
                    than as a second dialog. Send stays enabled: this warns,
                    never blocks. */}
                <ConflictNotice conflict={conflict} />
                <Stack gap={2}>
                  <Text variant="subhead" tone="secondary">
                    {t('roles.apply.noteLabel')}
                  </Text>
                  <TextInput
                    multiline
                    value={note}
                    onChangeText={(v) => onNoteChange(v.slice(0, NOTE_MAX))}
                    placeholder={t('applications.notePlaceholder')}
                    placeholderTextColor={theme.text.tertiary}
                    textAlignVertical="top"
                    accessibilityLabel={t('roles.apply.noteLabel')}
                    style={{
                      minHeight: 112,
                      backgroundColor: theme.surface,
                      borderRadius: radius.md,
                      borderWidth: 1,
                      borderColor: theme.borderControl,
                      paddingHorizontal: space[4],
                      paddingVertical: space[3],
                      fontFamily: fontFamilyFor(lang),
                      fontSize: typography.scale.callout.size,
                      lineHeight: typography.scale.callout.lineHeight,
                      textAlign: lang === 'ar' ? 'right' : 'left',
                      color: theme.text.primary,
                    }}
                  />
                  <View style={{ flexDirection: 'row', gap: space[3] }}>
                    <Text variant="footnote" tone="secondary" style={{ flex: 1 }}>
                      {t('roles.apply.noteHint')}
                    </Text>
                    <Text variant="footnote" tone="secondary" tabular>
                      {`${note.length} / ${NOTE_MAX}`}
                    </Text>
                  </View>
                </Stack>
                <ConsentTicks ticks={ticks} disabled={submitting} />
                <Button
                  label={submitting ? t('applications.submitting') : t('roles.apply.send')}
                  variant="primary"
                  size="lg"
                  fullWidth
                  loading={submitting}
                  disabled={submitting || !ticks.complete}
                  accessibilityHint={ticks.complete ? undefined : t('consents.tickToContinue')}
                  onPress={() => {
                    if (ticks.complete) onSubmit(ticks.consents());
                  }}
                />
              </Stack>
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export default withTalentRoute(RoleDetailScreen);
