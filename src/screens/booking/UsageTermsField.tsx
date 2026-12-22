import { useTranslation } from 'react-i18next';

import { Input, Stack, Text } from '@/src/design/components';
import { USAGE_TERMS_ISSUE_COPY, type UsageTermsIssue } from '@/src/lib/offer-extras';
import { USAGE_TERMS_MAX_LENGTH } from '@/src/shared/dto/booking';

// =============================================================================
// UsageTermsField — the optional Usage rights on a Send offer sheet (B8).
// -----------------------------------------------------------------------------
// One field for both sheets that send an offer (the applicant screen and the
// thread), so the two cannot drift: the label, the hint, the 1000 cap with
// its counter under the box, and the issue under the field. The sheet owns
// the value and judges the issue (`usageTermsIssue`, or the server's refusal
// until the field is edited), because Send offer waits on it.
// =============================================================================

export function UsageTermsField({
  value,
  onChangeText,
  issue,
  disabled,
}: {
  value: string;
  onChangeText: (text: string) => void;
  issue: UsageTermsIssue | null;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  return (
    <Stack gap={1}>
      <Input
        label={t('applications.producer.offerUsageLabel')}
        value={value}
        onChangeText={onChangeText}
        placeholder={t('applications.producer.offerUsagePlaceholder')}
        error={issue ? t(USAGE_TERMS_ISSUE_COPY[issue], { max: USAGE_TERMS_MAX_LENGTH }) : undefined}
        maxLength={USAGE_TERMS_MAX_LENGTH}
        multiline
        numberOfLines={3}
        editable={!disabled}
      />
      <Text variant="footnote" tone="secondary" align="end" tabular>
        {`${value.length} / ${USAGE_TERMS_MAX_LENGTH}`}
      </Text>
    </Stack>
  );
}
