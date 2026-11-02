import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Button, Chip, Input, Stack, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { color, radius, space } from '@/src/design/tokens';
import { EgyptGovernorates, type EgyptGovernorate } from '@/src/shared/taxonomy/egypt';
import {
  GenderValues,
  TalentCategoryValues,
  type Gender,
  type TalentCategory,
} from '@/src/shared/enums';
import { governorateLabel } from '@/src/lib/location-labels';

// =============================================================================
// TalentSearchFilterSheet — modal filter UI for the Discover screen.
// -----------------------------------------------------------------------------
// Standard bottom-sheet chrome (the Airbnb/LinkedIn filter pattern):
//   - scrim tap or ✕ dismisses without applying
//   - grabber handle + top-rounded sheet
//   - header: ✕ / centered title / Reset
//   - scrollable filter sections
//   - sticky footer with a single full-width "Show results" CTA
// Local draft state re-syncs from `initial` every time the sheet opens, so
// chips removed on the Discover screen are reflected on reopen.
//
// Filters in v1: category, gender, governorate, age range, open-to-travel.
// Skills/dialects + saved searches deferred.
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
  const theme = useTheme();
  const [filters, setFilters] = useState<TalentSearchFilters>(initial);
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
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        {/* Scrim — tapping outside the sheet dismisses without applying. */}
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: color.scrim.strong }]}
          onPress={onCancel}
          accessibilityRole="button"
          accessibilityLabel={t('discover.filters.closeA11y', {
            defaultValue: 'Close filters',
          })}
        />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View
            style={{
              backgroundColor: theme.surface,
              borderTopLeftRadius: radius.lg,
              borderTopRightRadius: radius.lg,
              maxHeight: '88%',
              paddingBottom: Platform.OS === 'ios' ? space[8] : space[5],
            }}
          >
            {/* Grabber */}
            <View style={{ alignItems: 'center', paddingTop: space[2] }}>
              <View
                style={{
                  width: 36,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: theme.border,
                }}
              />
            </View>

            {/* Header: ✕ / title / Reset */}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                paddingHorizontal: space[5],
                paddingTop: space[3],
                paddingBottom: space[3],
              }}
            >
              <Pressable
                onPress={onCancel}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={t('discover.filters.closeA11y', {
                  defaultValue: 'Close filters',
                })}
                style={{ width: 56, alignItems: 'flex-start' }}
              >
                <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                  <Path
                    d="M6 6 L18 18 M18 6 L6 18"
                    stroke={theme.text.secondary}
                    strokeWidth={2}
                    strokeLinecap="round"
                  />
                </Svg>
              </Pressable>
              <Text
                variant="h3"
                tone="primary"
                weight="600"
                align="center"
                style={{ flex: 1 }}
              >
                {t('discover.filters.title', { defaultValue: 'Filters' })}
              </Text>
              <Pressable
                onPress={handleReset}
                hitSlop={10}
                disabled={draftCount === 0}
                accessibilityRole="button"
                style={{ width: 56, alignItems: 'flex-end', opacity: draftCount === 0 ? 0.4 : 1 }}
              >
                <Text variant="caption" tone="accent" weight="600">
                  {t('discover.filters.reset', { defaultValue: 'Reset' })}
                </Text>
              </Pressable>
            </View>

            <View
              style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.border }}
            />

            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{
                paddingHorizontal: space[5],
                paddingTop: space[4],
                paddingBottom: space[4],
              }}
            >
              <Stack gap={5}>
                <FilterSection
                  label={t('discover.filters.category', { defaultValue: 'Category' })}
                >
                  {TalentCategoryValues.map((c) => (
                    <Chip
                      key={c}
                      label={t(`projects.role.categoryOptions.${c}`, { defaultValue: c })}
                      selected={filters.category === c}
                      size="sm"
                      onPress={() =>
                        setFilters((p) => ({
                          ...p,
                          category: p.category === c ? undefined : c,
                        }))
                      }
                    />
                  ))}
                </FilterSection>

                <FilterSection
                  label={t('discover.filters.gender', { defaultValue: 'Gender' })}
                >
                  {GenderValues.map((g) => (
                    <Chip
                      key={g}
                      label={t(`projects.role.genderOptions.${g}`, { defaultValue: g })}
                      selected={filters.gender === g}
                      size="sm"
                      onPress={() =>
                        setFilters((p) => ({
                          ...p,
                          gender: p.gender === g ? undefined : g,
                        }))
                      }
                    />
                  ))}
                </FilterSection>

                <FilterSection
                  label={t('discover.filters.governorate', {
                    defaultValue: 'Governorate',
                  })}
                >
                  {EgyptGovernorates.map((g) => (
                    <Chip
                      key={g}
                      label={governorateLabel(g, lang)}
                      selected={filters.governorate === g}
                      size="sm"
                      onPress={() =>
                        setFilters((p) => ({
                          ...p,
                          governorate: p.governorate === g ? undefined : g,
                        }))
                      }
                    />
                  ))}
                </FilterSection>

                <Stack gap={2}>
                  <SectionLabel
                    label={t('discover.filters.age', { defaultValue: 'Age range' })}
                  />
                  <View style={{ flexDirection: 'row', gap: space[3] }}>
                    <View style={{ flex: 1 }}>
                      <Input
                        label={t('discover.filters.ageMin', { defaultValue: 'Min' })}
                        value={ageMinStr}
                        onChangeText={(v) => setAgeMinStr(v.replace(/[^0-9]/g, ''))}
                        keyboardType="number-pad"
                        placeholder="13"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Input
                        label={t('discover.filters.ageMax', { defaultValue: 'Max' })}
                        value={ageMaxStr}
                        onChangeText={(v) => setAgeMaxStr(v.replace(/[^0-9]/g, ''))}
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

                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: space[3],
                  }}
                >
                  <Stack gap={1} style={{ flex: 1 }}>
                    <Text variant="body" tone="primary" weight="600">
                      {t('discover.filters.openToTravel', {
                        defaultValue: 'Open to travel',
                      })}
                    </Text>
                    <Text variant="caption" tone="secondary">
                      {t('discover.filters.openToTravelHint', {
                        defaultValue: 'Only talents willing to travel for shoots.',
                      })}
                    </Text>
                  </Stack>
                  <Switch
                    value={filters.openToTravel === true}
                    onValueChange={(v) =>
                      setFilters((p) => ({
                        ...p,
                        openToTravel: v ? true : undefined,
                      }))
                    }
                    trackColor={{ false: theme.border, true: theme.accent }}
                  />
                </View>
              </Stack>
            </ScrollView>

            {/* Sticky footer */}
            <View
              style={{
                paddingHorizontal: space[5],
                paddingTop: space[3],
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: theme.border,
              }}
            >
              <Button
                label={
                  draftCount > 0
                    ? `${t('discover.filters.showResults', {
                        defaultValue: 'Show results',
                      })} · ${draftCount}`
                    : t('discover.filters.showResults', {
                        defaultValue: 'Show results',
                      })
                }
                variant="primary"
                size="lg"
                fullWidth
                disabled={ageRangeInvalid}
                onPress={handleApply}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

// =============================================================================
// Section helpers — uppercase micro-label + wrapping chip row, matching the
// section-header treatment used across the app's forms.
// =============================================================================

function SectionLabel({ label }: { label: string }) {
  return (
    <Text
      variant="caption"
      tone="tertiary"
      weight="600"
      style={{ letterSpacing: 0.6 }}
    >
      {label.toUpperCase()}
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
    <Stack gap={2}>
      <SectionLabel label={label} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
        {children}
      </View>
    </Stack>
  );
}
