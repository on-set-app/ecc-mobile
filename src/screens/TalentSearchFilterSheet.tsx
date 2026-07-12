import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  View,
} from 'react-native';

import {
  Button,
  Chip,
  Input,
  Stack,
  Surface,
  Text,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { EgyptGovernorates } from '@/src/shared/taxonomy/egypt';
import {
  GenderValues,
  TalentCategoryValues,
  type Gender,
  type TalentCategory,
} from '@/src/shared/enums';

// =============================================================================
// TalentSearchFilterSheet — modal filter UI for the Discover screen.
// -----------------------------------------------------------------------------
// Filters in v1: category, gender, governorate, age range, open-to-travel.
// Skills/dialects deferred (need chip pickers + ranking we don't have).
// Saved searches deferred to a follow-up sprint.
// =============================================================================

export interface TalentSearchFilters {
  category?: TalentCategory;
  gender?: Gender;
  governorate?: string;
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

export function TalentSearchFilterSheet({ visible, initial, onApply, onCancel }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [filters, setFilters] = useState<TalentSearchFilters>(initial);
  const [ageMinStr, setAgeMinStr] = useState<string>(
    initial.ageMin !== undefined ? String(initial.ageMin) : '',
  );
  const [ageMaxStr, setAgeMaxStr] = useState<string>(
    initial.ageMax !== undefined ? String(initial.ageMax) : '',
  );

  const ageMin = ageMinStr.trim() === '' ? undefined : Number.parseInt(ageMinStr, 10);
  const ageMax = ageMaxStr.trim() === '' ? undefined : Number.parseInt(ageMaxStr, 10);
  const ageRangeInvalid =
    ageMin !== undefined &&
    ageMax !== undefined &&
    Number.isFinite(ageMin) &&
    Number.isFinite(ageMax) &&
    ageMin > ageMax;

  const handleApply = () => {
    onApply({
      ...filters,
      ageMin: Number.isFinite(ageMin) ? ageMin : undefined,
      ageMax: Number.isFinite(ageMax) ? ageMax : undefined,
    });
  };

  const handleClear = () => {
    setFilters({});
    setAgeMinStr('');
    setAgeMaxStr('');
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onCancel}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(0,0,0,0.4)',
          justifyContent: 'flex-end',
        }}
      >
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Surface padding={5} radiusKey="lg" variant="solid">
            <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 600 }}>
              <Stack gap={4}>
                <Stack gap={1}>
                  <Text variant="h2" tone="primary">
                    {t('discover.filters.title', { defaultValue: 'Filters' })}
                  </Text>
                  <Text variant="body" tone="secondary">
                    {t('discover.filters.subtitle', {
                      defaultValue: 'Narrow your talent pool.',
                    })}
                  </Text>
                </Stack>

                {/* Category */}
                <Stack gap={2}>
                  <Text variant="caption" tone="tertiary" weight="600">
                    {t('discover.filters.category', { defaultValue: 'CATEGORY' }).toUpperCase()}
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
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
                  </View>
                </Stack>

                {/* Gender */}
                <Stack gap={2}>
                  <Text variant="caption" tone="tertiary" weight="600">
                    {t('discover.filters.gender', { defaultValue: 'GENDER' }).toUpperCase()}
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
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
                  </View>
                </Stack>

                {/* Governorate */}
                <Stack gap={2}>
                  <Text variant="caption" tone="tertiary" weight="600">
                    {t('discover.filters.governorate', {
                      defaultValue: 'GOVERNORATE',
                    }).toUpperCase()}
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
                    {EgyptGovernorates.map((g) => (
                      <Chip
                        key={g}
                        label={g}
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
                  </View>
                </Stack>

                {/* Age range */}
                <Stack gap={2}>
                  <Text variant="caption" tone="tertiary" weight="600">
                    {t('discover.filters.age', { defaultValue: 'AGE RANGE' }).toUpperCase()}
                  </Text>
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

                {/* Open to travel */}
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

                {/* Action row */}
                <Stack direction="row" gap={2}>
                  <View style={{ flex: 1 }}>
                    <Button
                      label={t('discover.filters.clear', { defaultValue: 'Clear' })}
                      variant="ghost"
                      size="md"
                      fullWidth
                      onPress={handleClear}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      label={t('discover.filters.apply', { defaultValue: 'Apply' })}
                      variant="primary"
                      size="md"
                      fullWidth
                      disabled={ageRangeInvalid}
                      onPress={handleApply}
                    />
                  </View>
                </Stack>

                <Pressable
                  onPress={onCancel}
                  hitSlop={8}
                  accessibilityRole="button"
                >
                  <Text variant="caption" tone="secondary" align="center">
                    {t('common.cancel', { defaultValue: 'Cancel' })}
                  </Text>
                </Pressable>
              </Stack>
            </ScrollView>
          </Surface>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}
