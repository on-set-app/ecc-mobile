import { useTranslation } from 'react-i18next';

import { Button, ListGroup, ListRow } from '@/src/design/components';
import { FormSheet } from '@/src/design/components/FormSheet';
import { isolate } from '@/src/lib/bidi';
import { ConflictNotice } from '@/src/screens/schedule/ConflictNotice';
import type { BookingView } from '@/src/shared/dto/booking';

import { bookingDates, bookingFee, bookingPlace } from './booking-facts';

// =============================================================================
// AcceptOfferSheet — T-21, the last look before a talent accepts an offer.
// -----------------------------------------------------------------------------
// Opened from both Accept entry points (the booking screen's bottom bar and
// the offer ticket in the chat). It restates the terms in one glance, names
// the clash if the server's schedule check found one (or says nothing clashes),
// and says honestly what accepting changes — read from what the API does:
//   • the producer is told, and the conversation becomes confirmed;
//   • phone numbers and emails stop being hidden in that chat (nothing is
//     shared automatically; either side can now type them);
//   • the talent sees the shoot's street address;
//   • other open offers stay open (accepting never declines them).
// Modal grammar: "Not yet" leads the bar; the commitment is one big footer
// button. The caller owns the request, its busy flag and its errors.
// =============================================================================

interface AcceptOfferSheetProps {
  visible: boolean;
  booking: BookingView;
  busy: boolean;
  onCancel: () => void;
  onAccept: () => void;
  /**
   * The payload came from a read that runs the schedule check (the talent's
   * booking read). Elsewhere (the chat's embedded booking) a null conflict
   * means "not computed here", so the line is left out rather than claiming
   * the check could not run.
   */
  scheduleChecked?: boolean;
  /** The producer's name when the booking payload does not embed it (the chat). */
  producerName?: string;
}

export function AcceptOfferSheet({
  visible,
  booking,
  busy,
  onCancel,
  onAccept,
  scheduleChecked = false,
  producerName,
}: AcceptOfferSheetProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const producer = booking.producer?.companyName ?? producerName ?? t('block.thisProducer');
  const dates = bookingDates(booking, lang, t);
  const place = bookingPlace(booking, lang);
  const projectLine = [booking.role?.projectTitle, booking.producer?.companyName]
    .filter(Boolean)
    .join(' · ');

  return (
    <FormSheet
      visible={visible}
      title={t('acceptOffer.title')}
      cancelLabel={t('acceptOffer.notYet')}
      onCancel={onCancel}
      busy={busy}
      gap={5}
      footer={
        <Button
          label={t('offerCard.accept')}
          size="lg"
          fullWidth
          loading={busy}
          disabled={busy}
          onPress={onAccept}
        />
      }
    >
      {/* The terms, said once: the role leads, then label/value facts. */}
      <ListGroup>
        {booking.role ? (
          <ListRow title={booking.role.title} subtitle={projectLine || undefined} />
        ) : null}
        {dates ? <ListRow kind="fact" title={t('offerCard.datesLabel')} value={dates} /> : null}
        <ListRow kind="fact" title={t('offerCard.feeLabel')} value={bookingFee(booking, lang, t)} />
        {place ? <ListRow kind="fact" title={t('offerCard.whereLabel')} value={place} /> : null}
      </ListGroup>

      {/* The server's schedule check: the clash with its item and dates, or a
          one-line "nothing clashes", or that it could not check. */}
      {booking.conflict != null || scheduleChecked ? (
        <ConflictNotice conflict={booking.conflict} showClear />
      ) : null}

      <ListGroup header={t('acceptOffer.whenHeader')}>
        <ListRow kind="fact" title={t('acceptOffer.producerTold', { producer: isolate(producer) })} />
        <ListRow kind="fact" title={t('acceptOffer.contactUnlocks', { producer: isolate(producer) })} />
        <ListRow kind="fact" title={t('acceptOffer.addressUnlocks')} />
        <ListRow kind="fact" title={t('acceptOffer.othersStayOpen')} />
      </ListGroup>
    </FormSheet>
  );
}
