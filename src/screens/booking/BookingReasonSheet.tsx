import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Input, Text } from '@/src/design/components';

import { FormSheet } from './FormSheet';

// =============================================================================
// BookingReasonSheet — the optional reason behind a decline (talent) or a
// cancellation (producer). Shared by the chat thread and the booking screen
// so both entry points read the same. The reason reaches the other side as
// their paper trail. It ends something (DESIGN.md, Sheets): the round close
// alone in the bar ("Keep booking" / "Cancel" to screen readers) and the red
// full-width Decline or Cancel booking at the foot, above the keyboard.
// =============================================================================

export type BookingReasonMode = 'decline' | 'cancel' | null;

interface BookingReasonSheetProps {
  mode: BookingReasonMode;
  busy: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}

export function BookingReasonSheet({ mode, busy, onClose, onConfirm }: BookingReasonSheetProps) {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');
  const isCancel = mode === 'cancel';

  // The parent closes the sheet (mode → null) only after a successful
  // request; that is when the reason is cleared (state reset on a prop
  // change, done during render as React recommends — no effect).
  const [prevMode, setPrevMode] = useState(mode);
  if (mode !== prevMode) {
    setPrevMode(mode);
    if (mode === null) setReason('');
  }

  const close = () => {
    setReason('');
    onClose();
  };

  return (
    <FormSheet
      visible={mode !== null}
      title={t(isCancel ? 'bookings.cancelSheetTitle' : 'bookings.declineSheetTitle')}
      cancelLabel={t(isCancel ? 'bookings.keepBooking' : 'common.cancel')}
      onCancel={close}
      busy={busy}
      action={{
        label: t(isCancel ? 'bookings.cancelCta' : 'bookings.declineCta'),
        tone: 'danger',
        // Keep the typed reason until the sheet closes: a failed request
        // leaves the sheet open with the text intact for a retry.
        onPress: () => onConfirm(reason),
      }}
    >
      <Input
        value={reason}
        onChangeText={setReason}
        label={t('bookings.reasonLabel')}
        placeholder={t('bookings.reasonPlaceholder')}
        multiline
        numberOfLines={3}
        editable={!busy}
      />
      <Text variant="footnote" tone="secondary">
        {t(isCancel ? 'bookings.cancelReasonHint' : 'bookings.declineReasonHint')}
      </Text>
    </FormSheet>
  );
}
