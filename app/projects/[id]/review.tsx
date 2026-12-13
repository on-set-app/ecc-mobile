import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  ActivityIndicator,
  ScrollView,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  ListGroup,
  ListRow,
  NativeHeader,
  Stack,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { PageIllustration } from '@/src/design/illustrations/PageIllustration';
import { usePayLabel } from '@/src/design/components/PayBadge';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { locationLabel } from '@/src/lib/location-labels';
import { PROJECT_ERROR_CODES, getProject, submitProject } from '@/src/lib/project-client';
import {
  PROJECT_SUBMIT_BLOCKERS,
  SUBMIT_BLOCKER_COPY,
  deadlineBlockerOf,
  hasProjectLocation,
  projectSubmitBlockers,
  scheduleBlockerOf,
  submitRefusalBlocker,
  type ProjectSubmitBlocker,
} from '@/src/lib/project-submit-check';
import { getOwnProducerProfile } from '@/src/lib/producer-client';
import { lookSummaryParts } from '@/src/lib/role-look';
import { firstPublishedAtOf } from '@/src/lib/role-removal';
import { withProducerRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { VERIFY_PRODUCER_ROUTE } from '@/src/lib/verification-routes';
import { formatProjectDate, formatProjectWhen } from '@/src/screens/projects/format-date';
import { ProjectCover, useProjectCover } from '@/src/screens/projects/ProjectCover';
import { useWizardLeaveGuard } from '@/src/screens/projects/useWizardLeaveGuard';
import { GoLiveNote, useProjectGoLiveNote } from '@/src/screens/projects/GoLiveNote';
import { VerifyBanner } from '@/src/screens/projects/VerifyBanner';
import { WizardSteps } from '@/src/screens/projects/WizardSteps';
import { PROJECT_WIZARD_STEPS } from '@/src/shared/constants/wizard';
import type { ProjectView, RoleView } from '@/src/shared/dto/project';

// =============================================================================
// Wizard step 4 — Review & submit (Sprint 3).
// -----------------------------------------------------------------------------
// Final read-only confirmation screen of the producer wizard (R-09). The
// project body as inset lists (label leading, value trailing), then the one
// primary action — Submit for review — in the bottom bar.
//
// Server contract (POST /v1/projects/:id/submit):
//   - Producer must be verified         → 403 PRODUCER_NOT_VERIFIED, only on
//     a server from before round 4 set 2. Since then Submit needs no
//     verification: the project waits to go live, and GoLiveNote says so.
//   - Project must be DRAFT              → 409 PROJECT_INVALID_TRANSITION
//   - Governorate + city (round 2)       → 409 PROJECT_LOCATION_REQUIRED
//   - Shoot dates                        → 409 PROJECT_SHOOT_DATES_REQUIRED
//   - Application deadline (round 4, G)  → PROJECT_APPLY_DEADLINE_REQUIRED /
//                                          _PAST / _AFTER_SHOOT (same status)
//   - Project must have ≥1 role          → 409 PROJECT_REQUIRES_ROLE
// All of them are mapped to localized copy so the producer knows exactly
// what to fix before retrying. The location, dates and role checks also run
// here first (project-submit-check.ts), worded the same as the refusal; a
// missing location is flagged on its row, which leads back to Dates &
// location. A missing or invalid deadline is flagged the same way — on its
// row and in a line under the group, never in a toast — whether this step
// noticed it or the server refused.
//
// On success: replaces this step with /projects/[id]/submitted, which says
// what happens next and leads home or to the (now PENDING_REVIEW) project.
//
// Round 2 (decision 3): the cover is offered here, optional — add, replace or
// remove it on the last step, through the same upload as the project page.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; project: ProjectView };

function ReviewScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [submitting, setSubmitting] = useState(false);
  // Q2.2 (P-17): the review step is the last stop before Submit — show the
  // verification requirement here too, not only as a post-refusal toast.
  // `null` = unknown yet (still loading / fetch failed) and renders nothing.
  const [verified, setVerified] = useState<boolean | null>(null);
  const goLive = useProjectGoLiveNote();
  // A deadline refusal from the server, shown on the deadline row like the
  // client-side check. Kept with the dates it was about, so it stops
  // applying once the producer changes them on Dates & location.
  const [deadlineRefusal, setDeadlineRefusal] = useState<{
    blocker: ProjectSubmitBlocker;
    applyDeadline: string | null;
    shootStart: string | null;
  } | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const logisticsY = useRef(0);
  const reduceMotion = useReducedMotion();
  const hasLoadedRef = useRef(false);
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  // Decision 9: Back from here normally lands on Roles (silent); it asks
  // only if this step is the wizard's way out (e.g. opened cold).
  const loaded = load.status === 'ready' ? load.project : null;
  const { allowLeave } = useWizardLeaveGuard({
    step: PROJECT_WIZARD_STEPS.REVIEW,
    isEditing: false,
    enabled: loaded !== null,
    deletableProjectId:
      loaded && loaded.status === 'DRAFT' && !firstPublishedAtOf(loaded) ? loaded.id : null,
  });
  // Before the loading early-return (hooks run unconditionally).
  const cover = useProjectCover(load.status === 'ready' ? load.project : null, (updated) =>
    setLoad({ status: 'ready', project: updated }),
  );

  const refresh = useCallback(async () => {
    if (!id) return;
    try {
      const [project, profile] = await Promise.all([
        getProject(id),
        getOwnProducerProfile().catch(() => null),
      ]);
      setLoad({ status: 'ready', project });
      if (profile) setVerified(profile.verified);
      hasLoadedRef.current = true;
    } catch (err) {
      if (!hasLoadedRef.current) {
        const message =
          err instanceof ApiError ? err.message : t('projects.errors.load');
        setLoad({ status: 'error', message });
      }
    }
  }, [id, t]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const revealDeadlineBlocker = useCallback(
    (blocker: ProjectSubmitBlocker) => {
      scrollRef.current?.scrollTo({ y: logisticsY.current, animated: !reduceMotion });
      AccessibilityInfo.announceForAccessibility(t(SUBMIT_BLOCKER_COPY[blocker]));
    },
    [reduceMotion, t],
  );

  const onSubmit = useCallback(async () => {
    if (!id || submitting) return;
    if (load.status !== 'ready') return;
    // The server would refuse these; say so without the round trip.
    const blockers = projectSubmitBlockers(load.project);
    if (blockers.length > 0) {
      // The deadline's line is already on screen under Dates & location;
      // bring it into view rather than toasting it (round 4, G).
      // So is a first shoot day that has passed.
      const inPlace = scheduleBlockerOf(blockers);
      const others = blockers.filter((b) => b !== inPlace);
      if (others.length > 0) toast.showErrors(others.map((b) => t(SUBMIT_BLOCKER_COPY[b])));
      if (inPlace) revealDeadlineBlocker(inPlace);
      return;
    }
    setSubmitting(true);
    try {
      await submitProject(id);
      // Production round 1 (decision 9): a success screen with a way home,
      // instead of the project detail four wizard screens deep. Submitted
      // is not "leaving the setup".
      allowLeave();
      router.replace({ pathname: '/projects/[id]/submitted', params: { id } } as never);
    } catch (err) {
      const blocker = err instanceof ApiError ? submitRefusalBlocker(err) : null;
      if (blocker && deadlineBlockerOf([blocker])) {
        // The server judged the deadline differently (its clock, or a
        // change made elsewhere): said on the deadline row, not in a toast.
        setDeadlineRefusal({
          blocker,
          applyDeadline: load.project.applyDeadline,
          shootStart: load.project.shootStart,
        });
        revealDeadlineBlocker(blocker);
        void refresh();
      } else if (blocker) {
        // Changed elsewhere since this step loaded: same words as the
        // client-side check, and the rows catch up on the refetch.
        toast.showError(t(SUBMIT_BLOCKER_COPY[blocker]), { id: `submit-${blocker}` });
        void refresh();
      } else if (err instanceof ApiError) {
        // Map known server-side error codes to localized copy. Unknown codes
        // fall through to the generic submit error.
        if (
          err.code === PROJECT_ERROR_CODES.ProducerNotVerified ||
          err.code === PROJECT_ERROR_CODES.ProducerVerificationRequired
        ) {
          // Q2.2 (P-17): a toast alone left the producer stuck on this
          // screen with no path forward. Offer the CTA to /verify-producer
          // right in the refusal.
          setVerified(false);
          confirmSheet.show({
            title: t('projects.verifyBanner.title'),
            message: t('projects.review.errors.notVerified'),
            cancelLabel: t('common.cancel'),
            actions: [
              {
                label: t('projects.review.errors.notVerifiedCta'),
                variant: 'primary',
                onPress: () => router.push(VERIFY_PRODUCER_ROUTE as never),
              },
            ],
          });
        } else if (err.code === 'PROJECT_INVALID_TRANSITION') {
          toast.showError(t('projects.review.errors.alreadySubmitted'), {
            id: 'submit-already',
          });
        } else {
          toast.showServerError(err.message);
        }
      } else {
        toast.showError(t('projects.review.errors.submit'));
      }
    } finally {
      setSubmitting(false);
    }
  }, [allowLeave, confirmSheet, id, load, refresh, revealDeadlineBlocker, router, submitting, t, toast]);

  if (load.status !== 'ready') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <NativeHeader title={t('projects.navTitles.review')} />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[6] }}>
          {load.status === 'loading' ? (
            <ActivityIndicator color={theme.text.secondary} />
          ) : (
            <Stack gap={3} style={{ alignItems: 'center' }}>
              <Text variant="title3" align="center">
                {t('projects.errors.title')}
              </Text>
              <Text variant="callout" tone="secondary" align="center">
                {load.message}
              </Text>
              <Button
                label={t('common.back')}
                variant="secondary"
                size="md"
                onPress={() => safeBack(router, '/(tabs)/projects')}
              />
            </Stack>
          )}
        </View>
      </View>
    );
  }

  const { project } = load;
  // Decision 6: a draft may have no location yet. Shown as the one row
  // that needs attention, leading back to Dates & location.
  const hasLocation = hasProjectLocation(project);
  const locationText = locationLabel(project.city, project.governorate, lang);
  const dateRange = formatProjectWhen(project, lang, t);
  // Round 4 (G): the deadline is required and has to pass the day rules.
  // Whichever is wrong is shown on its row, which leads back to Dates &
  // location; a server refusal counts while the dates are still the ones
  // it refused.
  const refusedDeadline =
    deadlineRefusal &&
    deadlineRefusal.applyDeadline === project.applyDeadline &&
    deadlineRefusal.shootStart === project.shootStart
      ? deadlineRefusal.blocker
      : null;
  const deadlineBlocker = scheduleBlockerOf(projectSubmitBlockers(project)) ?? refusedDeadline;
  const deadlineText = project.applyDeadline
    ? formatProjectDate(project.applyDeadline, lang)
    : t('projects.review.noDeadline');
  const canSubmit = project.roles.length > 0 && !submitting;
  // Back to the step already in the stack (popping Roles and Review), so
  // Save & continue walks forward again instead of stacking a second copy.
  // Opened from the project page, there is none: it replaces this step.
  const openLogistics = () =>
    router.dismissTo({ pathname: '/projects/[id]/logistics', params: { id: project.id } } as never);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <NativeHeader title={t('projects.navTitles.review')} />

      <ScrollView
        ref={scrollRef}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: space[10],
          gap: space[6],
        }}
      >
        <WizardSteps current={PROJECT_WIZARD_STEPS.REVIEW} />

        {/* Project — the cover leads, as it will on the call. Optional, and
            changed right here: the rows say what a tap does, the footer
            says who sees it. Without a cover the open slate holds that hero
            slot (decision 11); a chosen cover replaces it at once. */}
        {cover.shown ? <ProjectCover cover={cover} /> : <PageIllustration kind="slate-open" />}
        {cover.editable ? (
          <ListGroup footer={t('projects.review.coverHelper')}>
            <ListRow
              title={cover.shown ? t('projects.cover.replace') : t('projects.cover.add')}
              chevron={false}
              disabled={cover.busy}
              onPress={cover.pick}
            />
            {cover.shown ? (
              <ListRow
                title={t('projects.cover.remove')}
                tone="danger"
                chevron={false}
                disabled={cover.busy}
                onPress={cover.remove}
                accessibilityLabel={t('projects.overview.removeCover')}
              />
            ) : null}
          </ListGroup>
        ) : null}
        <ListGroup header={t('projects.review.sectionIdentity')}>
          <ListRow kind="fact" title={t('projects.new.titleLabel')} value={project.title} />
          <ListRow kind="fact" title={t('projects.new.typeLabel')} value={t(`projects.types.${project.type}`)} />
          {cover.shown || cover.editable ? null : (
            <ListRow
              kind="fact"
              title={t('projects.cover.label')}
              value={t('projects.cover.empty')}
            />
          )}
        </ListGroup>
        {project.description ? (
          <Text variant="body" style={{ paddingHorizontal: space[4] }}>
            {project.description}
          </Text>
        ) : null}

        <View
          onLayout={(e) => {
            logisticsY.current = e.nativeEvent.layout.y;
          }}
        >
          <ListGroup
            header={t('projects.review.sectionLogistics')}
            footer={t('projects.logistics.addressHint')}
          >
            <ListRow
              kind="fact"
              title={t('projects.detail.shootDatesLabel')}
              value={dateRange ?? t('projects.detail.tbd')}
            />
            {hasLocation ? (
              <ListRow kind="fact" title={t('projects.logistics.locationHeader')} value={locationText} />
            ) : (
              <ListRow
                kind="fact"
                title={t('projects.logistics.locationHeader')}
                onPress={openLogistics}
                chevron
                trailing={
                  <Text variant="callout" tone="danger" align="end">
                    {t('projects.detail.noLocation')}
                  </Text>
                }
                accessibilityLabel={`${t('projects.logistics.locationHeader')}, ${t('projects.detail.noLocation')}`}
                accessibilityHint={t('projects.review.locationFixHint')}
              />
            )}
            {deadlineBlocker ? (
              <ListRow
                kind="fact"
                title={t('projects.logistics.applyDeadlineLabel')}
                onPress={openLogistics}
                chevron
                trailing={
                  <Text variant="callout" tone="danger" align="end">
                    {deadlineText}
                  </Text>
                }
                accessibilityLabel={`${t('projects.logistics.applyDeadlineLabel')}, ${deadlineText}`}
                accessibilityHint={t('projects.review.deadlineFixHint')}
              />
            ) : (
              <ListRow
                kind="fact"
                title={t('projects.logistics.applyDeadlineLabel')}
                value={deadlineText}
              />
            )}
            {/* Private: shown to the producer here, to talent only once a
                booking is accepted (the footer says so, once). */}
            <ListRow
              kind="fact"
              title={t('projects.logistics.addressLabel')}
              value={project.addressLine ?? t('projects.review.noAddress')}
            />
          </ListGroup>
        </View>
        {hasLocation ? null : (
          <Text variant="footnote" tone="danger" style={{ paddingHorizontal: space[4] }}>
            {t(SUBMIT_BLOCKER_COPY[PROJECT_SUBMIT_BLOCKERS.LOCATION])}
          </Text>
        )}
        {deadlineBlocker ? (
          <Text variant="footnote" tone="danger" style={{ paddingHorizontal: space[4] }}>
            {t(SUBMIT_BLOCKER_COPY[deadlineBlocker])}
          </Text>
        ) : null}

        {project.roles.length === 0 ? (
          <Text variant="footnote" tone="danger" style={{ paddingHorizontal: space[4] }}>
            {t('projects.review.errors.minOneRole')}
          </Text>
        ) : (
          <ListGroup header={t('projects.review.sectionRoles', { count: project.roles.length })}>
            {project.roles.map((role) => (
              <RoleSummary key={role.id} role={role} />
            ))}
          </ListGroup>
        )}

        {/* Q2.2 (P-17): say up front, before the tap, that Submit will be
            refused until the account is verified. */}
        {/* Round 4 set 2: on a server with the verification summary Submit
            is not refused; the project just won't go live until the
            verification is approved, and the note says so. */}
        {goLive.note ? <GoLiveNote note={goLive.note} /> : null}
        {goLive.legacyBanner && verified === false ? (
          <VerifyBanner onPress={() => router.push(VERIFY_PRODUCER_ROUTE as never)} />
        ) : null}
      </ScrollView>

      {/* The step's one committing action, in the bottom bar. */}
      <SafeAreaView
        edges={['bottom']}
        style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[3] }}
      >
        <Button
          label={submitting ? t('projects.review.submitting') : t('projects.review.submitCta')}
          variant="primary"
          size="lg"
          fullWidth
          loading={submitting}
          disabled={!canSubmit}
          onPress={onSubmit}
        />
      </SafeAreaView>
    </View>
  );
}

function RoleSummary({ role }: { role: RoleView }) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const { label: payLabel } = usePayLabel(role.payStatus, role.payAmountEgp, lang);
  const meta = [
    t(`projects.role.categoryOptions.${role.category}`),
    role.gender ? t(`projects.role.genderOptions.${role.gender}`) : null,
    // Decision 14: the look, worded like the role lists.
    ...lookSummaryParts(role, t),
    t('projects.review.headcountInline', { count: role.headcount }),
    payLabel,
  ]
    .filter(Boolean)
    .join(' · ');
  return <ListRow title={role.title} subtitle={meta} />;
}

export default withProducerRoute(ReviewScreen);
