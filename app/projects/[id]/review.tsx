import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, ScrollView, View, type ScrollViewInstance } from 'react-native';

import { useMotionAllowed } from '@/hooks/use-motion-effects';
import {
  BottomBar,
  Button,
  FieldError,
  FormMessage,
  ListGroup,
  ListRow,
  ProjectTypeTile,
  Section,
  Stack,
  Surface,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { usePayLabel } from '@/src/design/components/PayBadge';
import { PageIllustration } from '@/src/design/illustrations/PageIllustration';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { FIELDS_NEED_ATTENTION_KEY } from '@/src/lib/form-errors';
import { locationLabel } from '@/src/lib/location-labels';
import { PROJECT_ERROR_CODES, getProject, submitProject } from '@/src/lib/project-client';
import {
  PROJECT_SUBMIT_BLOCKERS,
  REVIEW_SECTIONS,
  SUBMIT_BLOCKER_COPY,
  deadlineBlockerOf,
  firstBlockerSection,
  hasProjectLocation,
  projectSubmitBlockers,
  scheduleBlockerOf,
  submitRefusalBlocker,
  type ProjectSubmitBlocker,
  type ReviewSection,
} from '@/src/lib/project-submit-check';
import { getOwnProducerProfile } from '@/src/lib/producer-client';
import { lookSummaryParts } from '@/src/lib/role-look';
import {
  archivedDraftAwaitsOwner,
  mayDeleteDraft,
  maySubmitProject,
  submitInvalidTransitionKey,
} from '@/src/lib/project-lifecycle';
import { isProjectTeamRefusal, projectAllows } from '@/src/lib/project-team';
import { withProducerRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { API_ERROR_AUDIENCES, apiErrorCopy } from '@/src/lib/api-error-copy';
import { CONSENT_TICKS_FOR, isConsentRefusal } from '@/src/lib/consent-ticks';
import { ConsentTicks, useConsentTicks } from '@/src/screens/consents/ConsentTicks';
import { VERIFY_PRODUCER_ROUTE } from '@/src/lib/verification-routes';
import { formatProjectDate, formatProjectWhen } from '@/src/screens/projects/format-date';
import { useWizardLeaveGuard } from '@/src/screens/projects/useWizardLeaveGuard';
import { GoLiveNote, useProjectGoLiveNote } from '@/src/screens/projects/GoLiveNote';
import { ProjectPage, ProjectPageState } from '@/src/screens/projects/ProjectPage';
import { VerifyBanner } from '@/src/screens/projects/VerifyBanner';
import { WizardSteps } from '@/src/screens/projects/WizardSteps';
import { PROJECT_WIZARD_STEPS } from '@/src/shared/constants/wizard';
import type { ProjectView, RoleView } from '@/src/shared/dto/project';
import { useProjectTypeDisplay } from '@/src/store/project-types';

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
// Round 4: projects are text-first. The cover photo upload that round 2
// (decision 3) put on this step is gone; the project-type tile leads the
// summary instead. A cover saved before stays on the server untouched.
//
// UI/UX step 4a: the page header, the project
// as one card (tile, title, type, brief), Dates and location, Roles, then
// "Before publishing" (the go-live note), and the bottom bar: the form
// message, Submit, and "Edit details" under it. UI/UX step 7 adds its
// consent tick to the bar, at the marked spot above Submit (contract B5).
//
// UX phase B6 (project team): Submit only for those whose permission allows
// it, and on an archived draft only for the owner (an editor's submit there
// answers 403 PROJECT_PERMISSION_DENIED; the bar says the owner publishes
// it instead). Edit details only with PROJECT_EDIT. A team refusal (403) is
// said in the calm shared line and the project read again; a 409 wrong state
// is re-read and said as "already submitted" or "changed meanwhile".
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; project: ProjectView };

function ReviewScreen() {
  const { t, i18n } = useTranslation();
  const describeType = useProjectTypeDisplay();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [submitting, setSubmitting] = useState(false);
  // Contract B5: "a legitimate casting call"; Submit waits for the tick.
  const castingTick = useConsentTicks(CONSENT_TICKS_FOR.projectSubmit);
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
  // Where each section starts in the scroll content (direct children of it).
  const sectionY = useRef<Record<ReviewSection, number>>({
    [REVIEW_SECTIONS.LOGISTICS]: 0,
    [REVIEW_SECTIONS.ROLES]: 0,
  });
  // Round 4 (F): a submit refusal tied to no row (the call was already
  // sent, or the server found a blocker this step had not), said once above
  // Submit instead of in a toast. Cleared by the next Submit.
  const [formMessage, setFormMessage] = useState<string | null>(null);
  const motionAllowed = useMotionAllowed();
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
      loaded && loaded.status === 'DRAFT' && mayDeleteDraft(loaded) ? loaded.id : null,
  });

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

  /** Bring a section into view; say what is wrong there. */
  const revealSection = useCallback(
    (section: ReviewSection, announcement: string) => {
      scrollRef.current?.scrollTo({ y: sectionY.current[section], animated: motionAllowed });
      AccessibilityInfo.announceForAccessibility(announcement);
    },
    [motionAllowed],
  );

  const revealDeadlineBlocker = useCallback(
    (blocker: ProjectSubmitBlocker) =>
      revealSection(REVIEW_SECTIONS.LOGISTICS, t(SUBMIT_BLOCKER_COPY[blocker])),
    [revealSection, t],
  );

  const onSubmit = useCallback(async () => {
    if (!id || submitting || !castingTick.complete) return;
    if (load.status !== 'ready' || !maySubmitProject(load.project)) return;
    setFormMessage(null);
    // The server would refuse these; say so without the round trip. Every
    // blocker is already said on its row (round 4, G/F): bring the first
    // into view and say how many there are, rather than toasting them.
    const blockers = projectSubmitBlockers(load.project);
    const section = firstBlockerSection(blockers);
    if (section) {
      revealSection(section, t(FIELDS_NEED_ATTENTION_KEY, { count: blockers.length }));
      return;
    }
    setSubmitting(true);
    try {
      await submitProject(id, { consents: castingTick.consents() });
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
        // client-side check, above Submit, and the rows catch up on the
        // refetch.
        setFormMessage(t(SUBMIT_BLOCKER_COPY[blocker]));
        AccessibilityInfo.announceForAccessibility(t(SUBMIT_BLOCKER_COPY[blocker]));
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
        } else if (err.code === PROJECT_ERROR_CODES.InvalidTransition) {
          // Re-read: it went out already (another device), or it is still
          // a draft that changed under the request (B6: the owner archived
          // it while an editor's submit was in flight). The screen then
          // shows it as it is (no Submit for an editor on an archived draft).
          const now = await getProject(id).catch(() => null);
          if (now) setLoad({ status: 'ready', project: now });
          const message = t(submitInvalidTransitionKey(now));
          setFormMessage(message);
          AccessibilityInfo.announceForAccessibility(message);
        } else if (isProjectTeamRefusal(err)) {
          // B6: the caller's standing changed (their permission, or the
          // owner's account on hold): the calm line, then a re-read so the
          // bar offers only what is left.
          const message = apiErrorCopy(err, t, {
            fallbackKey: 'projects.review.errors.submit',
            audience: API_ERROR_AUDIENCES.PRODUCER,
          });
          setFormMessage(message);
          AccessibilityInfo.announceForAccessibility(message);
          void refresh();
        } else if (isConsentRefusal(err)) {
          // Said above Submit, next to the tick it is about.
          const message = apiErrorCopy(err, t, { fallbackKey: 'projects.review.errors.submit' });
          setFormMessage(message);
          AccessibilityInfo.announceForAccessibility(message);
        } else {
          toast.showServerError(err.message);
        }
      } else {
        toast.showError(t('projects.review.errors.submit'));
      }
    } finally {
      setSubmitting(false);
    }
  }, [
    allowLeave,
    castingTick,
    confirmSheet,
    id,
    load,
    refresh,
    revealDeadlineBlocker,
    revealSection,
    router,
    submitting,
    t,
    toast,
  ]);

  const title = t('projects.navTitles.review');
  const onBack = () => safeBack(router, '/(tabs)/projects');

  if (load.status !== 'ready') {
    return (
      <ProjectPage title={title} onBack={onBack}>
        <ProjectPageState
          error={load.status === 'error' ? load.message : null}
          errorTitle={t('projects.errors.title')}
          backLabel={t('common.back')}
          onBack={onBack}
        />
      </ProjectPage>
    );
  }

  const { project } = load;
  // Decision 6: a draft may have no location yet. Shown as the one row
  // that needs attention, leading back to Dates & location.
  const hasLocation = hasProjectLocation(project);
  // DRAFT with no shoot dates yet: said under Dates & location (round 4, F).
  const hasDates = (project.shootStart ?? '').trim() !== '';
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
  // Round 4 (F): Submit stays enabled with something missing — pressing it
  // brings the missing part into view and says what it is. It waits only
  // for the casting tick above it (contract B5).
  const canSubmit = !submitting && castingTick.complete;
  // UX phase B6: Submit for those whose permission allows it; only the owner
  // publishes an archived draft again (an editor there is told so). Edit
  // details for those who may edit.
  const maySubmit = maySubmitProject(project);
  const mayEdit = projectAllows(project, 'PROJECT_EDIT');
  const noSubmitLine = maySubmit
    ? null
    : t(archivedDraftAwaitsOwner(project) ? 'projects.detail.archivedBodyTeam' : 'projects.review.teamCannotSubmit');
  // Back to the step already in the stack (popping Roles and Review), so
  // Save & continue walks forward again instead of stacking a second copy.
  // Opened from the project page, there is none: it replaces this step.
  const openLogistics = () =>
    router.dismissTo({ pathname: '/projects/[id]/logistics', params: { id: project.id } } as never);

  const typeDisplay = describeType(project);

  return (
    <ProjectPage
      title={title}
      onBack={onBack}
      bottomBar={
        // The step's one committing action, in the bottom bar.
        <BottomBar style={{ gap: space[2] }}>
          <FormMessage message={formMessage} />
          {maySubmit ? (
            <>
              {/* UI/UX step 7: the stored casting tick (contract B5), above Submit. */}
              <ConsentTicks ticks={castingTick} disabled={submitting} />
              <Button
                label={submitting ? t('projects.review.submitting') : t('projects.review.submitCta')}
                variant="primary"
                size="lg"
                fullWidth
                loading={submitting}
                disabled={!canSubmit}
                accessibilityHint={castingTick.complete ? undefined : t('consents.tickToContinue')}
                onPress={onSubmit}
              />
            </>
          ) : (
            <Text variant="callout" tone="secondary" align="center">
              {noSubmitLine}
            </Text>
          )}
          {mayEdit ? (
            <Button
              label={t('projects.review.editDetails')}
              variant="ghost"
              size="md"
              fullWidth
              disabled={submitting}
              onPress={() =>
                router.push({ pathname: '/projects/new', params: { id: project.id } } as never)
              }
            />
          ) : null}
        </BottomBar>
      }
    >
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: space[10],
          gap: space[6],
        }}
      >
        <WizardSteps current={PROJECT_WIZARD_STEPS.REVIEW} />

        {/* The open slate holds the hero slot (decision 11): projects carry
            no cover photo. */}
        <PageIllustration kind="slate-open" />
        {/* The project as one card, as the talent will meet it: the type
            tile (decorative: the line under the title names the type), the
            title, and the brief. A lone card: it may own glass. */}
        <Surface glass>
          <Stack gap={3}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
              <ProjectTypeTile type={typeDisplay.tileType} size="md" />
              <Stack gap={1} style={{ flex: 1 }}>
                <Text variant="title2" uiDirection>
                  {project.title}
                </Text>
                <Text variant="subhead" tone="secondary">
                  {typeDisplay.label}
                </Text>
              </Stack>
            </View>
            {project.description ? <Text variant="body">{project.description}</Text> : null}
          </Stack>
        </Surface>

        <View
          onLayout={(e) => {
            sectionY.current[REVIEW_SECTIONS.LOGISTICS] = e.nativeEvent.layout.y;
          }}
        >
          <Section title={t('projects.review.sectionLogistics')}>
            <ListGroup footer={t('projects.logistics.addressHint')}>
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
          </Section>
        </View>
        {/* Round 4 (F): each blocker in words with the error mark, under
            the section it belongs to. */}
        {hasDates && hasLocation && !deadlineBlocker ? null : (
          <View style={{ paddingHorizontal: space[4], gap: space[2] }}>
            {hasDates ? null : (
              <FieldError message={t(SUBMIT_BLOCKER_COPY[PROJECT_SUBMIT_BLOCKERS.DATES])} />
            )}
            {hasLocation ? null : (
              <FieldError message={t(SUBMIT_BLOCKER_COPY[PROJECT_SUBMIT_BLOCKERS.LOCATION])} />
            )}
            {deadlineBlocker ? <FieldError message={t(SUBMIT_BLOCKER_COPY[deadlineBlocker])} /> : null}
          </View>
        )}

        <View
          onLayout={(e) => {
            sectionY.current[REVIEW_SECTIONS.ROLES] = e.nativeEvent.layout.y;
          }}
        >
          {project.roles.length === 0 ? (
            <View style={{ paddingHorizontal: space[4] }}>
              <FieldError message={t(SUBMIT_BLOCKER_COPY[PROJECT_SUBMIT_BLOCKERS.ROLES])} />
            </View>
          ) : (
            <Section title={t('projects.review.sectionRoles', { count: project.roles.length })}>
              <ListGroup>
                {project.roles.map((role) => (
                  <RoleSummary key={role.id} role={role} />
                ))}
              </ListGroup>
            </Section>
          )}
        </View>

        {/* Q2.2 (P-17): say up front, before the tap, that Submit will be
            refused until the account is verified. */}
        {/* Round 4 set 2: on a server with the verification summary Submit
            is not refused; the project just won't go live until the
            verification is approved, and the note says so. */}
        {goLive.note || (goLive.legacyBanner && verified === false) ? (
          <Section title={t('projects.review.beforePublishing')}>
            {goLive.note ? <GoLiveNote note={goLive.note} /> : null}
            {goLive.legacyBanner && verified === false ? (
              <VerifyBanner onPress={() => router.push(VERIFY_PRODUCER_ROUTE as never)} />
            ) : null}
          </Section>
        ) : null}
      </ScrollView>
    </ProjectPage>
  );
}

function RoleSummary({ role }: { role: RoleView }) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const { label: payLabel } = usePayLabel(role.payStatus, role.payAmountEgp, lang);
  const meta = [
    t(`projects.role.categoryOptions.${role.category}`, { defaultValue: role.category }),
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
