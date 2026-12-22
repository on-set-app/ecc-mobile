import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { bookingActionsAllowed, bookingBlockNoteKey } from '@/src/lib/booking-closed';
import { hasShootEnded } from '@/src/lib/discover-chips';
import { isolateLines } from '@/src/lib/isolate-lines';
import {
  bookingDates,
  bookingFee,
  bookingPlace,
  bookingReference,
} from '@/src/screens/booking/booking-facts';
import type { BookingView } from '@/src/shared/dto/booking';

import { color, radius, space } from '../tokens';
import { useTheme } from '../theme';
import { BookingStatusBadge } from './BookingStatusBadge';
import { Button } from './Button';
import { Text } from './Text';

// =============================================================================
// BookingOfferCard — the offer as a ticket.
// -----------------------------------------------------------------------------
// The one spec-sheet the design allows (DESIGN.md): a slate-ink head with the
// reference in mono and the status, the role as the title, then the terms as
// label-over-value cells (shoot days, fee, where). Fees are plain text.
// B8: the offer's usage rights (`usageTerms`, when set) follow the cells as
// one full-width label-over-value block, for both sides, wrapped in full like
// the note (at most 1000 characters, each line in its own direction).
//
// Used in the chat thread (interactive for the thread's live booking) and at
// the top of the booking screen (static: that screen owns the actions in its
// bottom bar). Say each thing once per screen: `showStatus` drops the pill
// where the screen already states the status, `showDecline` drops Decline
// where the screen already offers it. Every mutation is a callback prop so
// the card stays presentational.
//
// A closed booking (a block stands between the two sides) never shows an
// action, whatever `actionable` says. On a booking the talent's own block
// cancelled, the talent reads why; the producer never does.
// =============================================================================

export interface BookingOfferCardProps {
  booking: BookingView;
  viewerRole: 'TALENT' | 'PRODUCER';
  /** Interactive only for the thread's live booking; historical cards render static. */
  actionable: boolean;
  busyAction?: 'accept' | 'decline' | 'cancel' | 'complete' | null;
  onAccept?: () => void;
  onDecline?: () => void;
  onRequestChanges?: () => void;
  onCancel?: () => void;
  onComplete?: () => void;
  /** Render the status pill in the head. Off where the screen already says it. */
  showStatus?: boolean;
  /** Render Decline next to Accept. Off where the screen already offers it. */
  showDecline?: boolean;
  /** Render "Cancelled because you blocked …". Off where the screen's headline says it. */
  showBlockNote?: boolean;
}

export function BookingOfferCard({
  booking,
  viewerRole,
  actionable,
  busyAction = null,
  onAccept,
  onDecline,
  onRequestChanges,
  onCancel,
  onComplete,
  showStatus = true,
  showDecline = true,
  showBlockNote = true,
}: BookingOfferCardProps): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const dark = theme.scheme === 'dark';

  const canAct = actionable && bookingActionsAllowed(booking);
  const showTalentActions = canAct && viewerRole === 'TALENT' && booking.status === 'ISSUED';
  // "Mark complete" only once the shoot is over — the server refuses an
  // early completion anyway (same check as the booking screen).
  const showProducerComplete =
    canAct &&
    viewerRole === 'PRODUCER' &&
    booking.status === 'ACCEPTED' &&
    hasShootEnded(booking.role?.shootEnd ?? booking.role?.shootStart);
  const showProducerCancel =
    canAct &&
    viewerRole === 'PRODUCER' &&
    (booking.status === 'ISSUED' || booking.status === 'ACCEPTED');
  const busy = busyAction != null;
  // The head names the object: an Offer until it is taken, a Booking after.
  // To the talent an ISSUED pill would only repeat "Offer", so it goes.
  const headWordKey =
    booking.status === 'ACCEPTED' || booking.status === 'COMPLETED'
      ? 'offerCard.bookingWord'
      : 'offerCard.title';
  const blockNoteKey = showBlockNote ? bookingBlockNoteKey(booking, viewerRole) : null;
  const pillVisible = showStatus && !(viewerRole === 'TALENT' && booking.status === 'ISSUED');

  const dates = bookingDates(booking, lang, t);
  const place = bookingPlace(booking, lang);
  const fee = bookingFee(booking, lang, t);
  const cells = [
    dates ? { key: 'dates', label: t('offerCard.datesLabel'), value: dates } : null,
    { key: 'fee', label: t('offerCard.feeLabel'), value: fee },
    place ? { key: 'where', label: t('offerCard.whereLabel'), value: place } : null,
  ].filter((cell): cell is { key: string; label: string; value: string } => cell !== null);

  const usageTerms = booking.usageTerms ?? null;
  const usageLabel = t('bookings.usageTermsLabel');

  const subtitle = [booking.role?.projectTitle, booking.producer?.companyName]
    .filter(Boolean)
    .join(' · ');

  // The ticket head is slate ink on paper; in dark mode the ink head would
  // vanish into the canvas, so it lifts to the chip neutral.
  const headBg = dark ? theme.chip : color.slateInk;
  const headInk = dark ? theme.text.primary : color.slatePaper;

  return (
    <View
      style={{
        backgroundColor: theme.surface,
        borderRadius: radius.lg,
        overflow: 'hidden',
      }}
    >
      <View
        style={{
          backgroundColor: headBg,
          paddingHorizontal: space[4],
          paddingVertical: space[3],
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: space[2],
        }}
      >
        {/* Word, dot and reference are separate runs so the row (not the
            bidi algorithm) orders them in both directions. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1], flexShrink: 1 }}>
          <Text variant="footnote" weight="600" compact style={{ color: headInk }}>
            {t(headWordKey)}
          </Text>
          <Text variant="footnote" compact style={{ color: headInk }} importantForAccessibility="no">
            ·
          </Text>
          <Text variant="slate" compact style={{ color: headInk }}>
            {bookingReference(booking.id)}
          </Text>
        </View>
        {pillVisible ? <BookingStatusBadge status={booking.status} viewer={viewerRole} /> : null}
      </View>

      <View style={{ padding: space[4], gap: space[4] }}>
        {booking.role ? (
          <View style={{ gap: 2 }}>
            <Text variant="title3" uiDirection>
              {booking.role.title}
            </Text>
            {subtitle ? (
              <Text variant="subhead" tone="secondary" uiDirection>
                {subtitle}
              </Text>
            ) : null}
          </View>
        ) : null}

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: space[3] }}>
          {cells.map((cell) => (
            <View
              key={cell.key}
              accessible
              accessibilityLabel={`${cell.label}, ${cell.value}`}
              style={{ width: '50%', paddingEnd: space[3], gap: 2 }}
            >
              <Text variant="footnote" tone="secondary">
                {cell.label}
              </Text>
              <Text variant="callout" tabular>
                {cell.value}
              </Text>
            </View>
          ))}
        </View>

        {usageTerms ? (
          <View accessible accessibilityLabel={`${usageLabel}, ${usageTerms}`} style={{ gap: 2 }}>
            <Text variant="footnote" tone="secondary">
              {usageLabel}
            </Text>
            <Text variant="callout">{isolateLines(usageTerms)}</Text>
          </View>
        ) : null}

        {booking.note ? (
          <Text variant="subhead" tone="secondary">
            {booking.note}
          </Text>
        ) : null}
        {booking.declineReason ? (
          <Text variant="footnote" tone="secondary">
            {t('offerCard.declineReason', { reason: booking.declineReason })}
          </Text>
        ) : null}
        {blockNoteKey ? (
          <Text variant="footnote" tone="secondary">
            {t(blockNoteKey)}
          </Text>
        ) : null}
        {booking.cancellationReason ? (
          <Text variant="footnote" tone="secondary">
            {t('offerCard.cancelReason', { reason: booking.cancellationReason })}
          </Text>
        ) : null}

        {showTalentActions ? (
          <View style={{ gap: space[1] }}>
            <View style={{ flexDirection: 'row', gap: space[2] }}>
              {showDecline && onDecline ? (
                <View style={{ flex: 1 }}>
                  <Button
                    variant="secondary"
                    label={t('offerCard.decline')}
                    onPress={onDecline}
                    loading={busyAction === 'decline'}
                    disabled={busy}
                    fullWidth
                  />
                </View>
              ) : null}
              <View style={{ flex: 1.6 }}>
                <Button
                  label={t('offerCard.accept')}
                  onPress={onAccept}
                  loading={busyAction === 'accept'}
                  disabled={busy}
                  fullWidth
                />
              </View>
            </View>
            {onRequestChanges ? (
              <Button
                variant="ghost"
                size="sm"
                label={t('offerCard.requestChanges')}
                onPress={onRequestChanges}
                disabled={busy}
              />
            ) : null}
          </View>
        ) : null}

        {showProducerComplete && onComplete ? (
          <Button
            label={t('offerCard.complete')}
            onPress={onComplete}
            loading={busyAction === 'complete'}
            disabled={busy}
            fullWidth
          />
        ) : null}
        {showProducerCancel && onCancel ? (
          <Button
            variant="ghost"
            size="sm"
            label={t('offerCard.cancel')}
            onPress={onCancel}
            loading={busyAction === 'cancel'}
            disabled={busy}
          />
        ) : null}
      </View>
    </View>
  );
}
