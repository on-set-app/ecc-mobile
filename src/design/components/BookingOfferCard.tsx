import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { bookingActionsAllowed, bookingBlockNoteKey } from '@/src/lib/booking-closed';
import { hasShootEnded } from '@/src/lib/discover-chips';
import { isolateLines } from '@/src/lib/isolate-lines';
import {
  bookingDates,
  bookingFee,
  bookingPlace,
} from '@/src/screens/booking/booking-facts';
import type { BookingView } from '@/src/shared/dto/booking';

import { space } from '../tokens';
import { useTheme } from '../theme';
import { BookingStatusBadge } from './BookingStatusBadge';
import { Button } from './Button';
import { ConfirmAnchor } from './ConfirmSheetProvider';
import { Surface } from './Surface';
import { Text } from './Text';

// =============================================================================
// BookingOfferCard — the offer or booking as the design's booking card.
// -----------------------------------------------------------------------------
// One card: the status chip leading, then the terms as fact rows (label
// leading, value trailing, a hairline between): Role, Project, Shoot dates,
// Fee, Location. Fees are plain text. B8: the offer's usage rights
// (`usageTerms`, when set) follow as one label-over-value block, for both
// sides, wrapped in full like the note (at most 1000 characters, each line in
// its own direction).
//
// Used in the chat thread (interactive for the thread's live booking) and at
// the top of the booking screen (static: that screen owns the actions). Say
// each thing once per screen: `showStatus` drops the chip where the screen
// already states the status, `showDecline` drops Decline where the screen
// already offers it. Every mutation is a callback prop so the card stays
// presentational. It is a plain card, opaque in every material (content is
// never glass).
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
  /** Asks first: pass `anchor: OFFER_COMPLETE_ANCHOR` so the question grows from the button. */
  onComplete?: () => void;
  /** Render the status pill in the head. Off where the screen already says it. */
  showStatus?: boolean;
  /** Render Decline next to Accept. Off where the screen already offers it. */
  showDecline?: boolean;
  /** Render "Cancelled because you blocked …". Off where the screen's headline says it. */
  showBlockNote?: boolean;
}

/** The ConfirmAnchor around Mark complete, for the confirmation it asks. */
export const OFFER_COMPLETE_ANCHOR = 'offer-complete';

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
  const blockNoteKey = showBlockNote ? bookingBlockNoteKey(booking, viewerRole) : null;

  const dates = bookingDates(booking, lang, t);
  const place = bookingPlace(booking, lang);
  const fee = bookingFee(booking, lang, t);
  const facts = [
    booking.role?.title ? { key: 'role', label: t('offerCard.roleLabel'), value: booking.role.title } : null,
    booking.role?.projectTitle
      ? { key: 'project', label: t('offerCard.projectLabel'), value: booking.role.projectTitle }
      : null,
    dates ? { key: 'dates', label: t('offerCard.datesLabel'), value: dates } : null,
    { key: 'fee', label: t('offerCard.feeLabel'), value: fee },
    place ? { key: 'where', label: t('offerCard.whereLabel'), value: place } : null,
  ].filter((fact): fact is { key: string; label: string; value: string } => fact !== null);

  const usageTerms = booking.usageTerms ?? null;
  const usageLabel = t('bookings.usageTermsLabel');

  return (
    <Surface padding={4}>
      <View style={{ gap: space[3] }}>
        {showStatus ? (
          <View style={{ flexDirection: 'row' }}>
            <BookingStatusBadge status={booking.status} viewer={viewerRole} />
          </View>
        ) : null}

        <View>
          {facts.map((fact, index) => (
            <View
              key={fact.key}
              accessible
              accessibilityLabel={`${fact.label}, ${fact.value}`}
              style={{
                flexDirection: 'row',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: space[3],
                paddingVertical: FACT_PADDING,
                borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
                borderTopColor: theme.border,
              }}
            >
              <Text variant="subhead" tone="secondary">
                {fact.label}
              </Text>
              <Text variant="subhead" weight="600" tabular align="end" uiDirection style={{ flexShrink: 1 }}>
                {fact.value}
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
          <ConfirmAnchor id={OFFER_COMPLETE_ANCHOR}>
            <Button
              label={t('offerCard.complete')}
              onPress={onComplete}
              loading={busyAction === 'complete'}
              disabled={busy}
              fullWidth
            />
          </ConfirmAnchor>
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
    </Surface>
  );
}

/** The design's fact row: 10 above and below. */
const FACT_PADDING = 10;
