import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';

import { ListGroup, ListRow } from '@/src/design/components';
import type { ExternalCreditView } from '@/src/shared/dto/talent';

// =============================================================================
// ExternalCreditsSection — self-added "External work" credits (ON-SET
// Phase 4 §1.8), as inset list rows. They render under the ON-SET credits
// with "Self-reported" trailing on each row and one footnote under the
// group, so producers can tell them apart from booked work in words, not
// colour (P-07 / P-09 acceptance). The https url, re-guarded here, opens
// externally.
// =============================================================================

const HTTPS_PREFIX = 'https://';

export function ExternalCreditsSection({
  credits,
}: {
  readonly credits: ExternalCreditView[];
}) {
  const { t } = useTranslation();

  if (credits.length === 0) return null;

  return (
    <ListGroup header={t('profile.external.title')} footer={t('profile.external.footer')}>
      {credits.map((credit) => {
        // https-only guard — anything else is dropped silently (server
        // validates on write; this is defense in depth on the render side).
        const url = credit.url !== null && credit.url.startsWith(HTTPS_PREFIX) ? credit.url : null;
        const subtitle = [
          credit.year !== null ? String(credit.year) : null,
          credit.client,
          credit.note,
        ]
          .filter(Boolean)
          .join(' · ');
        return (
          <ListRow
            key={credit.id}
            title={credit.title}
            subtitle={subtitle.length > 0 ? subtitle : undefined}
            value={t('profile.external.selfReported')}
            onPress={
              url !== null ? () => void Linking.openURL(url).catch(() => undefined) : undefined
            }
          />
        );
      })}
    </ListGroup>
  );
}
