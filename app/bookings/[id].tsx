import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, ScrollView } from 'react-native';

import {
  Button,
  ConfirmAnchor,
  Input,
  KeyboardScrollView,
  ListGroup,
  ListRow,
  RatingInput,
  RatingStars,
  Section,
  NativeHeader,
  Notice,
  Stack,
  Surface,
  Tag,
  Text,
  useConfirmSheet,
  useToast,
  useScrollUnderNavBar,
} from '@/src/design/components';
import { size, space } from '@/src/design/tokens';
import { MoreIcon } from '@/src/design/icons/MoreIcon';
import { ApiError } from '@/src/lib/api';
import { apiErrorAudienceFor, apiErrorCopy } from '@/src/lib/api-error-copy';
import {
  BOOKING_CLOSED_COPY_KEYS,
  bookingClosedNoteKey,
  isBookingClosed,
} from '@/src/lib/booking-closed';
import { calendarDayToLocalDate } from '@/src/lib/apply-deadline';
import {
  isBookingClosedError,
  isBookingInvalidTransition,
  parseCompleteTooEarly,
  talentShootStepRefusal,
  type TalentShootStepRefusal,
} from '@/src/lib/booking-error-codes';
import { formatDayYear } from '@/src/lib/date-format';
import {
  bookingDetailActions,
  talentShootSteps,
  withKeptProducerPhone,
  type TalentShootStep,
} from '@/src/lib/detail-layout';
import { getProject } from '@/src/lib/project-client';
import { getApplication } from '@/src/lib/application-client';
import { bookingStatusTone } from '@/src/design/status-tones';
import { bookingDates, bookingFee, bookingPlace } from '@/src/lib/booking-facts';
import { Fact, FactsCard } from '@/src/screens/casting/FactsCard';
import { isProjectTeamRefusal, projectAllows } from '@/src/lib/project-team';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { isolate } from '@/src/lib/bidi';
import {
  acceptBooking,
  cancelBooking,
  completeBooking,
  completeMyBooking,
  confirmMyBookingAttendance,
  declineBooking,
  getMyBooking,
  getProducerBooking,
  updateShootPlan,
} from '@/src/lib/booking-client';
import { formatCallTime, shootPlanOf } from '@/src/lib/shoot-plan';
import {
  getBookingRatings,
  RATING_ERROR_CODES,
  submitRating,
} from '@/src/lib/rating-client';
import { AcceptOfferSheet } from '@/src/screens/booking/AcceptOfferSheet';
import { BookingReasonSheet, type BookingReasonMode } from '@/src/screens/booking/BookingReasonSheet';
import { ShootPlanSheet } from '@/src/screens/booking/ShootPlanSheet';
import { TalentBookingBody, talentBookingTitleKey } from '@/src/screens/booking/TalentBookingBody';
import { DetailShell } from '@/src/screens/detail/DetailShell';
import { findOwnApplication, recallApplication } from '@/src/screens/my-application/application-cache';
import { ProjectPage, ProjectPageState } from '@/src/screens/projects/ProjectPage';
import type { BookingView, UpdateShootPlanInput } from '@/src/shared/dto/booking';
import {
  RATING_COMMENT_MAX_LENGTH,
  RATING_MIN_SCORE,
  type BookingRatingsView,
  type RatingView,
} from '@/src/shared/dto/rating';
import { BookingStatuses } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';

// =============================================================================
// Booking detail screen — Sprint 5.
// -----------------------------------------------------------------------------
// Dual-role screen: same route serves talent and producer with role-aware
// data fetching + role-aware action bar. The booking id is globally unique
// so there's no security risk in sharing the path.
//
// Action matrix:
//
//   Status        Talent CTAs          Producer CTAs
//   ─────         ──────────────       ───────────────
//   ISSUED        Accept / Decline     Cancel
//   ACCEPTED      —                    Complete / Cancel
//   DECLINED      (terminal banner)    (terminal banner)
//   CANCELLED     (terminal banner)    (terminal banner)
//   COMPLETED     (terminal banner)    (terminal banner)
//
// Reasons (for decline / cancel) are collected via a small modal sheet
// matching the apply / book confirm sheet pattern.
//
// The producer's layout (UI/UX step 4b): the native navigation bar:
// system Back, "Booking details" and the "…" bar item (Cancel). The ticket is
// the lead card with the facts (the usage rights among them); Manage
// booking opens the application; the payment line says the producer pays
// directly; Mark complete is an amber button in the page
// (bookingDetailActions in src/lib/detail-layout.ts).
//
// B8, producer side: the offer's Reply by day while it is open (quietly
// marked once passed: the talent can still answer) and the talent's own
// marks ("Talent confirmed attendance", "Talent marked the shoot done") as
// dated steps. Each only when set.
//
// The producer's layout: system Back and the "…" bar item (Cancel) float on
// top; the ticket is the lead card with the facts; Mark complete is an
// amber button in the page (bookingDetailActions in src/lib/detail-layout.ts).
//
// The talent's side is drawn by TalentBookingBody under "Offer details" or
// "Shoot details" in the page. Accepting confirms in a sheet, then shows
// the booked screen (bookings/[id]/accepted); coming back re-reads the
// booking, which brings the producer's phone (accept's own response does
// not carry it). A completed shoot is reviewed on bookings/[id]/review.
//
// B8: on an accepted booking the talent confirms attendance and, after the
// last shoot day, marks the shoot done (TalentBookingBody, talentShootSteps).
// The answer becomes the booking on screen (keeping the producer's phone,
// which a write's answer may leave out). A refusal is a calm warning; the
// ones that mean the booking moved on (changed, closed, gone) re-read it,
// and a failed re-read leaves the page as it was.
//
// Simplification step 2: a booking with `closed: true` (a block stands
// between the two sides) has no actions at all: no bar, no "…", no
// paid-on-time question, no rating form. Any action refused with 403
// BOOKING_CLOSED says "This booking is closed." and re-reads the booking.
//
// UX phase B6: a producer's Mark complete and "…" need BOOKING_MANAGE on
// the booking's project, read from that project; until it is read (or when
// the read fails) the producer only views.
//
// Bookings and messages phase: on a booked (ACCEPTED) booking, who may
// manage it shares the call time and the preparation notes in "Call time &
// preparation" (ShootPlanSheet, PATCH /v1/bookings/:id/shoot-plan); the
// talent reads them on their side. "Message talent" / "Message producer"
// open the booking's own threadId when it carries one.
// =============================================================================

/** The statuses where the talent's booking offers the chat. */
const CHAT_STATUSES: ReadonlySet<BookingView['status']> = new Set([
  BookingStatuses.ISSUED,
  BookingStatuses.ACCEPTED,
  BookingStatuses.COMPLETED,
]);

/** The calm line for each refusal of the talent's own marks. */
const SHOOT_STEP_REFUSAL_COPY: Record<Exclude<TalentShootStepRefusal['kind'], 'tooEarly'>, string> = {
  changed: 'bookings.talentSteps.errors.changed',
  closed: BOOKING_CLOSED_COPY_KEYS.refused,
  gone: 'bookings.talentSteps.errors.gone',
};

/** The thanks after each mark. */
const SHOOT_STEP_DONE_COPY: Record<TalentShootStep, string> = {
  attendance: 'bookings.talentSteps.attendanceConfirmed',
  done: 'bookings.talentSteps.markedDone',
};

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; booking: BookingView };


function BookingDetailScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const router = useRouter();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const { id } = useLocalSearchParams<{ id: string }>();
  const session = useSession();
  // Room under the content for the floating action bar.

  // Resolve role — used to pick the correct fetch endpoint + action bar.
  // Defaults to TALENT for unauthenticated edges (shouldn't reach here).
  const role =
    session.status === 'signed-in' ? session.pair.user.role : 'TALENT';
  // Cold-start fallback for Back. The producer Bookings tab is retired
  // (production round 1), so a producer lands on Projects — where the
  // booking's role and applicants live — and a talent on My applications,
  // which lists their BOOKED applications.
  // Producers read the 409 codes in their own words (send, cancel, rate).
  const errorAudience = apiErrorAudienceFor(role);
  const backFallback =
    role === 'PRODUCER' ? '/(tabs)/projects' : '/my-applications';

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [busy, setBusy] = useState(false);
  const [reasonMode, setReasonMode] = useState<BookingReasonMode>(null);
  // T-21: Accept opens the confirmation sheet; the sheet's button accepts.
  const [acceptOpen, setAcceptOpen] = useState(false);
  // iOS: the booked screen opens once the accept sheet has finished closing
  // (FormSheet onDismissed); a push while its Modal is still going away is
  // lost. The sheet stays mounted until then, though the booking is no longer
  // ISSUED.
  const afterAcceptRef = useRef<(() => void) | null>(null);
  const [acceptClosing, setAcceptClosing] = useState(false);
  // B8: the talent's mark being saved, for its button's spinner.
  const [pendingStep, setPendingStep] = useState<TalentShootStep | null>(null);
  const [ratings, setRatings] = useState<BookingRatingsView | null>(null);
  // Talent: the chat with the producer, from the application the booking
  // came from (the booking itself does not carry it). Best-effort.
  const [fetchedThreadId, setFetchedThreadId] = useState<string | null>(null);
  // Producer: whether the caller may manage this booking (B6). False until
  // the booking's project is read.
  const [mayManage, setMayManage] = useState(false);
  // Producer: Message talent, where the permission allows it.
  const [mayMessage, setMayMessage] = useState(false);
  // Producer: the call time & preparation sheet, and its refusal line.
  const [planOpen, setPlanOpen] = useState(false);
  const [planMessage, setPlanMessage] = useState<string | null>(null);
  const [producerThreadId, setProducerThreadId] = useState<string | null>(null);

  // Double-blind ratings block for COMPLETED bookings. Non-fatal on error:
  // the block simply doesn't render, and the focus effect refetches on the
  // next visit.
  const refreshRatings = useCallback(async (bookingId: string) => {
    try {
      setRatings(await getBookingRatings(bookingId));
    } catch {
      setRatings(null);
    }
  }, []);

  const refresh = useCallback(async () => {
    if (!id) return;
    try {
      const booking =
        role === 'PRODUCER'
          ? await getProducerBooking(id)
          : await getMyBooking(id);
      setLoad({ status: 'ready', booking });
      if (booking.status === 'COMPLETED') void refreshRatings(id);
      if (role === 'PRODUCER') {
        // No role preview (no project to read): the server decides.
        if (!booking.role) {
          setMayManage(true);
        } else {
          getProject(booking.role.projectId)
            .then((project) => {
              setMayManage(projectAllows(project, 'BOOKING_MANAGE'));
              setMayMessage(projectAllows(project, 'MESSAGE'));
            })
            .catch(() => setMayManage(false));
        }
        // Message talent: the booking names its thread; an older server
        // (or none yet) leaves it to the application. Best-effort.
        if (booking.threadId) {
          setProducerThreadId(booking.threadId);
        } else {
          getApplication(booking.applicationId)
            .then((app) => setProducerThreadId(app.threadId ?? null))
            .catch(() => undefined);
        }
      }
    } catch (err) {
      const message =
        apiErrorCopy(err, t, { fallbackKey: 'bookings.errors.load', audience: errorAudience });
      setLoad({ status: 'error', message });
    }
  }, [id, role, t, refreshRatings, errorAudience]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  // Only while the chat button can show: an open offer or a booking, not
  // a declined, cancelled or closed one. A cached application without a
  // thread yet (read before the shortlist) is read again.
  const chatShown =
    load.status === 'ready' &&
    !isBookingClosed(load.booking) &&
    CHAT_STATUSES.has(load.booking.status);
  // The booking names its thread (bookings and messages phase); without it
  // (an older server, or none yet) the application's is looked up.
  const bookingThreadId = load.status === 'ready' ? (load.booking.threadId ?? null) : null;
  const applicationId =
    role !== 'PRODUCER' && chatShown && load.status === 'ready' && !bookingThreadId
      ? load.booking.applicationId
      : null;
  const cachedThreadId = applicationId ? (recallApplication(applicationId)?.threadId ?? null) : null;
  const threadId = bookingThreadId ?? cachedThreadId ?? fetchedThreadId;
  const needsLookup = applicationId !== null && cachedThreadId === null;
  useEffect(() => {
    if (!needsLookup || !applicationId) return;
    let live = true;
    findOwnApplication(applicationId)
      .then((app) => {
        if (live) setFetchedThreadId(app?.threadId ?? null);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [applicationId, needsLookup]);

  // A block closed the booking while it was open here (or the caller's role
  // on the project changed, B6): drop any sheet and re-read, so the actions
  // go. The toast comes from apiErrorCopy.
  const refreshIfClosed = (err: unknown) => {
    if (!isBookingClosedError(err) && !isProjectTeamRefusal(err)) return;
    setReasonMode(null);
    setAcceptOpen(false);
    setPlanOpen(false);
    void refresh();
  };

  // Talent: accept
  const onAccept = async () => {
    if (busy || !id) return;
    setBusy(true);
    try {
      const updated = await acceptBooking(id);
      // The booked screen; coming back re-reads the booking on focus.
      const openBooked = () => router.push({ pathname: '/bookings/[id]/accepted', params: { id } } as never);
      if (Platform.OS === 'ios') {
        afterAcceptRef.current = openBooked;
        setAcceptClosing(true);
      }
      setLoad({ status: 'ready', booking: updated });
      setAcceptOpen(false);
      if (Platform.OS !== 'ios') openBooked();
    } catch (err) {
      refreshIfClosed(err);
      toast.showServerError(
        apiErrorCopy(err, t, { fallbackKey: 'bookings.errors.acceptFailed', audience: errorAudience }),
      );
    } finally {
      setBusy(false);
    }
  };

  // Talent: decline (with reason)
  const onDeclineConfirm = async (reason: string) => {
    if (busy || !id) return;
    setBusy(true);
    try {
      const updated = await declineBooking(id, {
        reason: reason.trim() || undefined,
      });
      setLoad({ status: 'ready', booking: updated });
      setReasonMode(null);
      toast.showInfo(t('bookings.declineSuccess'));
    } catch (err) {
      refreshIfClosed(err);
      toast.showServerError(
        apiErrorCopy(err, t, { fallbackKey: 'bookings.errors.declineFailed', audience: errorAudience }),
      );
    } finally {
      setBusy(false);
    }
  };

  // Talent: confirm attendance, or mark the shoot done (B8).
  const runShootStep = async (step: TalentShootStep) => {
    if (busy || !id) return;
    setBusy(true);
    setPendingStep(step);
    try {
      const updated =
        step === 'attendance' ? await confirmMyBookingAttendance(id) : await completeMyBooking(id);
      // The write's answer may leave out the producer's phone: keep the one
      // already on screen.
      setLoad((prev) => ({
        status: 'ready',
        booking: prev.status === 'ready' ? withKeptProducerPhone(prev.booking, updated) : updated,
      }));
      toast.showSuccess(t(SHOOT_STEP_DONE_COPY[step]));
    } catch (err) {
      const refusal = talentShootStepRefusal(err);
      if (refusal?.kind === 'tooEarly') {
        toast.showWarning(t('bookings.talentSteps.errors.tooEarly', { date: formatDayYear(refusal.shootEnd, lang) }));
      } else if (refusal) {
        toast.showWarning(t(SHOOT_STEP_REFUSAL_COPY[refusal.kind]));
        // The booking moved on, closed or went: read where it stands now.
        // A failed read leaves the page as it is, never the error view.
        try {
          setLoad({ status: 'ready', booking: await getMyBooking(id) });
        } catch {
          // Keep the booking already on screen.
        }
      } else {
        toast.showServerError(
          apiErrorCopy(err, t, { fallbackKey: 'bookings.talentSteps.errors.failed', audience: errorAudience }),
        );
      }
    } finally {
      // Only now, with the update on screen, can the buttons be tapped again.
      setBusy(false);
      setPendingStep(null);
    }
  };

  const onMarkDone = () => {
    if (busy || !id) return;
    confirmSheet.show({
      anchor: 'mark-done',
      title: t('bookings.talentSteps.markDoneConfirm.title'),
      message: t('bookings.talentSteps.markDoneConfirm.message'),
      actions: [
        {
          label: t('bookings.talentSteps.markDoneConfirm.cta'),
          variant: 'primary',
          onPress: () => void runShootStep('done'),
        },
      ],
      cancelLabel: t('common.cancel'),
    });
  };

  // Producer: cancel (with reason)
  const onCancelConfirm = async (reason: string) => {
    if (busy || !id) return;
    setBusy(true);
    try {
      const updated = await cancelBooking(id, {
        reason: reason.trim() || undefined,
      });
      setLoad({ status: 'ready', booking: updated });
      setReasonMode(null);
      toast.showSuccess(t('bookings.cancelSuccess'));
    } catch (err) {
      refreshIfClosed(err);
      toast.showServerError(
        apiErrorCopy(err, t, { fallbackKey: 'bookings.errors.cancelFailed', audience: errorAudience }),
      );
    } finally {
      setBusy(false);
    }
  };

  // Producer: share or change the call time and preparation. A booking that
  // moved on or closed shuts the sheet and is read again; anything else
  // stays in the sheet as its message, the typed values kept for a retry.
  const onSaveShootPlan = async (body: UpdateShootPlanInput) => {
    if (busy || !id) return;
    setBusy(true);
    setPlanMessage(null);
    try {
      const updated = await updateShootPlan(id, body);
      setLoad({ status: 'ready', booking: updated });
      setPlanOpen(false);
      toast.showSuccess(t('bookings.shootPlan.saved'));
    } catch (err) {
      const message = apiErrorCopy(err, t, {
        fallbackKey: 'bookings.shootPlan.errors.saveFailed',
        audience: errorAudience,
      });
      if (isBookingClosedError(err) || isProjectTeamRefusal(err) || isBookingInvalidTransition(err)) {
        refreshIfClosed(err);
        setPlanOpen(false);
        if (isBookingInvalidTransition(err)) void refresh();
        toast.showWarning(message);
      } else {
        setPlanMessage(message);
      }
    } finally {
      setBusy(false);
    }
  };

  // Either side: submit rating (COMPLETED bookings only)
  const onSubmitRating = async (score: number, comment: string) => {
    if (busy || !id) return;
    setBusy(true);
    try {
      await submitRating(id, {
        score,
        comment: comment.trim() || undefined,
      });
      toast.showSuccess(t('rating.submitted'));
      await refreshRatings(id);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : undefined;
      if (code === RATING_ERROR_CODES.ALREADY_EXISTS) {
        // Not a server fault — a transient warning reads better than a
        // persistent error toast for "you already rated this booking".
        toast.showWarning(t('rating.alreadyRated'));
        await refreshRatings(id);
      } else if (code === RATING_ERROR_CODES.NOT_ELIGIBLE) {
        toast.showWarning(t('rating.notEligible'));
      } else {
        refreshIfClosed(err);
        toast.showServerError(
          apiErrorCopy(err, t, { fallbackKey: 'rating.errors.submitFailed', audience: errorAudience }),
        );
      }
    } finally {
      setBusy(false);
    }
  };

  // Producer: complete.
  //
  // Q1 (P-34): completing used to fire on the first tap. It unlocks ratings
  // and feeds paid-on-time, so a mis-tap corrupts trust stats for both
  // sides and there is no undo — hence the confirm sheet. The server's own
  // guard (no completing before the shoot ends) comes back as a bare
  // BOOKING_INVALID_TRANSITION; the date rides in `params.shootEnd`, so the
  // producer is told when they CAN do it rather than that they can't.
  const runComplete = async () => {
    if (!id) return;
    setBusy(true);
    try {
      const updated = await completeBooking(id);
      setLoad({ status: 'ready', booking: updated });
      toast.showSuccess(t('bookings.completeSuccess'));
      if (updated.status === 'COMPLETED') void refreshRatings(id);
    } catch (err) {
      const tooEarly = parseCompleteTooEarly(err);
      if (tooEarly) {
        toast.showError(
          t('bookings.errors.completeTooEarly', { date: formatDayYear(tooEarly, lang) }),
        );
      } else {
        refreshIfClosed(err);
        toast.showServerError(
          apiErrorCopy(err, t, { fallbackKey: 'bookings.errors.completeFailed', audience: errorAudience }),
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const onComplete = () => {
    if (busy || !id) return;
    confirmSheet.show({
      anchor: 'booking-primary',
      title: t('bookings.completeConfirm.title'),
      message: t('bookings.completeConfirm.message'),
      actions: [
        {
          label: t('bookings.completeConfirm.cta'),
          variant: 'primary',
          onPress: () => void runComplete(),
        },
      ],
      cancelLabel: t('common.cancel'),
    });
  };

  const viewer: 'TALENT' | 'PRODUCER' = role === 'PRODUCER' ? 'PRODUCER' : 'TALENT';
  const goBack = () => safeBack(router, backFallback);

  const pageTitle = t('bookings.detailTitle');

  const underNavBar = useScrollUnderNavBar();
  if (load.status !== 'ready') {
    return (
      <ProjectPage title={pageTitle} backFallback={backFallback}>
        <ProjectPageState
          error={load.status === 'error' ? load.message : null}
          errorTitle={t('bookings.errors.load')}
          backLabel={t('common.back')}
          onBack={goBack}
        />
      </ProjectPage>
    );
  }

  const { booking } = load;
  const counterpartyName =
    viewer === 'PRODUCER'
      ? booking.talent?.displayName ?? ''
      : booking.producer?.companyName ?? '';
  const hasCounterparty = viewer === 'PRODUCER' ? booking.talent != null : booking.producer != null;

  // Withdrawing or cancelling is destructive, so it lives behind the round
  // "…" and is confirmed twice (the menu, then the reason sheet), never as a
  // button beside the primary action.
  const closed = isBookingClosed(booking);
  const closedNoteKey = bookingClosedNoteKey(booking, viewer);
  const actions = bookingDetailActions({
    status: booking.status,
    viewer: role,
    // A producer who may not manage it sees the booking with no actions.
    closed: closed || (viewer === 'PRODUCER' && !mayManage),
    shootStart: booking.role?.shootStart ?? null,
    shootEnd: booking.role?.shootEnd ?? null,
  });
  const moreActions = [
    {
      label: t('bookings.cancelCta'),
      variant: 'destructive' as const,
      onPress: () => setReasonMode('cancel'),
    },
  ];

  // The one committing action, in the floating bar. QA 2026-11-02: Mark
  // complete waits for the shoot to end (the server refuses it before then);
  // the date it waits for reads in the page.
  // The committing action, a button in the page (the dock is only on the
  // talent profile and the applicant screen).
  const primary: { label: string; loading: boolean; disabled?: boolean; onPress: () => void } | null =
    actions.primary?.action === 'accept'
      ? {
          label: t('offerCard.accept'),
          loading: busy,
          onPress: () => setAcceptOpen(true),
        }
      : actions.primary?.action === 'complete'
        ? {
            label: t('bookings.completeCta', { defaultValue: 'Mark complete' }),
            loading: busy,
            disabled: actions.primary.tooEarly,
            onPress: onComplete,
          }
        : null;
  const completeAfter =
    actions.primary?.action === 'complete' && actions.primary.tooEarly && actions.primary.shootEnd
      ? actions.primary.shootEnd
      : null;

  // The timeline is facts: label leading, date trailing, in the order they
  // happened.
  const timeline = [
    { key: 'issued', label: t('bookings.issuedAtLabel'), at: booking.issuedAt },
    { key: 'accepted', label: t('bookings.acceptedAtLabel'), at: booking.acceptedAt },
    ...(viewer === 'PRODUCER'
      ? [
          {
            key: 'attending',
            label: t('bookings.talentAttendanceConfirmedAtLabel'),
            at: booking.talentAttendanceConfirmedAt,
          },
          { key: 'talentDone', label: t('bookings.talentCompletedAtLabel'), at: booking.talentCompletedAt },
        ]
      : []),
    { key: 'declined', label: t('bookings.declinedAtLabel'), at: booking.declinedAt },
    { key: 'cancelled', label: t('bookings.cancelledAtLabel'), at: booking.cancelledAt },
    { key: 'completed', label: t('bookings.completedAtLabel'), at: booking.completedAt },
  ].filter((row): row is { key: string; label: string; at: string } => row.at != null);

  if (viewer === 'TALENT') {
    return (
      <DetailShell underNavBar>
        <NativeHeader title={t(talentBookingTitleKey(booking.status))} backFallback={backFallback} />
        <ScrollView
          {...underNavBar}
          contentContainerStyle={{
            paddingHorizontal: space[4],
            paddingTop: space[2],
            paddingBottom: space[16],
            gap: space[6],
          }}
        >
          <TalentBookingBody
            booking={booking}
            ratings={ratings}
            closed={closed}
            busy={busy}
            threadId={threadId}
            canAccept={actions.primary?.action === 'accept'}
            onAccept={() => setAcceptOpen(true)}
            canDecline={actions.decline}
            onDecline={() => setReasonMode('decline')}
            steps={talentShootSteps({ booking, closed })}
            pendingStep={pendingStep}
            onConfirmAttendance={() => void runShootStep('attendance')}
            onMarkDone={onMarkDone}
            onBookingChanged={(updated) => setLoad({ status: 'ready', booking: updated })}
            onClosed={() => void refresh()}
            onReview={() => router.push({ pathname: '/bookings/[id]/review', params: { id: booking.id } } as never)}
            onMessage={(thread) => router.push({ pathname: '/threads/[id]', params: { id: thread } } as never)}
          />
        </ScrollView>
        {!closed && (booking.status === 'ISSUED' || acceptClosing) ? (
          <AcceptOfferSheet
            visible={acceptOpen}
            booking={booking}
            busy={busy}
            onCancel={() => setAcceptOpen(false)}
            onAccept={() => void onAccept()}
            onDismissed={() => {
              const next = afterAcceptRef.current;
              afterAcceptRef.current = null;
              setAcceptClosing(false);
              next?.();
            }}
          />
        ) : null}
        <BookingReasonSheet
          mode={closed ? null : reasonMode}
          busy={busy}
          onClose={() => setReasonMode(null)}
          onConfirm={(reason) => {
            if (reasonMode === 'decline') void onDeclineConfirm(reason);
          }}
        />
      </DetailShell>
    );
  }

  // From here on the producer's page. B8: the reply-by day belongs to the
  // open offer. The usage rights are in the ticket.
  const replyBy =
    booking.status === 'ISSUED' && booking.replyBy
      ? {
          label: t('bookings.replyByLabel'),
          day: formatDayYear(calendarDayToLocalDate(booking.replyBy), lang),
          note: booking.replyByPassed ? t('bookings.replyByPassedProducer') : null,
        }
      : null;

  // The shoot plan: editable on a booked (ACCEPTED) booking by who may
  // manage it; read-only otherwise once there is something to read.
  const canEditPlan = booking.status === 'ACCEPTED' && !closed && mayManage;
  const plan = shootPlanOf(booking);
  const showPlan =
    canEditPlan ||
    ((booking.status === 'ACCEPTED' || booking.status === 'COMPLETED') &&
      (plan.callTime !== null || plan.prepNotes !== null));
  const openPlan = () => {
    setPlanMessage(null);
    setPlanOpen(true);
  };

  return (
    <ProjectPage
      title={pageTitle}
      backFallback={backFallback}
      underNavBar
      items={[
        actions.more && {
          type: 'menu',
          label: t('block.moreA11y'),
          sf: 'ellipsis',
          glyph: (color) => <MoreIcon size={size.iconLg} color={color} />,
          title: t('bookings.moreTitle'),
          actions: moreActions,
          disabled: busy,
        },
      ]}
      overlays={
        <>
          <BookingReasonSheet
            mode={closed ? null : reasonMode}
            busy={busy}
            onClose={() => setReasonMode(null)}
            onConfirm={(reason) => {
              if (reasonMode === 'cancel') void onCancelConfirm(reason);
            }}
          />
          {canEditPlan ? (
            <ShootPlanSheet
              visible={planOpen}
              plan={shootPlanOf(booking)}
              busy={busy}
              message={planMessage}
              onCancel={() => setPlanOpen(false)}
              onSave={(body) => void onSaveShootPlan(body)}
            />
          ) : null}
        </>
      }
    >
      <KeyboardScrollView
        {...underNavBar}
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: space[16],
          gap: space[6],
        }}
      >
        {/* The design's booking: one facts card under the status chip, the
            talent first; the timeline's dates in the same card. */}
        <Stack gap={2}>
          <FactsCard
            head={
              <Tag
                label={t(`bookings.status.${booking.status.toLowerCase()}`, { defaultValue: booking.status })}
                tone={bookingStatusTone(booking.status)}
                alignSelf="flex-start"
                testID="booking-status"
              />
            }
          >
            <Fact label={t('bookings.talentLabel')} value={hasCounterparty ? counterpartyName : null} />
            <Fact label={t('bookings.projectLabel')} value={booking.role?.projectTitle} />
            <Fact label={t('bookings.roleLabel')} value={booking.role?.title} />
            <Fact label={t('bookings.shootDatesLabel')} value={bookingDates(booking, lang, t)} />
            <Fact label={t('bookings.locationLabel')} value={bookingPlace(booking, lang)} />
            <Fact label={t('bookings.payLabel')} value={bookingFee(booking, lang, t)} />
            {replyBy ? (
              <Fact
                label={replyBy.label}
                value={replyBy.note ? `${replyBy.day} · ${replyBy.note}` : replyBy.day}
              />
            ) : null}
            {timeline.map((row) => (
              <Fact key={row.key} label={row.label} value={formatDayYear(row.at, lang)} />
            ))}
          </FactsCard>
          {primary ? (
            <ConfirmAnchor id="booking-primary">
              <Button
                label={primary.label}
                variant="primary"
                size="lg"
                fullWidth
                loading={primary.loading}
                disabled={primary.disabled}
                onPress={primary.onPress}
              />
            </ConfirmAnchor>
          ) : null}
          {completeAfter ? (
            <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[4] }}>
              {t('bookings.completeAfterShoot', { date: formatDayYear(completeAfter, lang) })}
            </Text>
          ) : null}
        </Stack>

        {/* Call time & preparation (bookings and messages phase): what the
            booked talent reads on their booking. The address is not here:
            the booked talent already sees the project's. */}
        {showPlan ? (
          <Section title={t('bookings.shootPlan.title')}>
            <ListGroup>
              <ListRow
                kind="fact"
                title={t('bookings.callTimeLabel')}
                value={plan.callTime ? formatCallTime(plan.callTime, lang) : t('bookings.shootPlan.notSet')}
              />
              {plan.prepNotes ? (
                <ListRow kind="fact" title={t('bookings.preparation')} subtitle={isolate(plan.prepNotes)} />
              ) : (
                <ListRow kind="fact" title={t('bookings.preparation')} value={t('bookings.shootPlan.notSet')} />
              )}
              {canEditPlan ? (
                <ListRow
                  icon={plan.callTime || plan.prepNotes ? 'pencil' : 'clock'}
                  title={t(plan.callTime || plan.prepNotes ? 'bookings.shootPlan.edit' : 'bookings.shootPlan.share')}
                  onPress={openPlan}
                />
              ) : null}
            </ListGroup>
          </Section>
        ) : null}

        {/* Manage booking: the talent's chat and the application behind it. */}
        <Section title={t('bookings.manageSection')}>
          <ListGroup>
            {producerThreadId && mayMessage && !closed ? (
              <ListRow
                icon="bubble.left"
                title={t('bookings.messageTalent')}
                onPress={() =>
                  router.push({ pathname: '/threads/[id]', params: { id: producerThreadId } } as never)
                }
              />
            ) : null}
            <ListRow
              icon="person.crop.circle"
              title={t('bookings.viewApplication')}
              onPress={() =>
                router.push({
                  pathname: '/applications/[id]',
                  params: { id: booking.applicationId },
                } as never)
              }
            />
          </ListGroup>
        </Section>

        {/* Ratings — Sprint 10 marketplace trust. Double-blind per-booking
            ratings on COMPLETED bookings only; see rating-client.ts. */}
        {booking.status === 'COMPLETED' && ratings && (!closed || ratings.mine || ratings.counterparty) ? (
          <RatingSection
            ratings={ratings}
            busy={busy}
            closed={closed}
            onSubmit={onSubmitRating}
          />
        ) : null}

        {/* What happens next, once, as the closing note. */}
        {closedNoteKey ? <Notice message={t(closedNoteKey)} /> : null}
        {!closed && (booking.status === 'ISSUED' || booking.status === 'ACCEPTED') ? (
          <Notice message={t('bookings.producerPaysDirectly')} />
        ) : null}

        {/* Phase 3 of Credits/Productions refactor: the review CTA +
            "2 most-recent reviews" highlight card lived here. Both are
            gone — reviews on this no-payment platform aren't a meaningful
            trust signal, and the comp class (Backstage / Casting Networks
            / Mandy / StarNow) all ship verified work history on the
            profile instead. The new entry points are the View Profile
            chips on the role / application detail. */}
      </KeyboardScrollView>
    </ProjectPage>
  );
}


// =============================================================================
// RatingSection — double-blind per-booking ratings (COMPLETED only).
// -----------------------------------------------------------------------------
// mine === null       → "Rate your experience" form (stars + optional comment)
// mine present        → "Your rating" read-only block
// counterparty present → their stars + comment (revealed after you submit)
// counterpartySubmitted only → "they've rated — submit yours to reveal" hint
// =============================================================================
function RatingSection({
  ratings,
  busy,
  closed,
  onSubmit,
}: {
  ratings: BookingRatingsView;
  busy: boolean;
  /** A closed booking shows what was rated, and takes no new rating. */
  closed: boolean;
  onSubmit: (score: number, comment: string) => void;
}) {
  const { t } = useTranslation();

  return (
    <Section title={t(ratings.mine || closed ? 'rating.sectionLabel' : 'review.title')}>
      <Surface padding={4}>
        <Stack gap={5}>
          {ratings.mine ? (
            <RatingReadBlock
              label={t('rating.yourRating')}
              rating={ratings.mine}
            />
          ) : closed ? null : (
            <RatingForm busy={busy} onSubmit={onSubmit} />
          )}
          {ratings.counterparty ? (
            <RatingReadBlock
              label={t('rating.theirRating')}
              rating={ratings.counterparty}
            />
          ) : ratings.counterpartySubmitted ? (
            <Text variant="footnote" tone="secondary">
              {t('rating.pendingReveal')}
            </Text>
          ) : null}
        </Stack>
      </Surface>
      {/* The design's closing note under the review form. */}
      {!ratings.mine && !closed ? <Notice message={t('review.note')} /> : null}
    </Section>
  );
}

function RatingReadBlock({
  label,
  rating,
}: {
  label: string;
  rating: RatingView;
}) {
  return (
    <Stack gap={2}>
      <Text variant="subhead" tone="secondary">
        {label}
      </Text>
      <RatingStars value={rating.score} />
      {rating.comment ? (
        <Text variant="body" tone="primary">
          {rating.comment}
        </Text>
      ) : null}
    </Stack>
  );
}

function RatingForm({
  busy,
  onSubmit,
}: {
  busy: boolean;
  onSubmit: (score: number, comment: string) => void;
}) {
  const { t } = useTranslation();
  const [score, setScore] = useState(0);
  const [comment, setComment] = useState('');

  return (
    <Stack gap={3}>
      <Text variant="subhead" weight="600">
        {t('review.rating')}
      </Text>
      <RatingInput value={score} onChange={setScore} disabled={busy} />
      <Input
        label={t('review.yourReview')}
        value={comment}
        onChangeText={setComment}
        placeholder={t('rating.commentPlaceholder')}
        multiline
        numberOfLines={3}
        maxLength={RATING_COMMENT_MAX_LENGTH}
      />
      <Button
        label={t('review.submit')}
        variant="primary"
        size="lg"
        fullWidth
        loading={busy}
        disabled={busy || score < RATING_MIN_SCORE}
        onPress={() => onSubmit(score, comment)}
      />
    </Stack>
  );
}

export default withAuthRoute(BookingDetailScreen);
