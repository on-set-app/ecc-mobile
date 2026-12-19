import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import {
  Avatar,
  BookingOfferCard,
  BottomBar,
  Button,
  Input,
  ListGroup,
  ListRow,
  NativeHeader,
  RatingInput,
  RatingStars,
  Stack,
  Surface,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { bookingAcceptedWhileOpen } from '@/src/design/booking-status';
import { MoreIcon } from '@/src/design/icons/MoreIcon';
import { StateIllustration } from '@/src/design/illustrations/StateIllustration';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { apiErrorAudienceFor, apiErrorCopy } from '@/src/lib/api-error-copy';
import { bookingClosedNoteKey, bookingHeadlineKey, isBookingClosed } from '@/src/lib/booking-closed';
import { isBookingClosedError, parseCompleteTooEarly } from '@/src/lib/booking-error-codes';
import { shouldShowScheduleCheck } from '@/src/lib/conflict';
import { hasShootEnded } from '@/src/lib/discover-chips';
import { isolate } from '@/src/lib/bidi';
import { formatDayYear } from '@/src/lib/date-format';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import {
  acceptBooking,
  cancelBooking,
  completeBooking,
  declineBooking,
  getMyBooking,
  getProducerBooking,
} from '@/src/lib/booking-client';
import {
  getBookingRatings,
  RATING_ERROR_CODES,
  submitRating,
} from '@/src/lib/rating-client';
import { AcceptOfferSheet } from '@/src/screens/booking/AcceptOfferSheet';
import { BookingReasonSheet, type BookingReasonMode } from '@/src/screens/booking/BookingReasonSheet';
import { PaidAttestationCard } from '@/src/screens/booking/PaidAttestationCard';
import { ConflictNotice } from '@/src/screens/schedule/ConflictNotice';
import type { BookingView } from '@/src/shared/dto/booking';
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
// Simplification step 2: a booking with `closed: true` (a block stands
// between the two sides) has no actions at all: no bar, no "…", no
// paid-on-time question, no rating form. Any action refused with 403
// BOOKING_CLOSED says "This booking is closed." and re-reads the booking.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; booking: BookingView };


function BookingDetailScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const { id } = useLocalSearchParams<{ id: string }>();
  const session = useSession();

  // Resolve role — used to pick the correct fetch endpoint + action bar.
  // Defaults to TALENT for unauthenticated edges (shouldn't reach here).
  const role =
    session.status === 'signed-in' ? session.pair.user.role : 'TALENT';
  // Cold-start fallback for Back. The producer Bookings tab is retired
  // (production round 1), so a producer lands on Projects — where the
  // booking's role and applicants live — and a talent on Applications,
  // which lists their BOOKED applications.
  // Producers read the 409 codes in their own words (send, cancel, rate).
  const errorAudience = apiErrorAudienceFor(role);
  const backFallback =
    role === 'PRODUCER' ? '/(tabs)/projects' : '/(tabs)/applications';

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [busy, setBusy] = useState(false);
  const [reasonMode, setReasonMode] = useState<BookingReasonMode>(null);
  // T-21: Accept opens the confirmation sheet; the sheet's button accepts.
  const [acceptOpen, setAcceptOpen] = useState(false);
  const [ratings, setRatings] = useState<BookingRatingsView | null>(null);
  // The status the page first loaded with: the "booked" art plays its
  // entrance only when the booking is accepted while the page is open. Once
  // the art has been shown the page has seen the acceptance, so the art
  // stays still if it remounts (an error view, then a reload).
  const [firstSeenStatus, setFirstSeenStatus] = useState<BookingView['status'] | null>(null);
  if (load.status === 'ready' && firstSeenStatus === null) setFirstSeenStatus(load.booking.status);
  const onBookedArtShown = useCallback(() => setFirstSeenStatus(BookingStatuses.ACCEPTED), []);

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

  // A block closed the booking while it was open here: drop any sheet and
  // re-read, so the actions go. The toast comes from apiErrorCopy.
  const refreshIfClosed = (err: unknown) => {
    if (!isBookingClosedError(err)) return;
    setReasonMode(null);
    setAcceptOpen(false);
    void refresh();
  };

  // Talent: accept
  const onAccept = async () => {
    if (busy || !id) return;
    setBusy(true);
    try {
      const updated = await acceptBooking(id);
      setLoad({ status: 'ready', booking: updated });
      setAcceptOpen(false);
      toast.showSuccess(t('bookings.acceptSuccess'));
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
  const screenTitle =
    load.status === 'ready' && viewer === 'TALENT' && load.booking.status === 'ISSUED'
      ? t('bookings.offerTitle')
      : t('bookings.bookingTitle');

  if (load.status === 'loading') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <NativeHeader title={screenTitle} />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      </View>
    );
  }

  if (load.status === 'error') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <NativeHeader title={screenTitle} />
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: space[6],
          }}
        >
          <Stack gap={3} style={{ alignItems: 'center' }}>
            <Text variant="headline" align="center">
              {t('bookings.errors.load')}
            </Text>
            <Text variant="callout" tone="secondary" align="center">
              {load.message}
            </Text>
            <Button
              label={t('common.back')}
              variant="secondary"
              onPress={() => safeBack(router, backFallback)}
            />
          </Stack>
        </View>
      </View>
    );
  }

  const { booking } = load;
  const counterpartyName =
    viewer === 'PRODUCER'
      ? booking.talent?.displayName ?? ''
      : booking.producer?.companyName ?? '';
  const counterpartyPhoto =
    viewer === 'PRODUCER' ? booking.talent?.primaryPhotoUrl ?? null : null;
  const hasCounterparty = viewer === 'PRODUCER' ? booking.talent != null : booking.producer != null;

  // Withdrawing or cancelling is destructive, so it lives behind "…" in the
  // bar and is confirmed twice (the menu, then the reason sheet), never as a
  // button beside the primary action.
  const closed = isBookingClosed(booking);
  const closedNoteKey = bookingClosedNoteKey(booking, viewer);
  const canEnd =
    !closed && viewer === 'PRODUCER' && (booking.status === 'ISSUED' || booking.status === 'ACCEPTED');
  const openMore = () =>
    confirmSheet.show({
      presentation: 'menu',
      title: t('bookings.moreTitle'),
      cancelLabel: t('common.cancel'),
      actions: [
        {
          label: t('bookings.cancelCta'),
          variant: 'destructive',
          onPress: () => setReasonMode('cancel'),
        },
      ],
    });
  const moreButton = () => (
    <Pressable
      onPress={openMore}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={t('block.moreA11y')}
      style={{
        minWidth: MIN_TOUCH_TARGET,
        minHeight: MIN_TOUCH_TARGET,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <MoreIcon color={theme.text.primary} />
    </Pressable>
  );

  // The timeline is facts: label leading, date trailing, in the order they
  // happened.
  const timeline = [
    { key: 'issued', label: t('bookings.issuedAtLabel'), at: booking.issuedAt },
    { key: 'accepted', label: t('bookings.acceptedAtLabel'), at: booking.acceptedAt },
    { key: 'declined', label: t('bookings.declinedAtLabel'), at: booking.declinedAt },
    { key: 'cancelled', label: t('bookings.cancelledAtLabel'), at: booking.cancelledAt },
    { key: 'completed', label: t('bookings.completedAtLabel'), at: booking.completedAt },
  ].filter((row): row is { key: string; label: string; at: string } => row.at != null);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <NativeHeader title={screenTitle} right={canEnd ? moreButton : undefined} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: space[16],
          gap: space[6],
        }}
      >
        {/* Lead with the answer: one sentence says where this booking
            stands; the ticket below carries the terms and the one status. */}
        {!closed && booking.status === 'ACCEPTED' ? (
          <StateIllustration
            kind="booked"
            size={120}
            entrance={bookingAcceptedWhileOpen({ firstSeen: firstSeenStatus, current: booking.status })}
            onShown={onBookedArtShown}
          />
        ) : null}
        <Text variant="title2" uiDirection>
          {t(bookingHeadlineKey(booking, viewer), {
            name: isolate(counterpartyName),
          })}
        </Text>

        <Stack gap={3}>
          {/* The heading above states the status, so the ticket drops its pill. */}
          <BookingOfferCard
            booking={booking}
            viewerRole={viewer}
            actionable={false}
            showStatus={false}
            showBlockNote={false}
          />

          {/* Q2.3 (P-07, P-33, T-22): the schedule check, at full size
              because this screen is where the talent commits. The server
              only computes `conflict` on the talent's read of an ISSUED
              offer — everywhere else it is null BY DESIGN, not because the
              check failed. `shouldShowScheduleCheck` gates the render so an
              ACCEPTED/COMPLETED/CANCELLED booking (or a producer's read)
              never shows the misleading "this project has not published
              its shoot dates yet" notice for a project that plainly has.
              Since the Calendar went (round 4 set 2) the field is null here
              too, and the notice draws nothing for null.
              Accept stays enabled either way — a clash is information, not
              a veto. */}
          {shouldShowScheduleCheck(booking.status, role) ? (
            <ConflictNotice conflict={booking.conflict} showClear />
          ) : null}
        </Stack>

        {/* Who and when, one inset group: the other side first, then each
            step of the booking with its date. */}
        <ListGroup>
          {hasCounterparty ? (
            <ListRow
              title={counterpartyName}
              subtitle={t(viewer === 'PRODUCER' ? 'bookings.talentLabel' : 'bookings.producerLabel')}
              leading={<Avatar photoUrl={counterpartyPhoto} name={counterpartyName} size={COUNTERPART_AVATAR} />}
            />
          ) : null}
          {timeline.map((row) => (
            <ListRow
              key={row.key}
              kind="fact"
              title={row.label}
              value={formatDayYear(row.at, lang)}
            />
          ))}
        </ListGroup>

        {/* Paid-on-time attestation — talent side, COMPLETED + PAID only.
            The card renders nothing when it doesn't apply. */}
        {viewer === 'TALENT' ? (
          <PaidAttestationCard
            booking={booking}
            onAnswered={(updated) => setLoad({ status: 'ready', booking: updated })}
            onClosed={() => void refresh()}
          />
        ) : null}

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

        {/* What happens next, once, as a footnote under everything. */}
        {closedNoteKey ? (
          <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[4] }}>
            {t(closedNoteKey)}
          </Text>
        ) : null}
        {!closed && viewer === 'TALENT' && booking.status === 'ACCEPTED' ? (
          <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[4] }}>
            {t('bookings.talentWaitingComplete')}
          </Text>
        ) : null}
        {!closed && viewer === 'TALENT' && booking.status === 'ISSUED' ? (
          <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[4] }}>
            {t('bookings.paidDirectly')}
          </Text>
        ) : null}

        {/* Phase 3 of Credits/Productions refactor: the review CTA +
            "2 most-recent reviews" highlight card lived here. Both are
            gone — reviews on this no-payment platform aren't a meaningful
            trust signal, and the comp class (Backstage / Casting Networks
            / Mandy / StarNow) all ship verified work history on the
            profile instead. The new entry points are the View Profile
            chips on the role / application detail. */}
      </ScrollView>

      <BookingActionBar
        booking={booking}
        closed={closed}
        role={role}
        busy={busy}
        onAccept={() => setAcceptOpen(true)}
        onDecline={() => setReasonMode('decline')}
        onComplete={onComplete}
        lang={lang}
      />

      {!closed && viewer === 'TALENT' && booking.status === 'ISSUED' ? (
        <AcceptOfferSheet
          visible={acceptOpen}
          booking={booking}
          busy={busy}
          onCancel={() => setAcceptOpen(false)}
          onAccept={() => void onAccept()}
        />
      ) : null}

      <BookingReasonSheet
        mode={closed ? null : reasonMode}
        busy={busy}
        onClose={() => setReasonMode(null)}
        onConfirm={(reason) => {
          if (reasonMode === 'decline') void onDeclineConfirm(reason);
          if (reasonMode === 'cancel') void onCancelConfirm(reason);
        }}
      />
    </View>
  );
}

const COUNTERPART_AVATAR = 40;

// =============================================================================
// Action bar — the one committing action, pinned above the home indicator.
// -----------------------------------------------------------------------------
//   Talent, ISSUED      Decline (secondary) · Accept offer (primary)
//   Producer, ACCEPTED  Mark complete (primary; enabled once the shoot ends)
// Every other state has nothing to commit: the ticket's status says where it
// stands (no terminal banner repeating it), and cancelling lives in "…".
// =============================================================================
function BookingActionBar({
  booking,
  closed,
  role,
  busy,
  onAccept,
  onDecline,
  onComplete,
  lang,
}: {
  booking: BookingView;
  /** A block stands between the two sides: nothing to commit. */
  closed: boolean;
  lang: 'en' | 'ar';
  role: 'TALENT' | 'PRODUCER' | 'ADMIN';
  busy: boolean;
  onAccept: () => void;
  onDecline: () => void;
  onComplete: () => void;
}) {
  const { t } = useTranslation();

  if (closed) return null;

  if (role === 'TALENT' && booking.status === 'ISSUED') {
    return (
      <BarShell>
        <Stack direction="row" gap={2}>
          <View style={{ flex: 1 }}>
            <Button
              label={t('offerCard.decline')}
              variant="secondary"
              size="lg"
              fullWidth
              disabled={busy}
              onPress={onDecline}
            />
          </View>
          <View style={{ flex: 1.6 }}>
            <Button
              label={t('offerCard.accept')}
              variant="primary"
              size="lg"
              fullWidth
              loading={busy}
              disabled={busy}
              onPress={onAccept}
            />
          </View>
        </Stack>
      </BarShell>
    );
  }

  if (role === 'PRODUCER' && booking.status === 'ACCEPTED') {
    // QA 2026-11-02: Mark complete is only offered once the shoot is over;
    // the server refuses it before then. Same "day after the last day" rule
    // the discovery feed uses. A booking with no dates stays completable.
    const shootEnd = booking.role?.shootEnd ?? booking.role?.shootStart ?? null;
    const tooEarly = shootEnd !== null && !hasShootEnded(shootEnd);
    return (
      <BarShell>
        <Stack gap={2}>
          <Button
            label={t('bookings.completeCta', { defaultValue: 'Mark complete' })}
            variant="primary"
            size="lg"
            fullWidth
            loading={busy}
            disabled={busy || tooEarly}
            onPress={onComplete}
          />
          {tooEarly && shootEnd ? (
            <Text variant="footnote" tone="secondary" align="center">
              {t('bookings.completeAfterShoot', { date: formatDayYear(shootEnd, lang) })}
            </Text>
          ) : null}
        </Stack>
      </BarShell>
    );
  }

  return null;
}

function BarShell({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <BottomBar
      style={{
        paddingHorizontal: 0,
        paddingTop: 0,
        paddingBottom: 0,
        gap: 0,
        backgroundColor: theme.bg,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: theme.border,
      }}
    >
      <View style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[2] }}>
        {children}
      </View>
    </BottomBar>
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
    <Stack gap={2}>
      <Text
        variant="footnote"
        tone="secondary"
        accessibilityRole="header"
        style={{ paddingHorizontal: space[4] }}
      >
        {t('rating.sectionLabel')}
      </Text>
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
    </Stack>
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
      <Text variant="headline" tone="primary">
        {t('rating.title')}
      </Text>
      <RatingInput value={score} onChange={setScore} disabled={busy} />
      <Input
        value={comment}
        onChangeText={setComment}
        placeholder={t('rating.commentPlaceholder')}
        multiline
        numberOfLines={3}
        maxLength={RATING_COMMENT_MAX_LENGTH}
      />
      <Button
        label={t('rating.submit')}
        variant="primary"
        fullWidth
        loading={busy}
        disabled={busy || score < RATING_MIN_SCORE}
        onPress={() => onSubmit(score, comment)}
      />
    </Stack>
  );
}

export default withAuthRoute(BookingDetailScreen);
