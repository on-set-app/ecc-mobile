import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image } from 'expo-image';
import { Pressable, ScrollView, View } from 'react-native';

import { IconSymbol } from '@/components/ui/icon-symbol';
import {
  Avatar,
  Button,
  DateField,
  EmptyState,
  FloatingActionBar,
  FormSheet,
  Input,
  ListGroup,
  ListRow,
  Notice,
  RoundButton,
  Section,
  Stack,
  Surface,
  Tag,
  Text,
  useConfirmSheet,
  useFloatingActionBarInset,
  useToast,
  type FloatingActionSecondary,
} from '@/src/design/components';
import { usePayLabel } from '@/src/design/components/PayBadge';
import { MoreIcon } from '@/src/design/icons/MoreIcon';
import { applicationStatusTone } from '@/src/design/status-tones';
import { useTheme } from '@/src/design/theme';
import { color, radius, space } from '@/src/design/tokens';
import { API_ERROR_AUDIENCES, apiErrorCopy } from '@/src/lib/api-error-copy';
import { governorateLabel } from '@/src/lib/location-labels';
import { joinList } from '@/src/lib/date-format';
import { withProducerRoute } from '@/src/lib/route-guard';
import { applicantMarks } from '@/src/lib/guardian-minors';
import { skillLabels } from '@/src/lib/skill-labels';
import { useGuardianMinors } from '@/src/store/public-features';
import { useSkillTaxonomy } from '@/src/store/skill-taxonomy';
import { safeBack } from '@/src/lib/safe-back';
import { CONSENT_TICKS_FOR } from '@/src/lib/consent-ticks';
import { ConsentTicks, useConsentTicks } from '@/src/screens/consents/ConsentTicks';
import type { ConsentItem } from '@/src/shared/dto/consent';
import {
  getApplication,
  rejectApplication,
  shortlistApplication,
  unshortlistApplication,
} from '@/src/lib/application-client';
import { isApplicationClosedError } from '@/src/lib/application-error-codes';
import {
  getApplicantQueue,
  leavesFolder,
  positionOf,
  removeFromQueue,
  type QueuePosition,
} from '@/src/lib/applicant-queue';
import {
  attachmentsOf,
  resolveAttachments,
} from '@/src/lib/application-attachments';
import { readApplicantProject } from '@/src/lib/applicant-project';
import { applicantRoleHint, projectAcceptsCastingActions } from '@/src/lib/applicant-role-context';
import { getProducerBooking, issueBooking } from '@/src/lib/booking-client';
import { calendarDayToLocalDate } from '@/src/lib/apply-deadline';
import {
  issueBookingBody,
  offerFieldErrors,
  REPLY_BY_ISSUE_COPY,
  replyByBounds,
  replyByIssue,
  replyBySettable,
  usageTermsIssue,
  type OfferFieldErrors,
} from '@/src/lib/offer-extras';
import { getTalentPublicProfile } from '@/src/lib/profile-client';
import { talentProfileHref } from '@/src/lib/talent-profile-route';
import { isOutsideRange, rangeFit } from '@/src/lib/role-look';
import { isArchivedDraft } from '@/src/lib/project-lifecycle';
import { isProjectTeamRefusal, projectAllows } from '@/src/lib/project-team';
import { shootSpan } from '@/src/screens/booking/booking-facts';
import type { OfferPay } from '@/src/screens/booking/OfferPayLine';
import { UsageTermsField } from '@/src/screens/booking/UsageTermsField';
import { PagerChevron, VerifiedCheck } from '@/src/screens/casting/CastingBits';
import { Fact, FactsCard } from '@/src/screens/casting/FactsCard';
import { ProjectPage, ProjectPageState } from '@/src/screens/projects/ProjectPage';
import { MediaViewerModal } from '@/src/screens/talent-profile/MediaViewerModal';
import type { MediaAssetView } from '@/src/shared/dto/media';
import { shootDayToIso, type ProjectView, type RoleView } from '@/src/shared/dto/project';
import { CALENDAR_DAY_LENGTH } from '@/src/shared/constants/schedule';
import type { ApplicationView } from '@/src/shared/dto/application';
import { BookingStatuses, type ApplicationStatus, type BookingStatus } from '@/src/shared/enums';
import { isolate, numberRange } from '@/src/lib/bidi';
import { firstName, noteCountLabel } from '@/src/lib/applicant-notes';
import { onNoteCountChanged } from '@/src/lib/applicant-notes-events';
import { displayTalentCategories, talentCategoryLabel } from '@/src/lib/talent-types';

// =============================================================================
// Producer application detail — Sprint 5.
// -----------------------------------------------------------------------------
// UI/UX step 4b. The header is drawn in the page: round Back, the name,
// then the up/down applicant pager and, on the shortlist, a round "…"
// (Remove from shortlist). Media first, then the deciding facts in one line
// and the one status; the cover note, the profile facts, the private notes
// and the full profile follow. The floating dock carries the decision:
// Message (when a thread exists) and Not this time (while the application
// is live) as round buttons, and one primary, by status:
//
//   SUBMITTED    → Shortlist
//   SHORTLISTED  → Make an offer (opens the offer sheet, R-15); View offer
//                  → /bookings/:id while an offer is out (the application
//                  stays SHORTLISTED until the talent accepts, and a second
//                  offer is refused: the booking is where it is cancelled)
//   BOOKED       → Open booking → /bookings/:id
//   REJECTED     → no bar; "Not this time" status + a footnote
//   WITHDRAWN    → no bar; a footnote
//
// The offer is gated behind its sheet so a fat-finger on the primary never
// fires a notification + locks the SHORTLISTED app into ISSUED. The producer
// adds an optional note (shoot-date confirmation, pickup details) and sends.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; app: ApplicationView };

/** Height of the comp-card strip at the top of the screen. */
const MEDIA_HEIGHT = 220;
/** Headshot frame, width : height (4:5 portrait). */
const HEADSHOT_RATIO = 4 / 5;
const DOCK_ICON = 22;
const PAGER_ICON = 22;

function ProducerApplicationDetailScreen() {
  const { t, i18n } = useTranslation();
  const guardianMinors = useGuardianMinors();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const router = useRouter();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const barInset = useFloatingActionBarInset();
  // Skill labels follow the admin-managed taxonomy.
  const { index: skillIndex } = useSkillTaxonomy();

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [busy, setBusy] = useState(false);
  const [bookSheetOpen, setBookSheetOpen] = useState(false);
  // The server's refusal of the offer's reply-by day or usage rights, shown
  // under the field until it is edited or the sheet closes.
  const [offerErrors, setOfferErrors] = useState<OfferFieldErrors>({});
  // Where this applicant sits in the list the producer is walking. Null when
  // they did not arrive from one — a producer following a push notification
  // is not reviewing a queue, and "Applicant 1 of 24" would be a fiction.
  const [position, setPosition] = useState<QueuePosition | null>(() =>
    id ? positionOf(getApplicantQueue(), id) : null,
  );
  // Re-derive when the pager swaps the id in place (adjust-on-change, not an
  // effect, so there is no render with the old applicant's position).
  const [positionFor, setPositionFor] = useState(id);
  if (positionFor !== id) {
    setPositionFor(id);
    setPosition(id ? positionOf(getApplicantQueue(), id) : null);
  }
  // Which role and project this applicant belongs to. The producer's payload
  // carries no role embed, and the role label, the CLOSED-call gate and the
  // caller's permission (UX phase B6) need it. Null until loaded: no gated
  // action shows until then, and a failed read (contextFailed) leaves the
  // screen read-only with a Try again.
  const [context, setContext] = useState<{ project: ProjectView; role: RoleView } | null>(
    null,
  );
  const [contextFailed, setContextFailed] = useState(false);
  // Bumped to read the project again when the server says the caller's
  // permission on it changed (UX phase B6): its myPermission gates the bar.
  const [contextRead, setContextRead] = useState(0);
  // The talent's public gallery, used to turn selectedMediaIds into files
  // until the application payload carries its own signed attachments.
  const [gallery, setGallery] = useState<MediaAssetView[] | null>(null);
  // Decision 14: the talent's height and weight from the same comp-card read,
  // tagged with whose they are so the pager never marks the next applicant
  // with the previous one's numbers.
  const [talentLook, setTalentLook] = useState<{
    talentId: string;
    heightCm: number | null;
    weightKg: number | null;
  } | null>(null);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const confirmSheet = useConfirmSheet();
  // R-16: the producer's private-note count, kept apart from `load` because
  // write responses (shortlist, reject, …) do not carry it. Tagged with the
  // application id so the pager never shows the previous applicant's count.
  const [notes, setNotes] = useState<{ id: string; count: number | null } | null>(null);
  // The status of the booking a SHORTLISTED application points at, tagged
  // with its id. activeBookingId stays on a CANCELLED booking until a new
  // offer is issued, so only a booking known to be over brings back "Make an
  // offer"; until it is known (or when the read fails) the bar says "View
  // offer" and the booking screen is the authority.
  const [offerStatus, setOfferStatus] = useState<{ id: string; status: BookingStatus } | null>(null);

  const roleId = load.status === 'ready' ? load.app.roleId : null;
  const offerBookingId =
    load.status === 'ready' && load.app.status === 'SHORTLISTED' ? load.app.activeBookingId : null;
  const talentId = load.status === 'ready' ? load.app.talentId : null;
  const needsGallery =
    load.status === 'ready' &&
    load.app.selectedMediaIds.length > 0 &&
    attachmentsOf(load.app) === null;
  // The role asks for a height or weight range: the comp card says whether
  // this applicant sits inside it (the application preview carries neither).
  const contextRole = context?.role ?? null;
  const roleHasLook =
    contextRole !== null &&
    [
      contextRole.heightMinCm,
      contextRole.heightMaxCm,
      contextRole.weightMinKg,
      contextRole.weightMaxKg,
    ].some((bound) => bound !== null);
  const needsProfile = needsGallery || roleHasLook;

  // Back from a deep link (push, shared link) has no history. The talent
  // Applications tab is not a producer's (its guard sends them home); go to the
  // applicant's project board when known, else the producer's projects.
  const queueProjectIdForBack = getApplicantQueue()?.projectId ?? null;
  const backProjectId = context?.project.id ?? queueProjectIdForBack;
  const backFallback = (backProjectId ? `/projects/${backProjectId}` : '/(tabs)/projects') as Href;

  useEffect(() => {
    if (!roleId) return;
    let cancelled = false;
    readApplicantProject(roleId, getApplicantQueue()?.projectId ?? null)
      .then((found) => {
        if (cancelled) return;
        setContext(found);
        setContextFailed(found === null);
      })
      .catch(() => {
        if (cancelled) return;
        // The old project (and its permission) no longer gates anything.
        setContext(null);
        setContextFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [roleId, contextRead]);

  useEffect(() => {
    if (!offerBookingId) return;
    let cancelled = false;
    void getProducerBooking(offerBookingId)
      .then((booking) => {
        if (!cancelled) setOfferStatus({ id: booking.id, status: booking.status });
      })
      .catch(() => {
        // Unknown: the bar keeps "View offer", which opens the booking.
      });
    return () => {
      cancelled = true;
    };
  }, [offerBookingId]);

  useEffect(() => {
    if (!talentId || !needsProfile) return;
    let cancelled = false;
    void getTalentPublicProfile(talentId)
      .then((profile) => {
        if (cancelled) return;
        setGallery(profile.media);
        setTalentLook({ talentId, heightCm: profile.heightCm, weightKg: profile.weightKg });
      })
      .catch((err: unknown) => {
        // The look marking is an enhancement; the gallery falls back to none.
        // Dev only: TALENT_PROFILE_UNAVAILABLE or NOT_FOUND (profile-load-error).
        if (__DEV__) {
          const { status, code } = (err ?? {}) as { status?: number; code?: string };
          console.warn('[applicant-profile] public profile read failed:', status, code);
        }
        if (!cancelled) setGallery([]);
      });
    return () => {
      cancelled = true;
    };
  }, [talentId, needsProfile]);

  /**
   * Move to the next/previous applicant.
   *
   * `replace`, not `push`: twenty applicants reviewed in a row would
   * otherwise be twenty entries deep in the back stack, and Back should
   * return to the list, not walk the queue in reverse.
   */
  const goTo = useCallback(
    (applicationId: string) => {
      router.replace({
        pathname: '/applications/[id]',
        params: { id: applicationId },
      } as never);
    },
    [router],
  );

  /**
   * Keep the queue honest after an action.
   *
   * If the new status moves this applicant out of the folder being walked,
   * drop them so Next never lands on someone who is no longer in the list.
   * The pager itself STAYS, holding the neighbours it already had — removing
   * the current item does not change who came before or after it, and losing
   * the arrows mid-review is the thing that sends a producer back to the
   * list they were trying to work through.
   */
  const reconcileQueue = useCallback((applicationId: string, status: ApplicationStatus) => {
    const queue = getApplicantQueue();
    if (!queue || !leavesFolder(queue.folder, status)) return;
    removeFromQueue(applicationId);
    setPosition((prev) =>
      prev ? { ...prev, total: Math.max(0, prev.total - 1) } : prev,
    );
  }, []);

  const refresh = useCallback(async () => {
    if (!id) return;
    try {
      const app = await getApplication(id);
      setLoad({ status: 'ready', app });
      setNotes({ id, count: app.noteCount ?? null });
    } catch (err) {
      const message =
        apiErrorCopy(err, t, {
          fallbackKey: 'applications.errors.load',
          audience: API_ERROR_AUDIENCES.PRODUCER,
        });
      setLoad({ status: 'error', message });
    }
  }, [id, t]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  // A delete in the notes sheet is sent when its Undo window closes, which
  // can be after the refocus refetch above; the sheet publishes the count.
  useEffect(
    () =>
      onNoteCountChanged((applicationId, count) => {
        setNotes((prev) => (prev && prev.id === applicationId ? { id: applicationId, count } : prev));
      }),
    [],
  );

  const onShortlist = async () => {
    if (busy || !id) return;
    setBusy(true);
    try {
      const updated = await shortlistApplication(id);
      setLoad({ status: 'ready', app: updated });
      reconcileQueue(id, updated.status);
      toast.showSuccess(t('applications.shortlistSuccess'));
    } catch (err) {
      // A block closed it: "This application is closed.", then re-read.
      if (isApplicationClosedError(err)) void refresh();
      if (isProjectTeamRefusal(err)) setContextRead((n) => n + 1);
      toast.showServerError(
        apiErrorCopy(err, t, {
          fallbackKey: 'applications.errors.shortlistFailed',
          audience: API_ERROR_AUDIENCES.PRODUCER,
        }),
      );
    } finally {
      setBusy(false);
    }
  };

  /**
   * Take them back off the shortlist.
   *
   * Shortlist used to be a one-way door, so the only correction for a
   * mis-tapped row was Reject — which tells a talent they are out of a job
   * they were never considered for. The server notifies nobody for this.
   */
  const onUnshortlist = async () => {
    if (busy || !id) return;
    setBusy(true);
    try {
      const updated = await unshortlistApplication(id);
      setLoad({ status: 'ready', app: updated });
      reconcileQueue(id, updated.status);
      toast.showInfo(t('applications.unshortlistSuccess'));
    } catch (err) {
      if (isApplicationClosedError(err)) void refresh();
      if (isProjectTeamRefusal(err)) setContextRead((n) => n + 1);
      toast.showServerError(
        apiErrorCopy(err, t, {
          fallbackKey: 'applications.errors.unshortlistFailed',
          audience: API_ERROR_AUDIENCES.PRODUCER,
        }),
      );
    } finally {
      setBusy(false);
    }
  };

  // Pass tells the talent they are out, and there is no way back from it, so
  // it asks first. Shortlist stays one tap: Remove-from-shortlist undoes it.
  const onReject = () => {
    if (busy || !id) return;
    const name = load.status === 'ready' ? load.app.talent?.displayName ?? '' : '';
    confirmSheet.show({
      title: t('applications.rejectConfirmTitle', { name: isolate(name) }),
      message: t('applications.rejectConfirmBody'),
      actions: [
        {
          label: t('applications.rejectCta'),
          variant: 'destructive',
          onPress: () => void doReject(),
        },
      ],
      cancelLabel: t('common.cancel'),
    });
  };

  const doReject = async () => {
    if (busy || !id) return;
    setBusy(true);
    try {
      const updated = await rejectApplication(id);
      setLoad({ status: 'ready', app: updated });
      reconcileQueue(id, updated.status);
      toast.showInfo(t('applications.rejectSuccess'));
    } catch (err) {
      if (isApplicationClosedError(err)) void refresh();
      if (isProjectTeamRefusal(err)) setContextRead((n) => n + 1);
      toast.showServerError(
        apiErrorCopy(err, t, {
          fallbackKey: 'applications.errors.rejectFailed',
          audience: API_ERROR_AUDIENCES.PRODUCER,
        }),
      );
    } finally {
      setBusy(false);
    }
  };

  const onBookConfirm = async (offer: OfferDraft) => {
    if (busy || !id) return;
    setBusy(true);
    try {
      const booking = await issueBooking(id, issueBookingBody(offer));
      setBookSheetOpen(false);
      toast.showSuccess(t('bookings.issuedSuccess'));
      // Navigate into the new booking detail so the producer sees the
      // booked state immediately + can cancel/complete from there.
      router.replace({
        pathname: '/bookings/[id]',
        params: { id: booking.id },
      } as never);
    } catch (err) {
      const fieldErrors = offerFieldErrors(err);
      if (fieldErrors) {
        setOfferErrors(fieldErrors);
        return;
      }
      // B6: the permission changed under the sheet; re-read it and close.
      if (isProjectTeamRefusal(err)) {
        closeOfferSheet();
        setContextRead((n) => n + 1);
      }
      toast.showServerError(
        apiErrorCopy(err, t, {
          fallbackKey: 'bookings.errors.issueFailed',
          audience: API_ERROR_AUDIENCES.PRODUCER,
        }),
      );
    } finally {
      setBusy(false);
    }
  };

  const closeOfferSheet = () => {
    setBookSheetOpen(false);
    setOfferErrors({});
  };

  const onBack = () => safeBack(router, backFallback);
  const pageTitle = t('applications.producer.detailTitle');

  if (load.status !== 'ready') {
    return (
      <ProjectPage title={pageTitle} onBack={onBack}>
        <ProjectPageState
          error={load.status === 'error' ? load.message : null}
          errorTitle={t('applications.errors.load')}
          backLabel={t('common.back')}
          onBack={onBack}
        />
      </ProjectPage>
    );
  }

  const { app } = load;
  if (!app.talent) {
    return <ProjectPage title={pageTitle} onBack={onBack}>{null}</ProjectPage>;
  }
  const { talent } = app;
  const marks = applicantMarks(talent, context?.role.ageGroup, guardianMinors);

  const castingOpen = projectAcceptsCastingActions(context?.project ?? null);
  const roleHint = context ? applicantRoleHint(talent, context.role) : null;
  const attachments = resolveAttachments(
    app.selectedMediaIds,
    attachmentsOf(app),
    gallery,
  );
  const attachmentsLoading =
    app.selectedMediaIds.length > 0 && attachmentsOf(app) === null && gallery === null;

  // UX phase B6: the caller's permission on the project. Until the project
  // is read nothing gated is offered.
  const can = (action: Parameters<typeof projectAllows>[1]) => projectAllows(context?.project, action);
  const isLive = app.status === 'SUBMITTED' || app.status === 'SHORTLISTED';
  // Not this time (the dock) and Remove from shortlist ("…") both decide.
  const showMore = isLive && can('APPLICANT_DECIDE');
  // Null when the server predates notes: then the row is left out.
  const notesSubtitle = notes && notes.id === id ? noteCountLabel(notes.count, t) : null;
  const openNotes = () =>
    router.push({
      pathname: '/applications/[id]/notes',
      params: {
        id: app.id,
        name: firstName(talent.displayName),
        // A hint only: the sheet reads the project (and permission) itself.
        ...(context ? { projectId: context.project.id } : {}),
      },
    } as never);
  const openProfile = () =>
    // ApplicationTalentPreview.id is the TalentProfile id (ecc-backend #33).
    router.push(talentProfileHref(talent.id) as never);

  // "…": the correction, Remove from shortlist. Not this time is the dock's
  // round button; Shortlist / Make an offer its primary.
  const openMoreMenu = () => {
    confirmSheet.show({
      presentation: 'menu',
      title: talent.displayName,
      actions: [
        {
          label: t('applications.unshortlistCta'),
          variant: 'secondary' as const,
          onPress: () => void onUnshortlist(),
        },
      ],
      cancelLabel: t('common.cancel'),
    });
  };

  // An offer is out unless its booking is known to be over (declined or
  // cancelled): then the producer may offer again.
  const offerClosed =
    offerStatus !== null &&
    offerStatus.id === app.activeBookingId &&
    (offerStatus.status === BookingStatuses.CANCELLED || offerStatus.status === BookingStatuses.DECLINED);
  const openBooking = () => {
    if (app.activeBookingId) {
      router.push({
        pathname: '/bookings/[id]',
        params: { id: app.activeBookingId },
      } as never);
    }
  };

  // An archived draft holds shortlisting and new offers until it is live
  // again (the board says so too). A CLOSED call keeps Make an offer, as
  // before: only shortlisting stops there.
  const archived = context !== null && isArchivedDraft(context.project);

  // One primary in the bottom bar; none once the application is closed.
  const primary =
    app.status === 'SUBMITTED' && can('APPLICANT_SHORTLIST')
      ? {
          label: t('applications.shortlistCta'),
          onPress: () => void onShortlist(),
          disabled: busy || !castingOpen,
        }
      : app.status === 'SHORTLISTED' && app.activeBookingId && !offerClosed
        ? {
            label: t('applications.producer.viewOfferCta'),
            onPress: openBooking,
            disabled: busy,
          }
        : app.status === 'SHORTLISTED' && can('OFFER_SEND')
          ? {
              label: t('applications.producer.makeOfferCta'),
              onPress: () => setBookSheetOpen(true),
              disabled: busy || archived,
            }
          : app.status === 'BOOKED'
            ? {
                label: t('bookings.openBookingCta', { defaultValue: 'Open booking' }),
                onPress: openBooking,
                disabled: !app.activeBookingId,
              }
            : null;

  const meta = [
    talent.gender
      ? t(`projects.role.genderOptions.${talent.gender}`, {
          defaultValue: talent.gender,
        })
      : null,
    talent.ageYears !== null ? `${talent.ageYears}` : null,
    // The place in the UI language only (stored cities are often Arabic).
    talent.governorate ? isolate(governorateLabel(talent.governorate, lang)) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const outsideAge = roleHint?.ageFit === 'below' || roleHint?.ageFit === 'above';
  // Same advisory as age, for the look ranges: only an outside value is
  // named; a missing one is a gap in the comp card, not a mismatch.
  const look = talentLook?.talentId === talent.id ? talentLook : null;
  const outsideHeight =
    look !== null &&
    context !== null &&
    isOutsideRange(rangeFit(look.heightCm, context.role.heightMinCm, context.role.heightMaxCm));
  const outsideWeight =
    look !== null &&
    context !== null &&
    isOutsideRange(rangeFit(look.weightKg, context.role.weightMinKg, context.role.weightMaxKg));
  const statusLabel =
    app.status === 'REJECTED'
      ? t('applications.folderNo')
      : t(`applications.status.${app.status}`, { defaultValue: app.status });
  const closedNote =
    app.status === 'REJECTED'
      ? t('applications.rejectedBanner')
      : app.status === 'WITHDRAWN'
        ? t('applications.withdrawnBanner')
        : archived && (app.status === 'SUBMITTED' || app.status === 'SHORTLISTED')
          ? t('applications.archivedProjectHint')
          : !castingOpen && app.status === 'SUBMITTED'
            ? t('applications.closedProjectHint')
            : null;

  // Lists use the locale's comma ("، " in Arabic).
  const categories = joinList(
    displayTalentCategories(talent.categories).map((c) => talentCategoryLabel(t, c)),
    lang,
  );
  const skills = joinList(skillLabels(skillIndex, talent.highlightSkills, lang), lang);

  // The dock: Message and Not this time as round buttons, the one primary.
  // B6: Message for those who may message, Not this time for those who decide.
  const dockSecondary: FloatingActionSecondary[] = [
    ...(app.threadId && can('MESSAGE')
      ? [
          {
            key: 'message',
            accessibilityLabel: t('applications.producer.messageA11y', {
              name: isolate(firstName(talent.displayName)),
            }),
            icon: ({ color: ink }: { color: string }) => (
              <IconSymbol name="bubble.left" size={DOCK_ICON} color={ink} />
            ),
            onPress: () =>
              router.push({ pathname: '/threads/[id]', params: { id: app.threadId as string } } as never),
          },
        ]
      : []),
    ...(showMore
      ? [
          {
            key: 'reject',
            accessibilityLabel: t('applications.rejectCta'),
            icon: ({ color: ink }: { color: string }) => <IconSymbol name="xmark" size={DOCK_ICON} color={ink} />,
            onPress: onReject,
            disabled: busy,
          },
        ]
      : []),
  ];
  const hasDock = primary !== null || dockSecondary.length > 0;

  const decisions: {
    key: string;
    label: string;
    variant: 'primary' | 'secondary' | 'destructive';
    onPress: () => void;
    disabled?: boolean;
  }[] = [
    ...(primary ? [{ key: 'primary', variant: 'primary' as const, ...primary }] : []),
    ...(showMore ? [{ key: 'reject', label: t('applications.rejectCta'), variant: 'destructive' as const, onPress: onReject, disabled: busy }] : []),
  ];

  return (
    <ProjectPage
      title={pageTitle}
      onBack={onBack}
      actions={
        <>
          {/* Next / previous applicant, only when the producer arrived from
              an applicant list (up and down: stepping never reads as Back). */}
          {position ? <ApplicantPager position={position} busy={busy} onGo={goTo} /> : null}
          {app.status === 'SHORTLISTED' && showMore ? (
            <RoundButton
              accessibilityLabel={t('applications.producer.moreActionsA11y')}
              onPress={openMoreMenu}
              disabled={busy}
            >
              {({ color: ink }) => <MoreIcon color={ink} size={PAGER_ICON} />}
            </RoundButton>
          ) : null}
        </>
      }
      bottomBar={
        hasDock ? (
          <FloatingActionBar
            secondary={dockSecondary}
            primary={
              primary
                ? {
                    label: primary.label,
                    onPress: primary.onPress,
                    disabled: primary.disabled,
                    loading: busy && app.status === 'SUBMITTED',
                  }
                : undefined
            }
          />
        ) : undefined
      }
      overlays={
        <>
          <MediaViewerModal
            media={[...attachments.items]}
            initialIndex={viewerIndex ?? 0}
            visible={viewerIndex !== null}
            onClose={() => setViewerIndex(null)}
          />
          {/* Send offer (R-15) */}
          <OfferSheet
            visible={bookSheetOpen}
            talentName={talent.displayName}
            talentPhotoUrl={talent.primaryPhotoUrl}
            role={context?.role ?? null}
            project={context?.project ?? null}
            busy={busy}
            serverErrors={offerErrors}
            onFieldEdited={(field) => setOfferErrors((prev) => ({ ...prev, [field]: undefined }))}
            onConfirm={onBookConfirm}
            onCancel={closeOfferSheet}
          />
        </>
      }
    >
      <ScrollView
        scrollIndicatorInsets={hasDock ? barInset.scrollIndicatorInsets : undefined}
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: hasDock ? barInset.contentPadding : space[16],
          gap: space[6],
        }}
      >
        {/* Faces lead: the comp-card picks for this application, else the
            headshot. Tap opens the full-screen viewer. */}
        <Stack gap={2}>
          <MediaStrip
            items={attachments.items}
            loading={attachmentsLoading}
            fallbackPhotoUrl={talent.primaryPhotoUrl}
            name={talent.displayName}
            onOpen={(index) => setViewerIndex(index)}
          />
          {!attachmentsLoading && attachments.unresolvedCount > 0 ? (
            <Text variant="footnote" tone="secondary">
              {t('applications.attachmentsUnavailable', {
                count: attachments.unresolvedCount,
              })}
            </Text>
          ) : null}
        </Stack>

        {/* Identity, as on the design's profile: "Name, age" with the check,
            the talent types, then the place; the one status under it. */}
        <Stack gap={3}>
          <Stack gap={1}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
              <Text variant="title1" accessibilityRole="header" uiDirection style={{ flexShrink: 1 }}>
                {talent.ageYears !== null
                  ? t('applications.producer.nameAge', { name: isolate(talent.displayName), age: talent.ageYears })
                  : talent.displayName}
              </Text>
              {talent.verifiedAt ? <VerifiedCheck size={20} /> : null}
            </View>
            {categories ? (
              <Text variant="subhead" tone="secondary">
                {categories}
              </Text>
            ) : null}
            <Text variant="subhead" tone="secondary">
              {/* Q1 (P-27): a minor is flagged where the age is read; B7
                  (switch on): a guardian-managed child, calmly on a role
                  for minors, beside the warning on any other role. */}
              {marks.minorWarning ? (
                <Text variant="subhead" tone="danger">
                  {`${t('applications.minor', { defaultValue: 'Minor' })} · `}
                </Text>
              ) : null}
              {marks.guardianMark ? `${t('guardian.mark')} · ` : null}
              {meta}
            </Text>
          </Stack>
          <Tag label={statusLabel} tone={applicationStatusTone(app.status)} alignSelf="flex-start" />
        </Stack>

        {app.note ? (
          <Section title={t('applications.coverNoteLabel', { defaultValue: 'Cover note' })}>
            <Surface>
              <Text variant="body">{app.note}</Text>
            </Surface>
          </Section>
        ) : null}

        {/* The application against the role, as one facts card. Outside a
            range is advisory: words, not a colour alarm. */}
        <Section title={t('applications.producer.profileSection')}>
          <FactsCard>
            <Fact label={t('applications.producer.factRole')} value={roleHint ? roleHint.roleTitle : null} />
            <Fact
              label={t('applications.producer.factRoleAge')}
              value={
                roleHint && (roleHint.ageMin !== null || roleHint.ageMax !== null)
                  ? numberRange(roleHint.ageMin ?? '–', roleHint.ageMax ?? '–')
                  : null
              }
            />
            <Fact
              label={t('applications.producer.factFit')}
              value={
                [
                  outsideAge ? t('applications.outsideAgeRange') : null,
                  outsideHeight ? t('applications.outsideHeightRange') : null,
                  outsideWeight ? t('applications.outsideWeightRange') : null,
                ]
                  .filter(Boolean)
                  .join(' · ') || null
              }
            />
            <Fact label={t('talent.skillsLabel', { defaultValue: 'Skills' })} value={skills || null} />
          </FactsCard>
        </Section>

        {contextFailed ? (
          <EmptyState
            message={t('applications.producer.contextFailed')}
            action={{
              label: t('common.retry'),
              onPress: () => {
                setContextFailed(false);
                setContextRead((n) => n + 1);
              },
            }}
          />
        ) : null}

        <ListGroup>
          {notesSubtitle ? (
            <ListRow icon="note.text" title={t('applicantNotes.rowTitle')} subtitle={notesSubtitle} onPress={openNotes} />
          ) : null}
          <ListRow
            icon="person.crop.circle"
            title={t('applications.producer.viewFullProfile')}
            onPress={openProfile}
            accessibilityLabel={t('profile.openTalentProfile', {
              defaultValue: 'View {{name}}',
              name: isolate(talent.displayName),
            })}
          />
        </ListGroup>

        {/* The design's Application decision card: the same actions as the
            dock, each where the caller's permission allows it. */}
        {decisions.length > 0 ? (
          <Section title={t('applications.producer.decisionSection')}>
            <Surface>
              <Stack gap={2}>
                {decisions.map((d) => (
                  <Button
                    key={d.key}
                    label={d.label}
                    variant={d.variant}
                    size="lg"
                    fullWidth
                    disabled={d.disabled}
                    onPress={d.onPress}
                  />
                ))}
              </Stack>
            </Surface>
          </Section>
        ) : null}

        {closedNote ? <Notice message={closedNote} /> : null}
      </ScrollView>
    </ProjectPage>
  );
}

// =============================================================================
// MediaStrip — the application's comp-card picks as a horizontal strip of
// 4:5 frames (radius 12). With no picks, the headshot alone.
// =============================================================================
function MediaStrip({
  items,
  loading,
  fallbackPhotoUrl,
  name,
  onOpen,
}: {
  items: readonly MediaAssetView[];
  loading: boolean;
  fallbackPhotoUrl: string | null;
  name: string;
  onOpen: (index: number) => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const frame = {
    height: MEDIA_HEIGHT,
    aspectRatio: HEADSHOT_RATIO,
    borderRadius: radius.md,
    overflow: 'hidden' as const,
    backgroundColor: theme.chip,
  };

  if (loading) return <View style={frame} />;

  if (items.length === 0) {
    return (
      <View style={[frame, { alignItems: 'center', justifyContent: 'center' }]}>
        {fallbackPhotoUrl ? (
          <Image
            source={{ uri: fallbackPhotoUrl }}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
            accessibilityLabel={t('applications.producer.headshotA11y', { name })}
          />
        ) : (
          <Avatar name={name} size={96} />
        )}
      </View>
    );
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -space[4] }}
      contentContainerStyle={{ paddingHorizontal: space[4], gap: space[2] }}
    >
      {items.map((media, index) => (
        <Pressable
          key={media.id}
          onPress={() => onOpen(index)}
          accessibilityRole="imagebutton"
          accessibilityLabel={t(
            media.kind === 'VIDEO'
              ? 'applications.attachmentVideoA11y'
              : 'applications.attachmentPhotoA11y',
            { index: index + 1 },
          )}
          style={frame}
        >
          <Image
            source={{ uri: media.thumbUrl ?? media.url }}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
          />
          {media.kind === 'VIDEO' ? (
            <View
              style={{
                position: 'absolute',
                bottom: space[2],
                end: space[2],
                paddingHorizontal: space[2],
                paddingVertical: 2,
                borderRadius: radius.pill,
                backgroundColor: color.scrim.overlay,
              }}
            >
              <Text variant="caption" compact style={{ color: color.onMedia.primary }}>
                {t('applications.attachmentVideoBadge')}
              </Text>
            </View>
          ) : null}
        </Pressable>
      ))}
    </ScrollView>
  );
}

// =============================================================================
// OfferSheet — Send offer (R-15; UI/UX step 4b layout). The modal grammar
// keeps one big footer button here ("Send offer") and Cancel in the sheet
// header. A fat-finger on the dock's primary never fires the offer: this
// sheet is the confirmation. Who and what first (the talent, the role and
// project), then the terms the booking takes from the role as they stand
// (pay, shoot dates), the optional note, and under the button the sentence
// that ON-SET does not handle payments or contracts.
//
// B8: an optional Reply by day (the calendar the app uses for dates, from
// today in Cairo up to the first shoot day) with Remove date once picked,
// and optional Usage rights (at most 1000). Both are informational: the
// talent can still answer after the day. Each is sent only when set
// (offer-extras.ts), and a refusal of either lands under its field.
// =============================================================================

/** What the sheet sends: the note and the two optional B8 terms. */
interface OfferDraft {
  note: string;
  /** A Cairo calendar day, `YYYY-MM-DD`, or null. */
  replyBy: string | null;
  usageTerms: string;
  /** The offer's stored tick (contract B5); undefined while unticked. */
  consents: ConsentItem[] | undefined;
}

function OfferSheet({
  visible,
  talentName,
  talentPhotoUrl,
  role,
  project,
  busy,
  serverErrors,
  onFieldEdited,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  talentName: string;
  talentPhotoUrl: string | null;
  /** Null until the applicant's role is known: the terms rows wait for it. */
  role: RoleView | null;
  project: ProjectView | null;
  busy: boolean;
  /** The server's refusal of a field, until that field is edited. */
  serverErrors: OfferFieldErrors;
  onFieldEdited: (field: keyof OfferFieldErrors) => void;
  onConfirm: (offer: OfferDraft) => void;
  onCancel: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const [note, setNote] = useState('');
  const [replyBy, setReplyBy] = useState<string | null>(null);
  const [usageTerms, setUsageTerms] = useState('');
  // Contract B5: "ON-SET does not handle payments or contracts"; Send waits for it.
  const offerTick = useConsentTicks(CONSENT_TICKS_FOR.offer);

  // Reset the draft whenever the sheet closes (cancel, scrim tap, or a
  // successful confirm) so a stale note or tick never leaks into the next open.
  const [wasVisible, setWasVisible] = useState(visible);
  if (wasVisible !== visible) {
    setWasVisible(visible);
    if (!visible) {
      setNote('');
      setReplyBy(null);
      setUsageTerms('');
      offerTick.reset();
    }
  }

  const shootStart = project?.shootStart ?? null;
  const bounds = replyByBounds(shootStart);
  // With the first shoot day already behind today no day can pass both
  // rules, so the field is left out rather than offered empty.
  const replyByOpen = replyBySettable(bounds);
  const replyIssue = replyByIssue(replyBy, shootStart) ?? serverErrors.replyBy ?? null;
  const usageIssue = usageTermsIssue(usageTerms) ?? serverErrors.usageTerms ?? null;
  const canSend = !busy && replyIssue === null && usageIssue === null && offerTick.complete;

  const pickReplyBy = (iso: string | null) => {
    setReplyBy(iso ? iso.slice(0, CALENDAR_DAY_LENGTH) : null);
    onFieldEdited('replyBy');
  };

  const roleLine = role && project ? [role.title, project.title].join(' · ') : null;
  const dates = project ? shootSpan(project, lang, t) : null;

  return (
    <FormSheet
      visible={visible}
      title={t('applications.producer.sendOfferCta')}
      onCancel={onCancel}
      scrimLabel={t('common.cancel')}
      busy={busy}
      footer={
        <Button
          label={t('applications.producer.sendOfferCta')}
          variant="primary"
          size="lg"
          fullWidth
          disabled={!canSend}
          loading={busy}
          accessibilityHint={offerTick.complete ? undefined : t('consents.tickToContinue')}
          onPress={() => onConfirm({ note, replyBy, usageTerms, consents: offerTick.consents() })}
        />
      }
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
        <Avatar name={talentName} photoUrl={talentPhotoUrl} size={48} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="headline" numberOfLines={1}>
            {talentName}
          </Text>
          {roleLine ? (
            <Text variant="subhead" tone="secondary" numberOfLines={1} uiDirection>
              {roleLine}
            </Text>
          ) : null}
        </View>
      </View>

      <ListGroup
        header={t('applications.producer.offerTerms')}
        footer={t('applications.producer.offerFooter', { name: isolate(talentName) })}
      >
        {role ? <OfferPayRow pay={{ payStatus: role.payStatus, payAmountEgp: role.payAmountEgp }} /> : null}
        {dates ? <ListRow kind="fact" title={t('applications.producer.offerDates')} value={dates} /> : null}
      </ListGroup>

      <Input
        label={t('applications.producer.offerNoteLabel')}
        value={note}
        onChangeText={setNote}
        placeholder={t('bookings.noteLabel', {
          defaultValue: 'Optional note (shoot date, pickup info)',
        })}
        multiline
        numberOfLines={3}
      />

      {replyByOpen ? (
        <Stack gap={2}>
          <DateField
            label={t('applications.producer.offerReplyByLabel')}
            helper={t('applications.producer.offerReplyByHint')}
            error={replyIssue ? t(REPLY_BY_ISSUE_COPY[replyIssue]) : undefined}
            value={replyBy ? shootDayToIso(replyBy) : null}
            onChange={pickReplyBy}
            // Cairo days, not the phone's: the same bounds the server applies.
            minDate={calendarDayToLocalDate(bounds.min)}
            maxDate={bounds.max ? calendarDayToLocalDate(bounds.max) : undefined}
            placeholder={t('common.pickDate')}
            disabled={busy}
          />
          {/* Always drawn (no control appears mid-form); idle until a day is set. */}
          <View style={{ alignSelf: 'flex-start' }}>
            <Button
              label={t('applications.producer.offerReplyByClear')}
              accessibilityLabel={t('applications.producer.offerReplyByClearA11y')}
              variant="ghost"
              size="sm"
              disabled={busy || !replyBy}
              onPress={() => pickReplyBy(null)}
            />
          </View>
        </Stack>
      ) : null}

      <UsageTermsField
        value={usageTerms}
        onChangeText={(text) => {
          setUsageTerms(text);
          onFieldEdited('usageTerms');
        }}
        issue={usageIssue}
        disabled={busy}
      />

      <ConsentTicks ticks={offerTick} disabled={busy} />
    </FormSheet>
  );
}

function OfferPayRow({ pay }: { pay: OfferPay }) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const { label, a11y } = usePayLabel(pay.payStatus, pay.payAmountEgp, lang);
  return (
    <ListRow
      kind="fact"
      title={t('applications.producer.payLabel')}
      value={label}
      accessibilityLabel={a11y}
    />
  );
}

/** A list-group fact whose value can wrap: label above, value below. */

// =============================================================================
// ApplicantPager — previous / next applicant as round up and down buttons in
// the page header (the Mail idiom), so stepping never reads as Back.
// -----------------------------------------------------------------------------
// A producer reviewing a shortlist works through it in order; making them
// back out to the list between every applicant is the difference between
// triaging twenty people and giving up after five. When the queue holds
// fewer than the folder total, Next simply stops at the end of what is
// loaded — the producer goes back and loads more, where that control lives.
// =============================================================================
function ApplicantPager({
  position,
  busy,
  onGo,
}: {
  position: QueuePosition;
  busy: boolean;
  onGo: (applicationId: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}
      accessibilityLabel={t('applications.pager.position', {
        index: position.index,
        count: position.total,
      })}
    >
      <RoundButton
        accessibilityLabel={t('applications.pager.previous')}
        disabled={busy || !position.prevId}
        onPress={() => position.prevId && onGo(position.prevId)}
      >
        {({ color: ink }) => <PagerChevron direction="up" color={ink} />}
      </RoundButton>
      <RoundButton
        accessibilityLabel={t('applications.pager.next')}
        disabled={busy || !position.nextId}
        onPress={() => position.nextId && onGo(position.nextId)}
      >
        {({ color: ink }) => <PagerChevron direction="down" color={ink} />}
      </RoundButton>
    </View>
  );
}

export default withProducerRoute(ProducerApplicationDetailScreen);
