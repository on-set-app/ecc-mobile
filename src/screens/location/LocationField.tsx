import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { DisclosureChevron, ListGroup, ListRow, Text } from '@/src/design/components';
import { Trigger } from '@/src/design/components/DateField';
import { space } from '@/src/design/tokens';
import type { LocationLang } from '@/src/lib/location-labels';
import {
  LOCATION_PICK_MODES,
  formatLocationValue,
  type LocationPickMode,
  type LocationValue,
} from '@/src/lib/location-search';

import { LocationSheet } from './LocationSheet';

// =============================================================================
// LocationField — the row that opens the LocationSheet (round 2, decision 5).
// -----------------------------------------------------------------------------
// Shows the pick on one line, governorate first ("Giza, 6th of October"), a
// placeholder when empty, a chevron because it opens a list, and the error
// under it like every other field. Two looks:
//
//   field (default) — the Input anatomy: label above, an outlined 50 pt
//                     control, helper / error below. For forms.
//   row             — an inset list row, label leading and the value
//                     trailing, for a screen built from list groups (the
//                     project's Dates & location step).
//
//   <LocationField
//     mode={LOCATION_PICK_MODES.CITY}
//     label={t('wizard.location.governorate')}
//     value={place}                      // { governorate, city } | null
//     onChange={setPlace}
//     error={errors.location}
//   />
// =============================================================================

export const LOCATION_FIELD_APPEARANCES = {
  FIELD: 'field',
  ROW: 'row',
} as const satisfies Record<string, string>;

export type LocationFieldAppearance =
  (typeof LOCATION_FIELD_APPEARANCES)[keyof typeof LOCATION_FIELD_APPEARANCES];

export interface LocationFieldProps {
  /** `governorate`: one pick. `city`: governorate, then one of its cities. */
  mode: LocationPickMode;
  label: string;
  /** Null until something is picked. */
  value: LocationValue | null;
  /** Always a complete pick: a governorate, plus a city in city mode. */
  onChange: (value: LocationValue) => void;
  error?: string;
  helper?: string;
  /** Defaults to "Choose a governorate" / "Choose a governorate and city". */
  placeholder?: string;
  /** The sheet's title. Defaults to `label`. */
  sheetTitle?: string;
  disabled?: boolean;
  appearance?: LocationFieldAppearance;
}

export function LocationField({
  mode,
  label,
  value,
  onChange,
  error,
  helper,
  placeholder,
  sheetTitle,
  disabled = false,
  appearance = LOCATION_FIELD_APPEARANCES.FIELD,
}: LocationFieldProps) {
  const { t, i18n } = useTranslation();
  const lang: LocationLang = i18n.language === 'en' ? 'en' : 'ar';
  const [open, setOpen] = useState(false);

  const shown = formatLocationValue(value, lang);
  const emptyText =
    placeholder ??
    (mode === LOCATION_PICK_MODES.CITY
      ? t('locationSheet.placeholderCity')
      : t('locationSheet.placeholderGovernorate'));
  const openSheet = () => setOpen(true);

  return (
    <>
      {appearance === LOCATION_FIELD_APPEARANCES.ROW ? (
        <View style={{ gap: 6 }}>
          <ListGroup>
            <ListRow
              title={label}
              value={shown || emptyText}
              onPress={openSheet}
              disabled={disabled}
              chevron
              // The error under the row is a live region, but a screen reader
              // that lands on the row itself must hear it too.
              accessibilityLabel={[label, shown, error].filter(Boolean).join(', ')}
              accessibilityHint={t('locationSheet.fieldHint')}
            />
          </ListGroup>
          {error ? (
            <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite" style={{ paddingHorizontal: space[4] }}>
              {error}
            </Text>
          ) : helper ? (
            <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[4] }}>
              {helper}
            </Text>
          ) : null}
        </View>
      ) : (
        <Trigger
          label={label}
          value={shown}
          placeholder={emptyText}
          onPress={openSheet}
          disabled={disabled}
          error={error}
          helper={helper}
          glyph={<DisclosureChevron />}
          accessibilityHint={t('locationSheet.fieldHint')}
        />
      )}
      <LocationSheet
        visible={open}
        mode={mode}
        value={value}
        title={sheetTitle ?? label}
        onCancel={() => setOpen(false)}
        onSelect={(next) => {
          setOpen(false);
          onChange(next);
        }}
      />
    </>
  );
}
