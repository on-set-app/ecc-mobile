import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Chip, FieldError, Stack, Text } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { toLocaleChoice } from '@/src/i18n/direction';
import { pickOrClear } from '@/src/lib/design-fields';
import {
  localizedLabel,
  pickerShowsGroupTitles,
  projectTypePickerSections,
} from '@/src/lib/project-types';
import { designValueLabel } from '@/src/screens/talent-profile/profile-words';
import { CreditBillingValues, type CreditBilling } from '@/src/shared/enums';
import { useProjectTypes } from '@/src/store/project-types';

import { FieldLabel } from './EditSection';

// =============================================================================
// A self-added credit's format and billing (UX phase B9), inside the add
// form of External work. Both optional: tap a chosen chip again to clear it,
// and a credit sent without them carries neither key. The format is a type
// of the live project type list (archived ones left out); with no list
// (an older server) the format is not offered at all.
// =============================================================================

export interface CreditFormatValue {
  readonly projectTypeKey: string | null;
  readonly billing: CreditBilling | null;
}

export function CreditFormatFields({
  value,
  onChange,
  exclude,
  formatError,
}: {
  readonly value: CreditFormatValue;
  readonly onChange: (next: CreditFormatValue) => void;
  /** Keys the server refused (PROJECT_TYPE_INVALID); no longer offered. */
  readonly exclude: ReadonlySet<string>;
  readonly formatError?: string;
}) {
  const { t, i18n } = useTranslation();
  const lang = toLocaleChoice(i18n.language);
  const { taxonomy, support } = useProjectTypes({ refreshIfStale: true });
  const sections = support === 'supported' ? projectTypePickerSections(taxonomy, { exclude }) : [];
  const titled = pickerShowsGroupTitles(sections);

  return (
    <Stack gap={4}>
      {sections.length > 0 ? (
        <Stack gap={2}>
          <FieldLabel>{t('profileFields.credit.format')}</FieldLabel>
          {sections.map((section) => (
            <Stack key={section.slug} gap={2}>
              {titled ? (
                <Text variant="footnote" tone="tertiary">
                  {localizedLabel(section.name, lang)}
                </Text>
              ) : null}
              <View style={styles.chips} accessibilityRole="list">
                {section.types.map((type) => (
                  <Chip
                    key={type.key}
                    label={localizedLabel(type.label, lang)}
                    selected={value.projectTypeKey === type.key}
                    onPress={() => onChange({ ...value, projectTypeKey: pickOrClear(value.projectTypeKey, type.key) })}
                  />
                ))}
              </View>
            </Stack>
          ))}
          {formatError ? <FieldError message={formatError} /> : null}
        </Stack>
      ) : null}
      <Stack gap={2}>
        <FieldLabel>{t('profileFields.credit.billing')}</FieldLabel>
        <View style={styles.chips} accessibilityRole="list">
          {CreditBillingValues.map((billing) => (
            <Chip
              key={billing}
              label={designValueLabel(t, 'creditBilling', billing)}
              selected={value.billing === billing}
              onPress={() => onChange({ ...value, billing: pickOrClear(value.billing, billing) })}
            />
          ))}
        </View>
      </Stack>
    </Stack>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
});
