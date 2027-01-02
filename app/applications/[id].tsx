import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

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
  NativeHeader,
  NavBarInset,
  Notice,
  Stack,
  Surface,
  Tag,
  Text,
  useFloatingActionBarInset,
  useScrollUnderNavBar,
  useShellEdges,
  useToast,
  type ConfirmSheetAction,
  type FloatingActionSecondary,
} from '@/src/design/components';
import { usePayLabel } from '@/src/design/components/PayBadge';
import { MoreIcon } from '@/src/design/icons/MoreIcon';
import { applicationStatusTone } from '@/src/design/status-tones';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { API_ERROR_AUDIENCES, apiErrorCopy } from '@/src/lib/api-error-copy';
import { withProducerRoute } from '@/src/lib/route-guard';
import { applicantMarks } from '@/src/lib/guardian-minors';
import { useGuardianMinors } from '@/src/store/public-features';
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
  restoreToQueue,
  type ApplicantQueue,
  type QueuePosition,
} from '@/src/lib/applicant-queue';
import {
  afterDecision,
  DecisionEvents,
  emitDecisionChange,
  onDecisionChange,
  positionLabel,
  scheduleDecision,
  undoAction,
  stepTarget,
  StepDirections,
  type AfterDecision,
  type StepDirection,
} from '@/src/lib/applicant-decision';
import { applicantFit, fitLineKeys } from '@/src/lib/applicant-fit';
import { applicantPhotos } from '@/src/lib/applicant-photos';
import { attachmentsOf, resolveAttachments } from '@/src/lib/application-attachments';
import { readApplicantProject } from '@/src/lib/applicant-project';
import { projectAcceptsCastingActions } from '@/src/lib/applicant-role-context';
import { getProducerBooking, issueBooking } from '@/src/lib/booking-client';
import { calendarDayToLocalDate } from '@/src/lib/apply-deadline';
import { appDeferredCommits, UNDO_COMMIT_DELAY_MS } from '@/src/lib/deferred-commit';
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
import { ProfileModes, shownAge, withoutProducerHiddenFields } from '@/src/lib/profile-view-model';
import { isArchivedDraft } from '@/src/lib/project-lifecycle';
import { isProjectTeamRefusal, projectAllows } from '@/src/lib/project-team';
import { shootSpan } from '@/src/screens/booking/booking-facts';
import type { OfferPay } from '@/src/screens/booking/OfferPayLine';
import { UsageTermsField } from '@/src/screens/booking/UsageTermsField';
import { ProjectPage, ProjectPageState } from '@/src/screens/projects/ProjectPage';
import { ReportSheet } from '@/src/screens/ReportSheet';
import { ProfileHeroPager } from '@/src/screens/talent-profile/ProfileHeroPager';
import { TalentProfileView } from '@/src/screens/talent-profile/TalentProfileView';
import type { TalentPublicProfile } from '@/src/shared/dto/credits';
import { shootDayToIso, type ProjectView, type RoleView } from '@/src/shared/dto/project';
import { CALENDAR_DAY_LENGTH } from '@/src/shared/constants/schedule';
import type { ApplicationView } from '@/src/shared/dto/application';
import { BookingStatuses, type ApplicationStatus, type BookingStatus } from '@/src/shared/enums';
import { isolate } from '@/src/lib/bidi';
import { firstName, noteCountLabel } from '@/src/lib/applicant-notes';
import { onNoteCountChanged } from '@/src/lib/applicant-notes-events';

// =============================================================================
// Producer applicant page.
// -----------------------------------------------------------------------------
// The talent profile's own layout (TalentProfileView, its `applicant` slots),
// top to bottom:
//   - the header: Back, "3 of 24" (the place in the list the producer came
//     from; "Talent profile" with no list) and "…": previous / next
//     applicant, Remove from shortlist, Report profile;
//   - the large photo area (the application's picks first), swipeable, with
//     "1/6"; a tap opens it full screen; "Showreel 0:48" when there is one;
//   - name and age, the types and the city (ProfileIdentity);
//   - one card: "Applied for <role>", the cover note, the role-fit line
//     (applicant-fit.ts: only what is known, never a hidden age);
//   - the profile's tabs and their content, then Team notes.
// The decision is in the bottom bar only: Message and Not this time as round
// buttons, and one primary, by status:
//
//   SUBMITTED    → Shortlist
//   SHORTLISTED  → Make an offer (opens the offer sheet, R-15); View offer
//                  → /bookings/:id while an offer is out (the application
//                  stays SHORTLISTED until the talent accepts, and a second
//                  offer is refused: the booking is where it is cancelled)
//   BOOKED       → Open booking → /bookings/:id
//   REJECTED     → no bar; a note
//   WITHDRAWN    → no bar; a note
//
// After Shortlist or Not this time the next person appears by itself, with
// a toast ("Omar moved to Shortlist") and Undo; after the last, the page
// goes back to the list (applicant-decision.ts). Not this time is held for
// the Undo window before it is sent, so an Undo means the talent hears
// nothing; it still goes through when the page is left or the app goes to
// the background, and a failed save says so. Shortlist's Undo takes them
// off the shortlist again on the server.
//
// The offer is gated behind its sheet so a fat-finger on the primary never
// fires a notification + locks the SHORTLISTED app into ISSUED.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; app: ApplicationView };

/** The talent's profile, tagged with whose it is so the next person never shows the last one's. */
type ProfileLoad =
  | { talentId: string; status: 'ready'; data: TalentPublicProfile }
  | { talentId: string; status: 'error' };

/** Where an applicant was taken out of the list, to put them back on Undo. */
interface TakenFromQueue {
  readonly index: number;
  readonly from: Pick<ApplicantQueue, 'projectId' | 'roleId' | 'folder'>;
}

const DOCK_ICON = 22;
const HEADER_ICON = 22;

/** Takes an applicant out of the list being walked when the new status moves them out of it. */
function takeFromQueue(applicationId: string, status: ApplicationStatus): TakenFromQueue | null {
  const queue = getApplicantQueue();
  if (!queue || !leavesFolder(queue.folder, status)) return null;
  const index = queue.ids.indexOf(applicationId);
  if (index < 0) return null;
  removeFromQueue(applicationId);
  return { index, from: { projectId: queue.projectId, roleId: queue.roleId, folder: queue.folder } };
}

function putBackInQueue(applicationId: string, taken: TakenFromQueue | null): void {
  if (taken) restoreToQueue(applicationId, taken.index, taken.from);
}

function ProducerApplicationDetailScreen() {
  const { t, i18n } = useTranslation();
  const guardianMinors = useGuardianMinors();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [busy, setBusy] = useState(false);
  const [bookSheetOpen, setBookSheetOpen] = useState(false);
  // Runs once the offer sheet has finished closing (iOS), then clears.
  const afterSheetRef = useRef<(() => void) | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  // The server's refusal of the offer's reply-by day or usage rights, shown
  // under the field until it is edited or the sheet closes.
  const [offerErrors, setOfferErrors] = useState<OfferFieldErrors>({});
  // Where this applicant sits in the list the producer is walking. Null when
  // they did not arrive from one — a producer following a push notification
  // is not reviewing a queue, and "3 of 24" would be a fiction.
  const [position, setPosition] = useState<QueuePosition | null>(() =>
    id ? positionOf(getApplicantQueue(), id) : null,
  );
  // Re-derive when the id changes in place (adjust-on-change, not an effect,
  // so there is no render with the old applicant's position).
  const [positionFor, setPositionFor] = useState(id);
  if (positionFor !== id) {
    setPositionFor(id);
    setPosition(id ? positionOf(getApplicantQueue(), id) : null);
  }
  // Which role and project this applicant belongs to. The producer's payload
  // carries no role embed, and the role title, the CLOSED-call gate and the
  // caller's permission (UX phase B6) need it. Null until loaded: no gated
  // action shows until then, and a failed read (contextFailed) leaves the
  // screen read-only with a Try again.
  const [context, setContext] = useState<{ project: ProjectView; role: RoleView } | null>(null);
  const [contextFailed, setContextFailed] = useState(false);
  // Bumped to read the project again when the server says the caller's
  // permission on it changed (UX phase B6): its myPermission gates the bar.
  const [contextRead, setContextRead] = useState(0);
  const [profile, setProfile] = useState<ProfileLoad | null>(null);
  const [profileRead, setProfileRead] = useState(0);
  // R-16: the producer's private-note count, kept apart from `load` because
  // write responses (shortlist, reject, …) do not carry it. Tagged with the
  // application id so the next applicant never shows the previous count.
  const [notes, setNotes] = useState<{ id: string; count: number | null } | null>(null);
  // The status of the booking a SHORTLISTED application points at, tagged
  // with its id. activeBookingId stays on a CANCELLED booking until a new
  // offer is issued, so only a booking known to be over brings back "Make an
  // offer"; until it is known (or when the read fails) the bar says "View
  // offer" and the booking screen is the authority.
  const [offerStatus, setOfferStatus] = useState<{ id: string; status: BookingStatus } | null>(null);
  // Not this time, held for its Undo window, on a page that stays (no list
  // to walk): the page shows it as decided until it is sent or undone.
  const [held, setHeld] = useState<{ id: string; status: ApplicationStatus } | null>(null);

  const roleId = load.status === 'ready' ? load.app.roleId : null;
  const offerBookingId =
    load.status === 'ready' && load.app.status === 'SHORTLISTED' ? load.app.activeBookingId : null;
  const talentId = load.status === 'ready' ? load.app.talentId : null;

  // Back from a deep link (push, shared link) has no history. The talent
  // Applications tab is not a producer's (its guard sends them home); go to the
  // applicant's project board when known, else the producer's projects.
  const queueProjectIdForBack = getApplicantQueue()?.projectId ?? null;
  const backProjectId = context?.project.id ?? queueProjectIdForBack;
  const backFallback = (backProjectId ? `/projects/${backProjectId}` : '/(tabs)/projects') as Href;
  const onBack = useCallback(() => safeBack(router, backFallback), [router, backFallback]);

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

  // The talent's profile: the photos, the identity, the tabs. ApplicationView
  // .talentId is the TalentProfile id the public read takes.
  useEffect(() => {
    if (!talentId) return;
    let cancelled = false;
    void getTalentPublicProfile(talentId)
      .then((data) => {
        if (!cancelled) setProfile({ talentId, status: 'ready', data });
      })
      .catch((err: unknown) => {
        // Dev only: TALENT_PROFILE_UNAVAILABLE or NOT_FOUND (profile-load-error).
        if (__DEV__) {
          const { status, code } = (err ?? {}) as { status?: number; code?: string };
          console.warn('[applicant-profile] public profile read failed:', status, code);
        }
        if (!cancelled) setProfile({ talentId, status: 'error' });
      });
    return () => {
      cancelled = true;
    };
  }, [talentId, profileRead]);

  /**
   * Show another applicant.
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

  const refresh = useCallback(async () => {
    if (!id) return;
    try {
      const app = await getApplication(id);
      setLoad({ status: 'ready', app });
      setNotes({ id, count: app.noteCount ?? null });
    } catch (err) {
      const message = apiErrorCopy(err, t, {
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

  // Undo from the toast, while this page shows someone else: bring the
  // person back. On this person: a held decision settled, so read again.
  useEffect(
    () =>
      onDecisionChange((event) => {
        if (event.kind === DecisionEvents.Pending) return;
        if (event.applicationId !== id) {
          if (event.kind === DecisionEvents.Undone) goTo(event.applicationId);
          return;
        }
        setHeld((prev) => (prev && prev.id === event.applicationId ? null : prev));
        void refresh();
      }),
    [goTo, id, refresh],
  );

  /** After a decision: the next person, or back to the list after the last. */
  const moveOn = (after: AfterDecision) => {
    if (after.kind === 'next') goTo(after.applicationId);
    else if (after.kind === 'list') onBack();
  };

  const onShortlist = async () => {
    if (busy || !id || load.status !== 'ready') return;
    const appId = id;
    const name = isolate(firstName(load.app.talent?.displayName) || load.app.talent?.displayName || '');
    const mayUndo = projectAllows(context?.project, 'APPLICANT_DECIDE');
    setBusy(true);
    try {
      const updated = await shortlistApplication(appId);
      const after = afterDecision(position);
      const taken = takeFromQueue(appId, updated.status);
      emitDecisionChange({ applicationId: appId, kind: DecisionEvents.Committed });
      // Undo is the server's unshortlist (SHORTLISTED → SUBMITTED), which
      // notifies nobody; it needs the permission to decide.
      toast.showSuccess(
        t('applications.decision.movedShortlist', { name }),
        mayUndo
          ? {
              action: {
                label: t('common.undo'),
                onPress: () => {
                  void unshortlistApplication(appId).then(
                    () => {
                      putBackInQueue(appId, taken);
                      emitDecisionChange({ applicationId: appId, kind: DecisionEvents.Undone });
                    },
                    (err: unknown) =>
                      toast.showServerError(
                        apiErrorCopy(err, t, {
                          fallbackKey: 'applications.decision.undoFailed',
                          audience: API_ERROR_AUDIENCES.PRODUCER,
                        }),
                      ),
                  );
                },
              },
            }
          : undefined,
      );
      if (after.kind === 'stay') setLoad({ status: 'ready', app: { ...updated, talent: updated.talent ?? load.app.talent } });
      else moveOn(after);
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
   * Not this time: no "Are you sure?", an Undo instead. The decision is held
   * for the Undo window (the talent is told nothing until it is sent), then
   * sent from the app-wide scheduler, so leaving the page does not stop it;
   * the app going to the background sends it at once (app/_layout.tsx).
   */
  const onNotThisTime = () => {
    if (busy || !id || load.status !== 'ready') return;
    const appId = id;
    const name = isolate(firstName(load.app.talent?.displayName) || load.app.talent?.displayName || '');
    const after = afterDecision(position);
    const taken = takeFromQueue(appId, 'REJECTED');
    const decision = scheduleDecision({
      scheduler: appDeferredCommits,
      applicationId: appId,
      delayMs: UNDO_COMMIT_DELAY_MS,
      send: () => rejectApplication(appId),
      onFailed: (err) => {
        putBackInQueue(appId, taken);
        toast.showServerError(
          isApplicationClosedError(err)
            ? apiErrorCopy(err, t, { fallbackKey: 'applications.errors.rejectFailed', audience: API_ERROR_AUDIENCES.PRODUCER })
            : t('applications.decision.notThisTimeFailed', { name }),
        );
      },
    });
    toast.showSuccess(t('applications.decision.movedNotThisTime', { name }), {
      // Back in the list before the page (or the board) reads it. Once
      // sent (the app went to the background) it stands, and Undo says so.
      action: undoAction({
        decision,
        name,
        label: t('common.undo'),
        t,
        toast,
        beforeNotify: () => putBackInQueue(appId, taken),
      }),
    });
    if (after.kind === 'stay') setHeld({ id: appId, status: 'REJECTED' });
    else moveOn(after);
  };

  /**
   * Take them back off the shortlist ("…").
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
      setLoad((prev) =>
        prev.status === 'ready' ? { status: 'ready', app: { ...updated, talent: updated.talent ?? prev.app.talent } } : prev,
      );
      takeFromQueue(id, updated.status);
      setPosition((prev) => (prev ? { ...prev, total: Math.max(0, prev.total - 1) } : prev));
      emitDecisionChange({ applicationId: id, kind: DecisionEvents.Committed });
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

  const onBookConfirm = async (offer: OfferDraft) => {
    if (busy || !id) return;
    setBusy(true);
    try {
      const booking = await issueBooking(id, issueBookingBody(offer));
      toast.showSuccess(t('bookings.issuedSuccess'));
      // Navigate into the new booking detail so the producer sees the
      // booked state immediately + can cancel/complete from there. On iOS
      // only once the sheet has gone (OfferSheet's onDismissed): replacing
      // the screen while its modal is still leaving can leave it blank.
      const openBooking = () =>
        router.replace({
          pathname: '/bookings/[id]',
          params: { id: booking.id },
        } as never);
      if (Platform.OS === 'ios') afterSheetRef.current = openBooking;
      setBookSheetOpen(false);
      if (Platform.OS !== 'ios') openBooking();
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

  const app = load.status === 'ready' ? load.app : null;
  const profileData =
    app && profile && profile.talentId === app.talentId && profile.status === 'ready' ? profile.data : null;
  // As a producer is sent it: the fields a producer must not see go (B2).
  const shown = useMemo(() => (profileData ? withoutProducerHiddenFields(profileData) : null), [profileData]);
  const profileFailed =
    app !== null && profile !== null && profile.talentId === app.talentId && profile.status === 'error';
  const barInset = useFloatingActionBarInset();

  const headerTitle = positionLabel(position, t) ?? t('applications.producer.detailTitle');

  if (!app || (!shown && !profileFailed)) {
    return (
      <ProjectPage title={headerTitle} backFallback={backFallback}>
        <ProjectPageState
          error={load.status === 'error' ? load.message : null}
          errorTitle={t('applications.errors.load')}
          backLabel={t('common.back')}
          onBack={onBack}
        />
      </ProjectPage>
    );
  }
  if (!app.talent) {
    return <ProjectPage title={headerTitle} backFallback={backFallback}>{null}</ProjectPage>;
  }
  const { talent } = app;
  const marks = applicantMarks(talent, context?.role.ageGroup, guardianMinors);
  // A held Not this time shows as decided until it is sent or undone.
  const status: ApplicationStatus = held && held.id === app.id ? held.status : app.status;

  const castingOpen = projectAcceptsCastingActions(context?.project ?? null);
  const picks = resolveAttachments(app.selectedMediaIds, attachmentsOf(app), shown?.media ?? null);

  // UX phase B6: the caller's permission on the project. Until the project
  // is read nothing gated is offered.
  const can = (action: Parameters<typeof projectAllows>[1]) => projectAllows(context?.project, action);
  const isLive = status === 'SUBMITTED' || status === 'SHORTLISTED';
  const mayDecide = isLive && can('APPLICANT_DECIDE');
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

  const step = (direction: StepDirection) => {
    const target = stepTarget(position, direction);
    if (target) goTo(target);
  };

  // "…": previous and next (the list the producer came from), the
  // correction Remove from shortlist, and Report profile.
  const moreActions: ConfirmSheetAction[] = [];
  if (position?.prevId) {
    moreActions.push({
      label: t('applications.pager.previous'),
      icon: 'chevron.up',
      variant: 'secondary',
      onPress: () => step(StepDirections.Previous),
    });
  }
  if (position?.nextId) {
    moreActions.push({
      label: t('applications.pager.next'),
      icon: 'chevron.down',
      variant: 'secondary',
      onPress: () => step(StepDirections.Next),
    });
  }
  if (status === 'SHORTLISTED' && mayDecide) {
    moreActions.push({
      label: t('applications.unshortlistCta'),
      icon: 'arrow.uturn.backward',
      variant: 'secondary',
      onPress: () => void onUnshortlist(),
    });
  }
  moreActions.push({
    label: t('profile.safety.report'),
    icon: 'flag',
    variant: 'secondary',
    onPress: () => setReportOpen(true),
  });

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
    status === 'SUBMITTED' && can('APPLICANT_SHORTLIST')
      ? {
          label: t('applications.shortlistCta'),
          onPress: () => void onShortlist(),
          disabled: busy || !castingOpen,
        }
      : status === 'SHORTLISTED' && app.activeBookingId && !offerClosed
        ? {
            label: t('applications.producer.viewOfferCta'),
            onPress: openBooking,
            disabled: busy,
          }
        : status === 'SHORTLISTED' && can('OFFER_SEND')
          ? {
              label: t('applications.producer.makeOfferCta'),
              onPress: () => setBookSheetOpen(true),
              disabled: busy || archived,
            }
          : status === 'BOOKED'
            ? {
                label: t('bookings.openBookingCta', { defaultValue: 'Open booking' }),
                onPress: openBooking,
                disabled: !app.activeBookingId,
              }
            : null;

  const closedNote =
    status === 'REJECTED'
      ? t('applications.rejectedBanner')
      : status === 'WITHDRAWN'
        ? t('applications.withdrawnBanner')
        : archived && isLive
          ? t('applications.archivedProjectHint')
          : !castingOpen && status === 'SUBMITTED'
            ? t('applications.closedProjectHint')
            : null;

  // The fit line: only from what this page shows, and never a hidden age
  // (the application's age must be there AND the profile must show one).
  const fit = context
    ? applicantFit(
        {
          ageYears: talent.ageYears,
          ageShown: shown !== null && shownAge(shown) !== null,
          heightCm: shown?.heightCm ?? null,
          weightKg: shown?.weightKg ?? null,
        },
        context.role,
      )
    : null;
  const fitLine = fitLineKeys(fit)
    .map((key) => t(key))
    .join(' · ');

  // The bar: Message and Not this time as round buttons, the one primary.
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
    ...(mayDecide
      ? [
          {
            key: 'reject',
            accessibilityLabel: t('applications.rejectCta'),
            icon: ({ color: ink }: { color: string }) => <IconSymbol name="xmark" size={DOCK_ICON} color={ink} />,
            onPress: onNotThisTime,
            disabled: busy,
          },
        ]
      : []),
  ];
  const hasDock = primary !== null || dockSecondary.length > 0;

  const header = (
    <NativeHeader
      title={headerTitle}
      backFallback={backFallback}
      items={[
        {
          type: 'menu',
          label: t('applications.producer.moreActionsA11y'),
          sf: 'ellipsis',
          glyph: (ink) => <MoreIcon color={ink} size={HEADER_ICON} />,
          title: talent.displayName,
          actions: moreActions,
        },
      ]}
    />
  );

  const applicationCard = (
    <Stack gap={3}>
      <Surface>
        <Stack gap={2}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
            <Text variant="headline" style={{ flex: 1 }} uiDirection>
              {context
                ? t('applications.producer.appliedFor', { role: isolate(context.role.title) })
                : t('applications.producer.profileSection')}
            </Text>
            {status !== 'SUBMITTED' ? (
              <Tag
                label={status === 'REJECTED' ? t('applications.folderNo') : t(`applications.status.${status}`)}
                tone={applicationStatusTone(status)}
              />
            ) : null}
          </View>
          {/* Q1 (P-27): a minor in an adult role's inbox is flagged where
              the age is read; B7 (switch on): a guardian-managed child is
              marked by the identity above, calmly, on a role for minors. */}
          {marks.minorWarning ? (
            <Text variant="subhead" tone="danger">
              {t('applications.minor')}
            </Text>
          ) : null}
          {app.note ? <Text variant="body">{app.note}</Text> : null}
          {fitLine ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
              <IconSymbol
                name={fit && fit.outside.length > 0 ? 'info.circle' : 'checkmark.circle'}
                size={18}
                color={theme.text.secondary}
              />
              <Text variant="subhead" tone="secondary" style={{ flex: 1 }}>
                {fitLine}
              </Text>
            </View>
          ) : null}
          {picks.unresolvedCount > 0 ? (
            <Text variant="footnote" tone="secondary">
              {t('applications.attachmentsUnavailable', { count: picks.unresolvedCount })}
            </Text>
          ) : null}
        </Stack>
      </Surface>
      {closedNote ? <Notice message={closedNote} /> : null}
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
    </Stack>
  );

  const teamNotes = notesSubtitle ? (
    <ListGroup>
      <ListRow icon="note.text" title={t('applicantNotes.rowTitle')} subtitle={notesSubtitle} onPress={openNotes} />
    </ListGroup>
  ) : undefined;

  const bottomBar = hasDock ? (
    <FloatingActionBar
      secondary={dockSecondary}
      primary={
        primary
          ? {
              label: primary.label,
              onPress: primary.onPress,
              disabled: primary.disabled,
              loading: busy && status === 'SUBMITTED',
            }
          : undefined
      }
    />
  ) : null;

  const overlays = (
    <>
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
        onDismissed={() => {
          const next = afterSheetRef.current;
          afterSheetRef.current = null;
          next?.();
        }}
      />
      <ReportSheet
        visible={reportOpen}
        subjectType="TALENT_PROFILE"
        subjectId={talent.id}
        subjectLabel={talent.displayName}
        onClose={() => setReportOpen(false)}
      />
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {shown ? (
        <TalentProfileView
          profile={shown}
          mode={ProfileModes.Producer}
          credits={profileData ? { items: profileData.credits, total: profileData.creditsTotal } : undefined}
          bottomInset={hasDock ? barInset.contentPadding : 0}
          scrollIndicatorInsets={hasDock ? barInset.scrollIndicatorInsets : undefined}
          applicant={{
            header,
            ...applicantPhotos(shown, picks.items),
            afterIdentity: applicationCard,
            afterBook: teamNotes,
          }}
        />
      ) : (
        <ProfileUnavailable
          header={header}
          name={talent.displayName}
          photoUrl={talent.primaryPhotoUrl}
          bottomInset={hasDock ? barInset.contentPadding : 0}
          onRetry={() => {
            setProfile(null);
            setProfileRead((n) => n + 1);
          }}
        >
          {applicationCard}
          {teamNotes}
        </ProfileUnavailable>
      )}
      {bottomBar}
      {overlays}
    </View>
  );
}

// =============================================================================
// ProfileUnavailable — the page when the talent's profile could not be read:
// the same header and photo frame (the application's headshot), the name,
// the application card, a Try again in place of the tabs, and Team notes.
// The bottom bar stays: the decision does not need the profile.
// =============================================================================
const TOP_EDGE = ['top'] as const;

function ProfileUnavailable({
  header,
  name,
  photoUrl,
  bottomInset,
  onRetry,
  children,
}: {
  header: ReactElement;
  name: string;
  photoUrl: string | null;
  bottomInset: number;
  onRetry: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const edges = useShellEdges(TOP_EDGE);
  const underNavBar = useScrollUnderNavBar();
  return (
    <SafeAreaView style={{ flex: 1 }} edges={edges}>
      {header}
      <NavBarInset underNavBar>
        <ScrollView
          {...underNavBar}
          contentContainerStyle={{
            paddingHorizontal: space[4],
            paddingTop: space[2],
            paddingBottom: space[16] + bottomInset,
            gap: space[4],
          }}
        >
          <ProfileHeroPager
            photos={photoUrl ? [{ id: 'cover', url: photoUrl, shotType: null, capturedAt: null, mediaIndex: null }] : []}
            name={name}
          />
          <Text variant="title1" accessibilityRole="header">
            {name}
          </Text>
          {children}
          <EmptyState message={t('profile.errors.load')} action={{ label: t('common.retry'), onPress: onRetry }} />
        </ScrollView>
      </NavBarInset>
    </SafeAreaView>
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
  onDismissed,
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
  /** iOS: the sheet has finished closing (FormSheet's onDismissed). */
  onDismissed: () => void;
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
      onDismissed={onDismissed}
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

export default withProducerRoute(ProducerApplicationDetailScreen);
