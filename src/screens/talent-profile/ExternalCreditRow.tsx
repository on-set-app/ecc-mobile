import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';

import { ListRow } from '@/src/design/components';
import { toLocaleChoice } from '@/src/i18n/direction';
import { creditFormatLabel } from '@/src/lib/credit-format';
import { isDesignValue } from '@/src/lib/design-fields';
import type { ExternalCreditView } from '@/src/shared/dto/talent';
import { useProjectTypes } from '@/src/store/project-types';

import { designValueLabel } from './profile-words';

// =============================================================================
// ExternalCreditRow — one self-added "External work" credit (ON-SET Phase 4
// §1.8). It reads "Self-reported" at the trailing end, and the list it sits
// in carries one footnote, so producers tell it from booked ON-SET work in
// words, not colour (P-07 / P-09). An https link opens externally.
// B9: the credit's format (its project type) and billing lead the line, as
// the design's "Short film · Supporting role · 2026", when given.
// =============================================================================

const HTTPS_PREFIX = 'https://';

export function ExternalCreditRow({ credit }: { readonly credit: ExternalCreditView }) {
  const { t, i18n } = useTranslation();
  const lang = toLocaleChoice(i18n.language);
  const { index } = useProjectTypes();
  // https-only guard — anything else is dropped silently (server validates
  // on write; this is defense in depth on the render side).
  const url = credit.url !== null && credit.url.startsWith(HTTPS_PREFIX) ? credit.url : null;
  const format = creditFormatLabel(credit.projectTypeKey, index, lang);
  const billing = isDesignValue('creditBilling', credit.billing) ? designValueLabel(t, 'creditBilling', credit.billing as string) : null;
  const subtitle = [format, billing, credit.year !== null ? String(credit.year) : null, credit.client, credit.note]
    .filter(Boolean)
    .join(' · ');
  return (
    <ListRow
      title={credit.title}
      subtitle={subtitle.length > 0 ? subtitle : undefined}
      value={t('profile.external.selfReported')}
      onPress={url !== null ? () => void Linking.openURL(url).catch(() => undefined) : undefined}
    />
  );
}
