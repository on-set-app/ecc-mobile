import { useTranslation } from 'react-i18next';

import { ListGroup, ListRow } from '@/src/design/components';
import { formatDayYear } from '@/src/lib/date-format';
import type { ProducerVerificationRow as RowModel } from '@/src/lib/producer-verification';

import { VerificationStateIcon } from './VerificationStateIcon';

// =============================================================================
// The producer's "Verification" row on Me (round 4, A3; set 2).
// -----------------------------------------------------------------------------
// Always there, always opens the status page (/verify-producer). It names the
// current state in words with its icon, and adds one line where there is
// something to know or do:
//   - not submitted → the first project can't go live until verified (accent)
//   - in review     → how long a review takes
//   - approved      → valid until when; "Expires soon" in the last 30 days
//   - rejected      → the reviewer's reason (danger)
//   - expired       → renew so new projects can go live (accent)
// Which line, and the set-1 wording on a server without the verification
// summary, is producerVerificationRow (src/lib/producer-verification).
// =============================================================================

export function ProducerVerificationRow({
  row,
  lang,
  onPress,
}: {
  row: RowModel;
  lang: 'en' | 'ar';
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const { hint } = row;
  const subtitle = !hint
    ? undefined
    : 'text' in hint
      ? hint.text
      : t(hint.key, hint.date ? { date: formatDayYear(hint.date, lang) } : undefined);
  return (
    <ListGroup>
      <ListRow
        title={t('verification.status.title')}
        subtitle={subtitle}
        value={t(row.valueKey)}
        leading={<VerificationStateIcon state={row.state} />}
        tone={row.tone}
        onPress={onPress}
      />
    </ListGroup>
  );
}
