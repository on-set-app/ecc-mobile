import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';

import {
  Button,
  ListGroup,
  ListRow,
  RatingStars,
  Section,
  Surface,
  Tag,
  Text,
  useToast,
  VerifiedMark,
} from '@/src/design/components';
import { bookingStatusTone } from '@/src/design/status-tones';
import { space } from '@/src/design/tokens';
import { isolate, ltrIsolate } from '@/src/lib/bidi';
import { bookingClosedNoteKey, bookingHeadlineKey } from '@/src/lib/booking-closed';
import { bookingDates, bookingFee, bookingPlace, bookingReference } from '@/src/lib/booking-facts';
import { shouldShowScheduleCheck } from '@/src/lib/conflict';
import { calendarDayToLocalDate } from '@/src/lib/apply-deadline';
import { formatDayYear } from '@/src/lib/date-format';
import type { TalentShootStep, TalentShootSteps } from '@/src/lib/detail-layout';
import { spokenPhone, telLink } from '@/src/lib/phone-input';
import { PaidAttestationCard } from '@/src/screens/booking/PaidAttestationCard';
import { ConflictNotice } from '@/src/screens/schedule/ConflictNotice';
import type { BookingView } from '@/src/shared/dto/booking';
import type { BookingRatingsView, RatingView } from '@/src/shared/dto/rating';
import { BookingStatuses, Roles, type BookingStatus } from '@/src/shared/enums';

// =============================================================================
// The talent's side of a booking, under the page's header.
//
// An offer (ISSUED): the offer tag, the role and project, who sent it; a
// clash with the talent's calendar; the terms as rows (shoot, where, the
// fee); the producer's note; the line that ON-SET does not handle money or
// contracts; then Discuss terms (the chat, when there is one) and Decline
// offer. Accept offer is the amber primary in the page's floating bar.
//
// A booking (ACCEPTED, COMPLETED): the booked tag, then the shoot as rows
// (date, where, role, contact, the reference) and the producer's phone, a call button, only
// while the server sends it (accepted, no block). Then Message producer, the
// paid-on-time question, the ratings, and "Review your experience" once the
// shoot is complete and the talent has not reviewed it yet.
//
// B8: an offer can carry a reply-by day (a fact row; once the day has passed
// it says so quietly, and Accept and Decline still work) and usage rights,
// shown in full under the terms on every status. On an accepted booking the
// talent can confirm attendance and, once the last shoot day is over, mark
// the shoot done; each, once done, is a dated line in the history. Marking
// it done does not unlock rating: that still waits for the producer's
// complete (or the auto-complete).
//
// Declined or cancelled offers keep the lead card and the terms, read-only,
// with the decline or cancellation reason under them.
// =============================================================================

const VERIFIED_MARK_SIZE = 14;

/** The tag word for each status, as the talent sees it. */
const STATUS_WORD: Record<BookingStatus, string> = {
  [BookingStatuses.ISSUED]: 'bookings.status.offer',
  [BookingStatuses.ACCEPTED]: 'bookings.status.accepted',
  [BookingStatuses.DECLINED]: 'bookings.status.declined',
  [BookingStatuses.CANCELLED]: 'bookings.status.cancelled',
  [BookingStatuses.COMPLETED]: 'bookings.status.completed',
};

/** Offer details, or Shoot details once the talent is booked. */
export function talentBookingTitleKey(status: BookingStatus): string {
  return status === BookingStatuses.ACCEPTED || status === BookingStatuses.COMPLETED
    ? 'bookings.shootTitle'
    : 'bookings.offerTitle';
}

export function TalentBookingBody({
  booking,
  ratings,
  closed,
  busy,
  threadId,
  canDecline,
  onDecline,
  steps,
  pendingStep,
  onConfirmAttendance,
  onMarkDone,
  onBookingChanged,
  onClosed,
  onReview,
  onMessage,
}: {
  booking: BookingView;
  ratings: BookingRatingsView | null;
  closed: boolean;
  busy: boolean;
  /** The chat with the producer, when one exists. */
  threadId: string | null;
  /** An open offer the talent can still turn down. */
  canDecline: boolean;
  onDecline: () => void;
  /** The talent's own marks on an accepted booking (talentShootSteps). */
  steps: TalentShootSteps;
  /** The mark being saved, for its button's spinner. */
  pendingStep: TalentShootStep | null;
  onConfirmAttendance: () => void;
  onMarkDone: () => void;
  onBookingChanged: (booking: BookingView) => void;
  onClosed: () => void;
  onReview: () => void;
  onMessage: (threadId: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const toast = useToast();

  const offer = booking.status === BookingStatuses.ISSUED;
  const booked = booking.status === BookingStatuses.ACCEPTED || booking.status === BookingStatuses.COMPLETED;
  const role = booking.role;
  const producerName = booking.producer?.companyName ?? '';
  const dates = bookingDates(booking, lang, t);
  const place = bookingPlace(booking, lang);
  const closedNoteKey = bookingClosedNoteKey(booking, 'TALENT');
  const phone = booked && !closed ? booking.producerPhone ?? null : null;

  const call = (number: string) => {
    Linking.openURL(telLink(number)).catch(() => toast.showError(t('bookings.callFailed')));
  };

  const history = [
    { key: 'issued', label: t('bookings.issuedAtLabel'), at: booking.issuedAt },
    { key: 'accepted', label: t('bookings.acceptedAtLabel'), at: booking.acceptedAt },
    { key: 'attending', label: t('bookings.talentSteps.attendanceConfirmedAt'), at: booking.talentAttendanceConfirmedAt },
    { key: 'markedDone', label: t('bookings.talentSteps.markedDoneAt'), at: booking.talentCompletedAt },
    { key: 'declined', label: t('bookings.declinedAtLabel'), at: booking.declinedAt },
    { key: 'cancelled', label: t('bookings.cancelledAtLabel'), at: booking.cancelledAt },
    { key: 'completed', label: t('bookings.completedAtLabel'), at: booking.completedAt },
  ].filter((row): row is { key: string; label: string; at: string } => row.at != null);

  // The reply-by day belongs to the open offer; once answered it says nothing.
  const replyBy = offer && booking.replyBy ? booking.replyBy : null;

  const canReview =
    booking.status === BookingStatuses.COMPLETED && !closed && ratings !== null && ratings.mine === null;

  return (
    <>
      {/* Lead with the answer: the status, the role, who it is with, and one
          sentence on where it stands. */}
      <Surface padding={4} style={{ gap: space[3] }}>
        <Tag
          label={t(STATUS_WORD[booking.status])}
          tone={offer ? 'accent' : bookingStatusTone(booking.status)}
          alignSelf="flex-start"
        />
        {role ? (
          <Text variant="title2" accessibilityRole="header" uiDirection>
            {`${isolate(role.title)} · ${isolate(role.projectTitle)}`}
          </Text>
        ) : null}
        {producerName ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
            <Text variant="callout" tone="secondary" uiDirection style={{ flexShrink: 1 }}>
              {producerName}
            </Text>
            {booking.producer?.verified ? <VerifiedMark label={t('profile.verified')} size={VERIFIED_MARK_SIZE} /> : null}
          </View>
        ) : null}
        <Text variant="callout" tone="secondary">
          {t(bookingHeadlineKey(booking, 'TALENT'), { name: isolate(producerName) })}
        </Text>
      </Surface>

      {/* The schedule check, where the talent commits; a clash informs, it
          never blocks Accept. The server sends it on an ISSUED offer only. */}
      {!closed && shouldShowScheduleCheck(booking.status, Roles.TALENT) ? (
        <ConflictNotice conflict={booking.conflict} showClear />
      ) : null}

      <ListGroup>
        {dates ? (
          <ListRow kind="fact" icon="calendar" title={booked ? t('bookings.dateLabel') : t('bookings.shootLabel')} value={dates} />
        ) : null}
        {place ? <ListRow kind="fact" icon="mappin" title={t('offerCard.whereLabel')} value={place} /> : null}
        {booked && role ? (
          <ListRow kind="fact" icon="person.fill" title={t('bookings.roleLabel')} value={role.title} />
        ) : null}
        <ListRow kind="fact" icon="banknote" title={offer ? t('bookings.rateLabel') : t('bookings.payLabel')} value={bookingFee(booking, lang, t)} />
        {replyBy ? (
          <ReplyByRow
            day={formatDayYear(calendarDayToLocalDate(replyBy), lang)}
            passedNote={booking.replyByPassed ? t('bookings.replyByPassedTalent') : null}
          />
        ) : null}
        {booked && producerName ? (
          <ListRow kind="fact" icon="building.2" title={t('bookings.contactLabel')} value={producerName} />
        ) : null}
        <ListRow
          kind="fact"
          icon="number"
          title={t('bookings.referenceLabel')}
          value={bookingReference(booking.id)}
        />
        {phone ? (
          <ListRow
            icon="phone"
            title={t('bookings.callProducer')}
            value={ltrIsolate(phone)}
            onPress={() => call(phone)}
            accessibilityLabel={
              producerName
                ? t('bookings.callA11y', { name: producerName, phone: spokenPhone(phone) })
                : `${t('bookings.callProducer')}, ${spokenPhone(phone)}`
            }
            accessibilityHint={t('bookings.callHint')}
          />
        ) : null}
      </ListGroup>

      {booking.usageTerms ? (
        <Section title={t('bookings.usageTermsLabel')}>
          <Surface padding={4}>
            <Text variant="callout">{isolate(booking.usageTerms)}</Text>
          </Surface>
        </Section>
      ) : null}

      {booking.note ? (
        <Section title={t('bookings.noteFromProducer')}>
          <Surface padding={4}>
            <Text variant="callout">{isolate(booking.note)}</Text>
          </Surface>
        </Section>
      ) : null}

      {/* Why it ended: the talent's own decline reason, the producer's
          cancellation reason. Their words keep their own direction. */}
      {booking.declineReason || booking.cancellationReason ? (
        <View style={{ gap: space[1], paddingHorizontal: space[1] }}>
          {booking.declineReason ? (
            <Text variant="footnote" tone="secondary">
              {t('offerCard.declineReason', { reason: isolate(booking.declineReason) })}
            </Text>
          ) : null}
          {booking.cancellationReason ? (
            <Text variant="footnote" tone="secondary">
              {t('offerCard.cancelReason', { reason: isolate(booking.cancellationReason) })}
            </Text>
          ) : null}
        </View>
      ) : null}

      {offer && !closed ? (
        <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[1] }}>
          {t('bookings.offerNote')}
        </Text>
      ) : null}

      {!closed && (offer || booked) ? (
        <View style={{ gap: space[3] }}>
          {steps.confirmAttendance ? (
            <Button
              label={t('bookings.talentSteps.confirmAttendance')}
              variant="secondary"
              size="lg"
              fullWidth
              loading={pendingStep === 'attendance'}
              disabled={busy}
              accessibilityHint={t('bookings.talentSteps.confirmAttendanceHint')}
              onPress={onConfirmAttendance}
            />
          ) : null}
          {steps.markDone ? (
            <Button
              label={t('bookings.talentSteps.markDone')}
              variant="secondary"
              size="lg"
              fullWidth
              loading={pendingStep === 'done'}
              disabled={busy}
              accessibilityHint={t('bookings.talentSteps.markDoneHint')}
              onPress={onMarkDone}
            />
          ) : null}
          {threadId ? (
            <Button
              label={offer ? t('bookings.discussTerms') : t('myApplication.messageProducer')}
              variant="secondary"
              size="lg"
              fullWidth
              onPress={() => onMessage(threadId)}
            />
          ) : null}
          {canDecline ? (
            <Button
              label={t('bookings.declineOffer')}
              variant="destructive"
              size="lg"
              fullWidth
              disabled={busy}
              onPress={onDecline}
            />
          ) : null}
        </View>
      ) : null}

      {/* Paid on time: COMPLETED + PAID only; renders nothing otherwise. */}
      <PaidAttestationCard booking={booking} onAnswered={onBookingChanged} onClosed={onClosed} />

      {canReview ? (
        <ListGroup>
          <ListRow icon="star" title={t('review.title')} subtitle={t('review.rowSubtitle')} onPress={onReview} />
        </ListGroup>
      ) : null}

      {booking.status === BookingStatuses.COMPLETED && ratings && (ratings.mine || ratings.counterparty) ? (
        <Section title={t('rating.sectionLabel')}>
          <Surface padding={4} style={{ gap: space[5] }}>
            {ratings.mine ? <RatingRead label={t('rating.yourRating')} rating={ratings.mine} /> : null}
            {ratings.counterparty ? (
              <RatingRead label={t('rating.theirRating')} rating={ratings.counterparty} />
            ) : null}
          </Surface>
        </Section>
      ) : booking.status === BookingStatuses.COMPLETED && ratings?.counterpartySubmitted && !ratings.mine ? (
        <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[1] }}>
          {t('rating.pendingReveal')}
        </Text>
      ) : null}

      {history.length > 0 ? (
        <ListGroup>
          {history.map((row) => (
            <ListRow key={row.key} kind="fact" title={row.label} value={formatDayYear(row.at, lang)} />
          ))}
        </ListGroup>
      ) : null}

      {closedNoteKey ? (
        <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[1] }}>
          {t(closedNoteKey)}
        </Text>
      ) : null}
      {!closed && booking.status === BookingStatuses.ACCEPTED ? (
        <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[1] }}>
          {t('bookings.talentWaitingComplete')}
        </Text>
      ) : null}
    </>
  );
}

/** Reply by: spoken as the label, the day, then the passed note. */
function ReplyByRow({ day, passedNote }: { day: string; passedNote: string | null }) {
  const { t } = useTranslation();
  const title = t('bookings.replyByLabel');
  return (
    <ListRow
      kind="fact"
      icon="clock"
      title={title}
      subtitle={passedNote ?? undefined}
      value={day}
      accessibilityLabel={[title, day, passedNote].filter(Boolean).join(', ')}
    />
  );
}

function RatingRead({ label, rating }: { label: string; rating: RatingView }) {
  return (
    <View style={{ gap: space[2] }}>
      <Text variant="subhead" tone="secondary">
        {label}
      </Text>
      <RatingStars value={rating.score} />
      {rating.comment ? <Text variant="body">{isolate(rating.comment)}</Text> : null}
    </View>
  );
}
