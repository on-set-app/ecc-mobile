import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';

import { IconSymbol } from '@/components/ui/icon-symbol';
import {
  Button,
  ConfirmAnchor,
  ListGroup,
  ListRow,
  Notice,
  RatingStars,
  Section,
  Surface,
  Tag,
  Text,
  useToast,
} from '@/src/design/components';
import { bookingStatusTone } from '@/src/design/status-tones';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { isolate, ltrIsolate } from '@/src/lib/bidi';
import { bookingClosedNoteKey } from '@/src/lib/booking-closed';
import { bookingDates, bookingPlace, bookingReference, talentTerms } from '@/src/lib/booking-facts';
import { shouldShowScheduleCheck } from '@/src/lib/conflict';
import { calendarDayToLocalDate } from '@/src/lib/apply-deadline';
import { formatDayYear } from '@/src/lib/date-format';
import type { TalentShootStep, TalentShootSteps } from '@/src/lib/detail-layout';
import { spokenPhone, telLink } from '@/src/lib/phone-input';
import { formatCallTime } from '@/src/lib/shoot-plan';
import { PaidAttestationCard } from '@/src/screens/booking/PaidAttestationCard';
import { ConflictNotice } from '@/src/screens/schedule/ConflictNotice';
import type { BookingView } from '@/src/shared/dto/booking';
import type { BookingRatingsView, RatingView } from '@/src/shared/dto/rating';
import { BookingStatuses, Roles, type BookingStatus } from '@/src/shared/enums';

// =============================================================================
// The talent's side of a booking, under the page's header, as the design
// draws "Offer details" and "Shoot details".
//
// An offer (ISSUED): one card (the Pending chip, "Role in Project", the
// terms as fact rows: Shoot, Location, Proposed rate, Reply by, Usage
// rights); a clash with the talent's calendar; the producer's note; then
// "Confirm the terms": the amber note (ON-SET does not handle money or
// contracts) and the answers in the page: Accept offer (the confirm sheet),
// Discuss terms (the chat, when there is one) and Decline offer.
//
// A booking (ACCEPTED, COMPLETED): one card (the status chip, the project,
// Date, Location (the street address once revealed, else the city and who
// shares it), Role, the agreed Pay and Usage rights, Contact and the
// producer's phone, a call row, only while the server sends it), led by
// the call time once the producer shares it (in Cairo time); the shoot
// plan's notes as "Preparation", and the offer's note under its own title;
// then Confirm attendance, Message producer and Mark shoot complete; the
// paid-on-time question, the ratings, and "Review your experience" once the
// shoot is complete and the talent has not reviewed it yet. Marking it done
// does not unlock rating: that still waits for the producer's complete (or
// the auto-complete).
//
// Every status ends with the record (when each thing happened, and the
// reference). Declined or cancelled offers keep the card read-only, with
// the decline or cancellation reason under it.
// =============================================================================

/** The chat glyph on Discuss terms and Message producer. */
const CHAT_ICON = 18;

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
  canAccept,
  onAccept,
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
  /** An open offer the talent can accept (opens the confirm sheet). */
  canAccept: boolean;
  onAccept: () => void;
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
  const theme = useTheme();
  const toast = useToast();

  const offer = booking.status === BookingStatuses.ISSUED;
  const booked = booking.status === BookingStatuses.ACCEPTED || booking.status === BookingStatuses.COMPLETED;
  const role = booking.role;
  const producerName = booking.producer?.companyName ?? '';
  const dates = bookingDates(booking, lang, t);
  const terms = talentTerms(booking, lang, t);
  const place = bookingPlace(booking, lang);
  // Booked without the street address yet: the city, and who will share it.
  const placeLine =
    place && booked && role && !role.addressLine ? `${place} · ${t('bookings.addressFromProducer')}` : place;
  const closedNoteKey = bookingClosedNoteKey(booking, 'TALENT');
  const phone = booked && !closed ? booking.producerPhone ?? null : null;
  // The shoot plan's call time, in Cairo time.
  const callTime = booked ? formatCallTime(booking.callTime, lang) : '';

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

  // The card's heading: "Lead in Summer juice ad" on an offer; the project
  // on a booked shoot (its role is a fact row there).
  const heading = role
    ? booked
      ? role.projectTitle
      : t('home.offers.roleIn', { role: isolate(role.title), project: isolate(role.projectTitle) })
    : null;
  const chatIcon = <IconSymbol name="bubble.left" size={CHAT_ICON} color={theme.text.primary} />;
  const live = !closed && (offer || booked);

  return (
    <>
      {/* One card: the status chip, the heading, the terms as fact rows. */}
      <ListGroup>
        <View key="lead" style={{ gap: space[3], paddingHorizontal: space[4], paddingTop: space[4], paddingBottom: space[2] }}>
          <Tag
            label={offer ? t('bookings.talentPending') : t(STATUS_WORD[booking.status])}
            tone={offer ? 'accent' : bookingStatusTone(booking.status)}
            alignSelf="flex-start"
            testID="booking-status"
          />
          {heading ? (
            <Text variant="title2" accessibilityRole="header" uiDirection>
              {heading}
            </Text>
          ) : null}
        </View>
        {booked && callTime ? (
          <ListRow key="callTime" kind="fact" title={t('bookings.callTimeLabel')} value={callTime} />
        ) : null}
        {dates ? (
          <ListRow key="dates" kind="fact" title={booked ? t('bookings.dateLabel') : t('bookings.shootLabel')} value={dates} />
        ) : null}
        {placeLine ? <ListRow key="place" kind="fact" title={t('roles.detail.location')} value={placeLine} /> : null}
        {booked && role ? <ListRow key="role" kind="fact" title={t('bookings.roleLabel')} value={role.title} /> : null}
        {/* The fee and usage rights stay in every status: proposed on the
            offer, agreed once booked (talentTerms). */}
        <ListRow key="fee" kind="fact" title={t(terms.feeLabelKey)} value={terms.fee} />
        {replyBy ? (
          <ReplyByRow
            key="replyBy"
            day={formatDayYear(calendarDayToLocalDate(replyBy), lang)}
            passedNote={booking.replyByPassed ? t('bookings.replyByPassedTalent') : null}
          />
        ) : null}
        {terms.usageTerms ? (
          // The producer's own words can be long: they read under the label.
          <ListRow key="usage" kind="fact" title={t('bookings.usageTermsLabel')} subtitle={isolate(terms.usageTerms)} />
        ) : (
          <ListRow key="usage" kind="fact" title={t('bookings.usageTermsLabel')} value={t('bookings.usageDiscuss')} />
        )}
        {booked && producerName ? (
          <ListRow key="contact" kind="fact" title={t('bookings.contactLabel')} value={producerName} />
        ) : null}
        {phone ? (
          <ListRow
            key="phone"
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

      {/* The schedule check, where the talent commits; a clash informs, it
          never blocks Accept. The server sends it on an ISSUED offer only. */}
      {!closed && shouldShowScheduleCheck(booking.status, Roles.TALENT) ? (
        <ConflictNotice conflict={booking.conflict} showClear />
      ) : null}

      {/* Booked: how to prepare, as the producer shared it (the shoot plan). */}
      {booked && booking.prepNotes ? (
        <Section title={t('bookings.preparation')}>
          <Surface padding={4}>
            <Text variant="callout">{isolate(booking.prepNotes)}</Text>
          </Surface>
        </Section>
      ) : null}

      {/* The producer's words on the offer, kept on the booking too. */}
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

      {/* An open offer: "Confirm the terms", the note, then the answers in
          the page: Accept, Discuss terms, Decline. */}
      {offer && live ? (
        <Section title={t('bookings.confirmTerms')}>
          <View style={{ gap: space[3] }}>
            <Notice message={t('bookings.offerNote')} />
            {canAccept ? (
              <Button
                label={t('offerCard.accept')}
                variant="primary"
                size="lg"
                fullWidth
                loading={busy}
                disabled={busy}
                onPress={onAccept}
              />
            ) : null}
            {threadId ? (
              <Button
                label={t('bookings.discussTerms')}
                variant="secondary"
                size="lg"
                fullWidth
                leadingIcon={chatIcon}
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
        </Section>
      ) : null}

      {/* A booked shoot: Confirm attendance leads, then the chat and Mark
          shoot complete. */}
      {booked && live && (steps.confirmAttendance || steps.markDone || threadId) ? (
        <View style={{ gap: space[3] }}>
          {steps.confirmAttendance ? (
            <Button
              label={t('bookings.talentSteps.confirmAttendance')}
              variant="primary"
              size="lg"
              fullWidth
              loading={pendingStep === 'attendance'}
              disabled={busy}
              accessibilityHint={t('bookings.talentSteps.confirmAttendanceHint')}
              onPress={onConfirmAttendance}
            />
          ) : null}
          {threadId ? (
            <Button
              label={t('myApplication.messageProducer')}
              variant="secondary"
              size="lg"
              fullWidth
              leadingIcon={chatIcon}
              onPress={() => onMessage(threadId)}
            />
          ) : null}
          {steps.markDone ? (
            <ConfirmAnchor id="mark-done">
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
            </ConfirmAnchor>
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

      {/* The record: when each thing happened, and the reference. */}
      <Section title={t('bookings.historyTitle')}>
        <ListGroup>
          {[
            ...history.map((row) => (
              <ListRow key={row.key} kind="fact" title={row.label} value={formatDayYear(row.at, lang)} />
            )),
            <ListRow key="reference" kind="fact" title={t('bookings.referenceLabel')} value={bookingReference(booking.id)} />,
          ]}
        </ListGroup>
      </Section>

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
