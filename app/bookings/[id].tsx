import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Avatar,
  BackLink,
  BookingStatusBadge,
  Button,
  Input,
  RatingInput,
  RatingStars,
  Stack,
  Surface,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { color, radius, space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { apiErrorAudienceFor, apiErrorCopy } from '@/src/lib/api-error-copy';
import { parseCompleteTooEarly } from '@/src/lib/booking-error-codes';
import { shouldShowScheduleCheck } from '@/src/lib/conflict';
import { hasShootEnded } from '@/src/lib/discover-chips';
import { formatEgp } from '@/src/lib/pay-display';
import { addShootsToDeviceCalendar } from '@/src/lib/device-calendar';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { groupConsecutiveDays } from '@/src/lib/shoot-days';
import { formatShootWindow, shootWindowDays } from '@/src/lib/shoot-window';
import { rangeSeparator } from '@/src/i18n/glyphs';
import { shootDayToIso } from '@/src/shared/dto/project';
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
import { PaidAttestationCard } from '@/src/screens/booking/PaidAttestationCard';
import { ConflictNotice } from '@/src/screens/schedule/ConflictNotice';
import type { BookingView } from '@/src/shared/dto/booking';
import {
  RATING_COMMENT_MAX_LENGTH,
  RATING_MIN_SCORE,
  type BookingRatingsView,
  type RatingView,
} from '@/src/shared/dto/rating';
import { useSession } from '@/src/store/session';
import { AR_INTL_LOCALE } from '@/src/lib/intl-locale';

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
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; booking: BookingView };

type ReasonSheetMode = 'decline' | 'cancel' | null;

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
  const [reasonMode, setReasonMode] = useState<ReasonSheetMode>(null);
  const [ratings, setRatings] = useState<BookingRatingsView | null>(null);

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

  /**
   * Offer to put the accepted shoot in the talent's own calendar.
   *
   * Asked, not assumed: this writes to a real calendar the person shares with
   * the rest of their life, so it happens behind an explicit yes and never as
   * a side effect of accepting. A refusal at either step — the prompt or the
   * OS permission — is a no-op with a quiet toast. The booking is already
   * accepted and nothing about it depends on this.
   */
  const offerCalendarWrite = (booking: BookingView) => {
    // Named for the embed, not shadowing the actor `role` above it.
    const shootRole = booking.role;
    // Captured before the callbacks: narrowing on a property does not
    // survive into a nested closure, and the closure is where it is read.
    const startIso = shootRole?.shootStart;
    if (!shootRole || !startIso) return;
    confirmSheet.show({
      title: t('bookings.calendar.title'),
      message: t('bookings.calendar.body'),
      cancelLabel: t('bookings.calendar.no'),
      actions: [
        {
          label: t('bookings.calendar.yes'),
          variant: 'primary',
          onPress: () => {
            void (async () => {
              const base = {
                title: t('bookings.calendar.eventTitle', {
                  role: shootRole.title,
                  project: shootRole.projectTitle,
                }),
                notes: booking.producer?.companyName ?? null,
                // addressLine is present only once this talent holds the
                // accepted booking — which, here, they just did.
                location: shootRole.addressLine ?? shootRole.city,
              };
              // A DAYS shoot gets one event per run of consecutive days, so
              // the free days between them stay free in the talent's calendar.
              const listedDays = shootWindowDays(shootRole);
              const events =
                listedDays.length > 0
                  ? groupConsecutiveDays(listedDays).map((run) => ({
                      ...base,
                      startIso: shootDayToIso(run.start),
                      endIso: run.end === run.start ? null : shootDayToIso(run.end),
                    }))
                  : [{ ...base, startIso, endIso: shootRole.shootEnd }];
              const result = await addShootsToDeviceCalendar(events);
              if (result.status === 'written') {
                toast.showSuccess(t('bookings.calendar.added'));
              } else if (result.status === 'denied') {
                toast.showInfo(t('bookings.calendar.denied'));
              } else {
                toast.showInfo(t('bookings.calendar.failed'));
              }
            })();
          },
        },
      ],
    });
  };

  // Talent: accept
  const onAccept = async () => {
    if (busy || !id) return;
    setBusy(true);
    try {
      const updated = await acceptBooking(id);
      setLoad({ status: 'ready', booking: updated });
      toast.showSuccess(t('bookings.acceptSuccess'));
      offerCalendarWrite(updated);
    } catch (err) {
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
          t('bookings.errors.completeTooEarly', { date: formatDate(tooEarly, lang) }),
        );
      } else {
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

  if (load.status === 'loading') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      </View>
    );
  }

  if (load.status === 'error') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: space[5],
          }}
        >
          <Stack gap={4} style={{ alignItems: 'center' }}>
            <Text variant="h3" tone="primary" align="center">
              {t('bookings.errors.load')}
            </Text>
            <Text variant="body" tone="secondary" align="center">
              {load.message}
            </Text>
            <Button
              label={t('common.back')}
              variant="secondary"
              size="md"
              onPress={() => safeBack(router, backFallback)}
            />
          </Stack>
        </View>
      </View>
    );
  }

  const { booking } = load;
  const counterparty =
    role === 'PRODUCER' ? booking.talent : booking.producer;
  const counterpartyName =
    role === 'PRODUCER'
      ? booking.talent?.displayName ?? ''
      : booking.producer?.companyName ?? '';
  const counterpartyPhoto =
    role === 'PRODUCER' ? booking.talent?.primaryPhotoUrl ?? null : null;

  const payLabel =
    booking.agreedPayStatus === 'PAID' && booking.agreedPayAmountEgp !== null
      ? formatEgp(booking.agreedPayAmountEgp, lang)
      : t(`projects.role.payStatus.${booking.agreedPayStatus}`, {
          defaultValue: booking.agreedPayStatus,
        });

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
      {/* Header */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: space[5],
          paddingTop: space[2],
          paddingBottom: space[3],
        }}
      >
        <BackLink onPress={() => safeBack(router, backFallback)} />
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: space[5],
          paddingBottom: space[16] + 80,
        }}
      >
        <Stack gap={5}>
          {/* Status hero */}
          <Stack gap={3} style={{ alignItems: 'center' }}>
            <Text variant="display" tone="primary" align="center">
              {booking.role?.title ?? ''}
            </Text>
            <Text
              variant="caption"
              tone="tertiary"
              weight="600"
              style={{ letterSpacing: 0.6 }}
              align="center"
            >
              {(booking.role?.projectTitle ?? '').toUpperCase()}
            </Text>
            <BookingStatusBadge status={booking.status} />
          </Stack>

          {/* Q2.3 (P-07, P-33, T-22): the schedule check, at full size
              because this screen is where the talent commits. The server
              only computes `conflict` on the talent's read of an ISSUED
              offer — everywhere else it is null BY DESIGN, not because the
              check failed. `shouldShowScheduleCheck` gates the render so an
              ACCEPTED/COMPLETED/CANCELLED booking (or a producer's read)
              never shows the misleading "this project has not published
              its shoot dates yet" notice for a project that plainly has.
              Accept stays enabled either way — a clash is information, not
              a veto. */}
          {shouldShowScheduleCheck(booking.status, role) ? (
            <ConflictNotice conflict={booking.conflict} />
          ) : null}

          {/* The shoot dates themselves, read straight off the role — not
              derived from the (mostly null) conflict field. This is the
              actual fix for "no shoot dates" reading on every booking: the
              dates were always on booking.role.shootStart/shootEnd, the
              screen just never showed them. */}
          {booking.role?.shootStart ? (
            <Surface padding={4} radiusKey="lg" variant="outlined">
              <Stack gap={1}>
                <Text variant="caption" tone="tertiary" weight="600" style={{ letterSpacing: 0.6 }}>
                  {t('bookings.shootDatesLabel').toUpperCase()}
                </Text>
                <Text variant="body" tone="primary" weight="500">
                  {formatShootWindow(booking.role, lang, {
                    separator: rangeSeparator(lang),
                    daysCount: (count) => t('roles.shootDaysCount', { count }),
                  })}
                </Text>
                {booking.role.addressLine ? (
                  <Text variant="bodySm" tone="secondary">
                    {booking.role.addressLine}
                  </Text>
                ) : null}
              </Stack>
            </Surface>
          ) : null}

          {/* Counterparty */}
          {counterparty ? (
            <Surface padding={4} radiusKey="lg" variant="outlined">
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: space[3],
                }}
              >
                <Avatar
                  photoUrl={counterpartyPhoto}
                  name={counterpartyName}
                  size={56}
                />
                <View style={{ flex: 1 }}>
                  <Text
                    variant="caption"
                    tone="tertiary"
                    weight="600"
                    style={{ letterSpacing: 0.6 }}
                  >
                    {role === 'PRODUCER'
                      ? t('bookings.talentLabel', { defaultValue: 'TALENT' })
                      : t('bookings.producerLabel', {
                          defaultValue: 'PRODUCER',
                        })}
                  </Text>
                  <Text
                    variant="h3"
                    tone="primary"
                    weight="600"
                    numberOfLines={1}
                  >
                    {counterpartyName}
                  </Text>
                </View>
              </View>
            </Surface>
          ) : null}

          {/* Contract terms (frozen at issue) */}
          <Stack gap={2}>
            <Text variant="caption" tone="tertiary" weight="600">
              {t('bookings.termsLabel', {
                defaultValue: 'Contract terms',
              }).toUpperCase()}
            </Text>
            <Surface padding={4} radiusKey="lg" variant="outlined">
              <Stack gap={3}>
                <KeyValueRow
                  label={t('bookings.payLabel', { defaultValue: 'Pay' })}
                  value={payLabel}
                />
                <KeyValueRow
                  label={t('bookings.issuedAtLabel', {
                    defaultValue: 'Issued',
                  })}
                  value={formatDate(booking.issuedAt, lang)}
                />
                {booking.acceptedAt ? (
                  <KeyValueRow
                    label={t('bookings.acceptedAtLabel', {
                      defaultValue: 'Accepted',
                    })}
                    value={formatDate(booking.acceptedAt, lang)}
                  />
                ) : null}
                {booking.completedAt ? (
                  <KeyValueRow
                    label={t('bookings.completedAtLabel', {
                      defaultValue: 'Completed',
                    })}
                    value={formatDate(booking.completedAt, lang)}
                  />
                ) : null}
              </Stack>
            </Surface>
          </Stack>

          {/* Paid-on-time attestation — talent side, COMPLETED + PAID only.
              The card renders nothing when it doesn't apply. */}
          {role === 'TALENT' ? (
            <PaidAttestationCard
              booking={booking}
              onAnswered={(updated) => setLoad({ status: 'ready', booking: updated })}
            />
          ) : null}

          {/* Note from producer. The producer wrote it, so on their own
              booking it is labelled as their note, not "from producer". */}
          {booking.note ? (
            <Stack gap={2}>
              <Text variant="caption" tone="tertiary" weight="600">
                {t(
                  role === 'PRODUCER' ? 'bookings.yourNote' : 'bookings.noteFromProducer',
                ).toUpperCase()}
              </Text>
              <Surface padding={4} radiusKey="lg" variant="outlined">
                <Text variant="body" tone="primary">
                  {booking.note}
                </Text>
              </Surface>
            </Stack>
          ) : null}

          {/* Decline reason — surfaced when DECLINED */}
          {booking.declineReason ? (
            <Stack gap={2}>
              <Text variant="caption" tone="tertiary" weight="600">
                {t('bookings.declineReasonLabel', {
                  defaultValue: 'Decline reason',
                }).toUpperCase()}
              </Text>
              <Surface padding={4} radiusKey="lg" variant="outlined">
                <Text variant="body" tone="primary">
                  {booking.declineReason}
                </Text>
              </Surface>
            </Stack>
          ) : null}

          {/* Cancellation reason — surfaced when CANCELLED */}
          {booking.cancellationReason ? (
            <Stack gap={2}>
              <Text variant="caption" tone="tertiary" weight="600">
                {t('bookings.cancellationReasonLabel', {
                  defaultValue: 'Cancellation reason',
                }).toUpperCase()}
              </Text>
              <Surface padding={4} radiusKey="lg" variant="outlined">
                <Text variant="body" tone="primary">
                  {booking.cancellationReason}
                </Text>
              </Surface>
            </Stack>
          ) : null}

          {/* Ratings — Sprint 10 marketplace trust. Double-blind per-booking
              ratings on COMPLETED bookings only; see rating-client.ts. */}
          {booking.status === 'COMPLETED' && ratings ? (
            <RatingSection
              ratings={ratings}
              busy={busy}
              onSubmit={onSubmitRating}
            />
          ) : null}

          {/* Phase 3 of Credits/Productions refactor: the review CTA +
              "2 most-recent reviews" highlight card lived here. Both are
              gone — reviews on this no-payment platform aren't a meaningful
              trust signal, and the comp class (Backstage / Casting Networks
              / Mandy / StarNow) all ship verified work history on the
              profile instead. The new entry points are the View Profile
              chips on the role / application detail. */}
        </Stack>
      </ScrollView>

      <BookingActionBar
        booking={booking}
        role={role}
        busy={busy}
        onAccept={onAccept}
        onDecline={() => setReasonMode('decline')}
        onCancel={() => setReasonMode('cancel')}
        onComplete={onComplete}
        lang={lang}
      />

      <ReasonSheet
        mode={reasonMode}
        busy={busy}
        onCancel={() => setReasonMode(null)}
        onConfirm={(reason) => {
          if (reasonMode === 'decline') return onDeclineConfirm(reason);
          if (reasonMode === 'cancel') return onCancelConfirm(reason);
        }}
      />
      </SafeAreaView>
    </View>
  );
}

// =============================================================================
// Action bar — branches on role + booking.status
// =============================================================================
function BookingActionBar({
  booking,
  role,
  busy,
  onAccept,
  onDecline,
  onCancel,
  onComplete,
  lang,
}: {
  booking: BookingView;
  lang: 'en' | 'ar';
  role: 'TALENT' | 'PRODUCER' | 'ADMIN';
  busy: boolean;
  onAccept: () => void;
  onDecline: () => void;
  onCancel: () => void;
  onComplete: () => void;
}) {
  const { t } = useTranslation();

  const terminalBanner = (key: string, defaultValue: string) => (
    <BarShell>
      <Surface padding={3} radiusKey="md" variant="outlined">
        <Text variant="label" tone="secondary" align="center">
          {t(key, { defaultValue })}
        </Text>
      </Surface>
    </BarShell>
  );

  if (booking.status === 'DECLINED') {
    return terminalBanner('bookings.declinedTerminal', 'Booking was declined.');
  }
  if (booking.status === 'CANCELLED') {
    return terminalBanner(
      'bookings.cancelledTerminal',
      'Booking was cancelled.',
    );
  }
  if (booking.status === 'COMPLETED') {
    return terminalBanner('bookings.completedTerminal', 'Booking complete.');
  }

  if (role === 'TALENT' && booking.status === 'ISSUED') {
    return (
      <BarShell>
        <Stack direction="row" gap={2}>
          <View style={{ flex: 1 }}>
            <Button
              label={t('bookings.acceptCta', { defaultValue: 'Accept' })}
              variant="primary"
              size="md"
              fullWidth
              loading={busy}
              disabled={busy}
              onPress={onAccept}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              label={t('bookings.declineCta', { defaultValue: 'Decline' })}
              variant="ghost"
              size="md"
              fullWidth
              disabled={busy}
              onPress={onDecline}
            />
          </View>
        </Stack>
      </BarShell>
    );
  }

  if (role === 'TALENT' && booking.status === 'ACCEPTED') {
    return terminalBanner(
      'bookings.talentWaitingComplete',
      'Booking confirmed. Waiting for the producer to mark it complete after the shoot.',
    );
  }

  if (role === 'PRODUCER') {
    // QA 2026-11-02: Mark complete is only offered once the shoot is over;
    // the server refuses it before then. Same "day after the last day" rule
    // the discovery feed uses. A booking with no dates stays completable.
    const shootEnd = booking.role?.shootEnd ?? booking.role?.shootStart ?? null;
    const tooEarly = shootEnd !== null && !hasShootEnded(shootEnd);
    return (
      <BarShell>
        {booking.status === 'ACCEPTED' && tooEarly && shootEnd ? (
          <Text
            variant="caption"
            tone="secondary"
            align="center"
            style={{ marginBottom: space[2] }}
          >
            {t('bookings.completeAfterShoot', { date: formatDate(shootEnd, lang) })}
          </Text>
        ) : null}
        <Stack direction="row" gap={2}>
          {booking.status === 'ACCEPTED' ? (
            <View style={{ flex: 1 }}>
              <Button
                label={t('bookings.completeCta', {
                  defaultValue: 'Mark complete',
                })}
                variant="primary"
                size="md"
                fullWidth
                loading={busy}
                disabled={busy || tooEarly}
                onPress={onComplete}
              />
            </View>
          ) : null}
          <View style={{ flex: 1 }}>
            <Button
              label={t('bookings.cancelCta', {
                defaultValue: 'Cancel booking',
              })}
              variant="ghost"
              size="md"
              fullWidth
              disabled={busy}
              onPress={onCancel}
            />
          </View>
        </Stack>
      </BarShell>
    );
  }

  return null;
}

function BarShell({ children }: { children: React.ReactNode }) {
  return (
    <View
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        paddingHorizontal: space[5],
        paddingBottom: space[6],
        paddingTop: space[3],
      }}
    >
      {children}
    </View>
  );
}

// Shared ON-SET sheet grabber — 36×4 pill in the hairline color, centered
// above the sheet content.
function SheetGrabber() {
  const theme = useTheme();
  return (
    <View
      style={{
        alignSelf: 'center',
        width: 36,
        height: 4,
        borderRadius: radius.pill,
        backgroundColor: theme.border,
        marginBottom: space[3],
      }}
    />
  );
}

// =============================================================================
// ReasonSheet — collects a free-text reason for decline / cancel.
// =============================================================================
function ReasonSheet({
  mode,
  busy,
  onCancel,
  onConfirm,
}: {
  mode: ReasonSheetMode;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}) {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');

  const visible = mode !== null;
  const titleKey =
    mode === 'decline' ? 'bookings.declineSheetTitle' : 'bookings.cancelSheetTitle';
  const titleDefault =
    mode === 'decline' ? 'Decline this booking?' : 'Cancel this booking?';
  const ctaKey =
    mode === 'decline' ? 'bookings.declineCta' : 'bookings.cancelCta';
  const ctaDefault = mode === 'decline' ? 'Decline' : 'Cancel booking';

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onCancel}
    >
      <View
        style={{
          flex: 1,
          justifyContent: 'flex-end',
        }}
      >
        {/* Scrim — tapping outside the sheet dismisses it. Blocked while a
            mutation is in flight so the sheet can't vanish mid-request. */}
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: color.scrim.strong }]}
          onPress={() => {
            if (busy) return;
            setReason('');
            onCancel();
          }}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
        />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Surface
            padding={5}
            radiusKey="lg"
            variant="outlined"
            bordered={false}
            style={{
              borderBottomLeftRadius: 0,
              borderBottomRightRadius: 0,
              paddingBottom: Platform.OS === 'ios' ? space[8] : space[5],
            }}
          >
            <SheetGrabber />
            <ScrollView keyboardShouldPersistTaps="handled">
              <Stack gap={4}>
                <Text variant="h2" tone="primary">
                  {t(titleKey, { defaultValue: titleDefault })}
                </Text>
                <Input
                  value={reason}
                  onChangeText={setReason}
                  placeholder={t('bookings.reasonPlaceholder', {
                    defaultValue: 'Optional reason',
                  })}
                  multiline
                  numberOfLines={3}
                />
                <Stack direction="row" gap={2}>
                  <View style={{ flex: 1 }}>
                    <Button
                      label={t('common.back')}
                      variant="ghost"
                      size="md"
                      fullWidth
                      disabled={busy}
                      onPress={() => {
                        setReason('');
                        onCancel();
                      }}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      label={t(ctaKey, { defaultValue: ctaDefault })}
                      variant="primary"
                      size="md"
                      fullWidth
                      disabled={busy}
                      loading={busy}
                      onPress={() => {
                        onConfirm(reason);
                        setReason('');
                      }}
                    />
                  </View>
                </Stack>
              </Stack>
            </ScrollView>
          </Surface>
        </KeyboardAvoidingView>
      </View>
    </Modal>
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
  onSubmit,
}: {
  ratings: BookingRatingsView;
  busy: boolean;
  onSubmit: (score: number, comment: string) => void;
}) {
  const { t } = useTranslation();

  return (
    <Stack gap={2}>
      <Text variant="caption" tone="tertiary" weight="600">
        {t('rating.sectionLabel').toUpperCase()}
      </Text>
      <Surface padding={4} radiusKey="lg" variant="outlined">
        <Stack gap={5}>
          {ratings.mine ? (
            <RatingReadBlock
              label={t('rating.yourRating')}
              rating={ratings.mine}
            />
          ) : (
            <RatingForm busy={busy} onSubmit={onSubmit} />
          )}
          {ratings.counterparty ? (
            <RatingReadBlock
              label={t('rating.theirRating')}
              rating={ratings.counterparty}
            />
          ) : ratings.counterpartySubmitted ? (
            <Text variant="caption" tone="tertiary">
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
      <Text variant="label" tone="secondary" weight="600">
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
      <Text variant="h3" tone="primary" weight="600">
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
        size="md"
        fullWidth
        loading={busy}
        disabled={busy || score < RATING_MIN_SCORE}
        onPress={() => onSubmit(score, comment)}
      />
    </Stack>
  );
}

// =============================================================================
// Helpers
// =============================================================================
function KeyValueRow({ label, value }: { label: string; value: string }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
      }}
    >
      <Text variant="caption" tone="tertiary" weight="600">
        {label.toUpperCase()}
      </Text>
      <Text variant="body" tone="primary" weight="600">
        {value}
      </Text>
    </View>
  );
}

function formatDate(iso: string, lang: 'en' | 'ar'): string {
  const date = new Date(iso);
  return date.toLocaleDateString(lang === 'ar' ? AR_INTL_LOCALE : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}


export default withAuthRoute(BookingDetailScreen);
