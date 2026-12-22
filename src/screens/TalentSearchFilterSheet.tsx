import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Switch, View } from 'react-native';

import { Button, Chip, Disclosure, Input, ListRow, Stack, Text } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { EgyptGovernorates, type EgyptGovernorate } from '@/src/shared/taxonomy/egypt';
import {
  GenderValues,
  type Gender,
  type TalentCategory,
} from '@/src/shared/enums';
import { governorateLabel } from '@/src/lib/location-labels';
import { numericInput } from '@/src/lib/numeric-input';
import {
  displayTalentCategory,
  offeredCategories,
  talentCategoryLabel,
  toggleCategoryFilter,
} from '@/src/lib/talent-types';
import { FormSheet } from '@/src/screens/casting/FormSheet';

// =============================================================================
// TalentSearchFilterSheet — modal filter UI for the Discover screen.
// -----------------------------------------------------------------------------
// A form sheet (R-21): Cancel leading dismisses without applying. The
// design's order: City (governorate), Talent type, Playing age, then
// "Appearance & availability" as a disclosure (gender, open to travel); the
// footer holds "Apply filters" (gold) and "Clear filters".
// Local draft state re-syncs from `initial` every time the sheet opens, so
// chips removed on the Discover screen are reflected on reopen.
//
// Filters today: talent type, gender, age range, governorate and open to
// travel. Skills and dialects are deferred.
// =============================================================================

export interface TalentSearchFilters {
  category?: TalentCategory;
  gender?: Gender;
  governorate?: EgyptGovernorate;
  ageMin?: number;
  ageMax?: number;
  openToTravel?: boolean;
}

interface Props {
  visible: boolean;
  initial: TalentSearchFilters;
  onApply: (filters: TalentSearchFilters) => void;
  onCancel: () => void;
}

function ageText(age: number | undefined): string {
  return age !== undefined ? String(age) : '';
}

export function TalentSearchFilterSheet({ visible, initial, onApply, onCancel }: Props) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const [filters, setFilters] = useState<TalentSearchFilters>(initial);
  // The design's 5 (TALENT_CATEGORY_CHOICES). A filter applied before shows
  // as the chip it folds into, and the search sends that chip's value
  // (talentCategoryFilterValue): Model as MODEL, which matches every
  // modeling type. No old-server fallback here: only a talent's own
  // profile says which server this is.
  const categoryOptions = offeredCategories('unknown', initial.category ? [initial.category] : []);
  const [ageMinStr, setAgeMinStr] = useState(() => ageText(initial.ageMin));
  const [ageMaxStr, setAgeMaxStr] = useState(() => ageText(initial.ageMax));

  // Re-seed the draft from the applied filters each time the sheet opens —
  // the Modal stays mounted across open/close, so without this the draft
  // drifts from chips the user removed on the Discover screen. Adjusted
  // during render on the closed→open edge (React's "storing information
  // from previous renders" pattern), not in an effect.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setFilters(initial);
      setAgeMinStr(ageText(initial.ageMin));
      setAgeMaxStr(ageText(initial.ageMax));
    }
  }

  const ageMin = ageMinStr.trim() === '' ? undefined : Number.parseInt(ageMinStr, 10);
  const ageMax = ageMaxStr.trim() === '' ? undefined : Number.parseInt(ageMaxStr, 10);
  const ageRangeInvalid =
    ageMin !== undefined &&
    ageMax !== undefined &&
    Number.isFinite(ageMin) &&
    Number.isFinite(ageMax) &&
    ageMin > ageMax;

  const draftCount = [
    filters.category,
    filters.gender,
    filters.governorate,
    ageMin,
    ageMax,
    filters.openToTravel,
  ].filter((v) => v !== undefined).length;

  const handleApply = () => {
    onApply({
      ...filters,
      ageMin: Number.isFinite(ageMin) ? ageMin : undefined,
      ageMax: Number.isFinite(ageMax) ? ageMax : undefined,
    });
  };

  const handleReset = () => {
    setFilters({});
    setAgeMinStr('');
    setAgeMaxStr('');
  };

  return (
    <FormSheet
      visible={visible}
      title={t('discover.filters.sheetTitle')}
      onCancel={onCancel}
      scrimLabel={t('discover.filters.closeA11y', { defaultValue: 'Close filters' })}
      footer={
        <Stack gap={2}>
          <Button
            label={t('discover.filters.apply')}
            variant="primary"
            size="lg"
            fullWidth
            disabled={ageRangeInvalid}
            onPress={handleApply}
          />
          <Button
            label={t('discover.filters.resetAll')}
            variant="ghost"
            size="md"
            fullWidth
            disabled={draftCount === 0}
            onPress={handleReset}
          />
        </Stack>
      }
    >
      <FilterSection label={t('discover.filters.governorate')}>
        {EgyptGovernorates.map((g) => (
          <Chip
            key={g}
            label={governorateLabel(g, lang)}
            selected={filters.governorate === g}
            onPress={() =>
              setFilters((p) => ({
                ...p,
                governorate: p.governorate === g ? undefined : g,
              }))
            }
          />
        ))}
      </FilterSection>

      <FilterSection label={t('discover.filters.category')}>
        {categoryOptions.map((c) => (
          <Chip
            key={c}
            label={talentCategoryLabel(t, c)}
            selected={filters.category !== undefined && displayTalentCategory(filters.category) === c}
            onPress={() =>
              setFilters((p) => ({
                ...p,
                category: toggleCategoryFilter(p.category, c),
              }))
            }
          />
        ))}
      </FilterSection>

      <Stack gap={3}>
        <FilterLabel label={t('discover.filters.age')} />
        <View style={{ flexDirection: 'row', gap: space[3] }}>
          <View style={{ flex: 1 }}>
            <Input
              label={t('discover.filters.ageFrom', { defaultValue: 'Age from' })}
              value={ageMinStr}
              onChangeText={(v) => setAgeMinStr(numericInput(v))}
              keyboardType="number-pad"
              placeholder="13"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Input
              label={t('discover.filters.ageTo', { defaultValue: 'to' })}
              value={ageMaxStr}
              onChangeText={(v) => setAgeMaxStr(numericInput(v))}
              keyboardType="number-pad"
              placeholder="99"
              error={
                ageRangeInvalid
                  ? t('discover.filters.ageRangeInvalid', {
                      defaultValue: 'Max must be ≥ Min',
                    })
                  : undefined
              }
            />
          </View>
        </View>
      </Stack>

      {/* The design's "Appearance & availability", closed until opened. */}
      <Disclosure title={t('discover.filters.appearance')}>
        <View style={{ paddingHorizontal: space[4], paddingBottom: space[3] }}>
          <FilterSection label={t('discover.filters.gender')}>
            {GenderValues.map((g) => (
              <Chip
                key={g}
                label={t(`projects.role.genderOptions.${g}`, { defaultValue: g })}
                selected={filters.gender === g}
                onPress={() =>
                  setFilters((p) => ({
                    ...p,
                    gender: p.gender === g ? undefined : g,
                  }))
                }
              />
            ))}
          </FilterSection>
        </View>
        <ListRow
          kind="fact"
          title={t('discover.filters.openToTravel', { defaultValue: 'Open to travel' })}
          subtitle={t('discover.filters.openToTravelHint')}
          trailing={
            <Switch
              value={filters.openToTravel === true}
              onValueChange={(v) =>
                setFilters((p) => ({
                  ...p,
                  openToTravel: v ? true : undefined,
                }))
              }
              accessibilityLabel={t('discover.filters.openToTravel', {
                defaultValue: 'Open to travel',
              })}
            />
          }
        />
      </Disclosure>

      {/* Look and level criteria (eyes, hair, build, sizes, experience
          level) join the disclosure once talent profiles and the search
          endpoint carry them; each is one more key on TalentSearchFilters. */}
    </FormSheet>
  );
}

// =============================================================================
// FilterSection — a group label (sentence case) over a wrapping chip row.
// =============================================================================

function FilterLabel({ label }: { label: string }) {
  return (
    <Text variant="headline" accessibilityRole="header">
      {label}
    </Text>
  );
}

function FilterSection({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <Stack gap={3}>
      <FilterLabel label={label} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space[2], rowGap: space[3] }}>
        {children}
      </View>
    </Stack>
  );
}
