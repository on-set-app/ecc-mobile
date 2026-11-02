import {
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Button, Chip, Stack, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { color, radius, space } from '@/src/design/tokens';
import {
  RoleGenderValues,
  RolePayStatusValues,
  ProjectTypeValues,
  TalentCategoryValues,
  type Gender,
  type PayStatus,
  type ProjectType,
  type TalentCategory,
} from '@/src/shared/enums';
import { EgyptGovernorates, type EgyptGovernorate } from '@/src/shared/taxonomy/egypt';
import { governorateLabel } from '@/src/lib/location-labels';

// =============================================================================
// RoleFilterSheet (ON-SET Phase 7) — filters for the talent's Search tab.
// -----------------------------------------------------------------------------
// Deliberately the same bottom-sheet chrome as TalentSearchFilterSheet (the
// producer's talent filters): scrim dismiss, grabber, ✕ / title / Reset
// header, scrolling sections, sticky "Show results · N" footer. Two filter
// surfaces in one app that behave differently is a worse cost than the
// duplication — and the two sheets filter genuinely different domains
// (roles vs people), so a shared abstraction would be parameterised into
// meaninglessness.
//
// A note on `payStatus` being here at all: filtering for paid work is the
// TALENT's preference, applied after ranking. It is the opposite of the
// platform ordering the feed by pay, which it never does — see
// shared/matching/role-match.ts.
// =============================================================================

export interface RoleFilters {
  category?: TalentCategory;
  gender?: Gender;
  governorate?: EgyptGovernorate;
  payStatus?: PayStatus;
  projectType?: ProjectType;
}

interface Props {
  visible: boolean;
  initial: RoleFilters;
  onApply: (filters: RoleFilters) => void;
  onCancel: () => void;
}

export function RoleFilterSheet({ visible, initial, onApply, onCancel }: Props) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme();
  const [filters, setFilters] = useState<RoleFilters>(initial);

  // Re-seed the draft each time the sheet opens. The Modal stays mounted
  // across open/close, so without this the draft drifts from the chips the
  // user cleared on the feed behind it.
  // Adjusted during render on the closed→open edge (React's "storing
  // information from previous renders" pattern), not in an effect.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setFilters(initial);
  }

  const draftCount = Object.values(filters).filter((v) => v !== undefined).length;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: color.scrim.strong }]}
          onPress={onCancel}
          accessibilityRole="button"
          accessibilityLabel={t('search.filters.closeA11y')}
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
                accessibilityLabel={t('search.filters.closeA11y')}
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
                {t('search.filters.title')}
              </Text>
              <Pressable
                onPress={() => setFilters({})}
                hitSlop={10}
                disabled={draftCount === 0}
                accessibilityRole="button"
                style={{
                  width: 56,
                  alignItems: 'flex-end',
                  opacity: draftCount === 0 ? 0.4 : 1,
                }}
              >
                <Text variant="caption" tone="accent" weight="600">
                  {t('search.filters.reset')}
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
                <FilterSection label={t('search.filters.category')}>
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

                <FilterSection label={t('search.filters.projectType')}>
                  {ProjectTypeValues.map((pt) => (
                    <Chip
                      key={pt}
                      label={t(`projects.types.${pt}`, { defaultValue: pt })}
                      selected={filters.projectType === pt}
                      size="sm"
                      onPress={() =>
                        setFilters((p) => ({
                          ...p,
                          projectType: p.projectType === pt ? undefined : pt,
                        }))
                      }
                    />
                  ))}
                </FilterSection>

                <FilterSection label={t('search.filters.pay')}>
                  {RolePayStatusValues.map((ps) => (
                    <Chip
                      key={ps}
                      label={t(`projects.role.payStatus.${ps}`, { defaultValue: ps })}
                      selected={filters.payStatus === ps}
                      size="sm"
                      onPress={() =>
                        setFilters((p) => ({
                          ...p,
                          payStatus: p.payStatus === ps ? undefined : ps,
                        }))
                      }
                    />
                  ))}
                </FilterSection>

                <FilterSection label={t('search.filters.gender')}>
                  {RoleGenderValues.map((g) => (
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

                <FilterSection label={t('search.filters.governorate')}>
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
              </Stack>
            </ScrollView>

            <View
              style={{
                paddingHorizontal: space[5],
                paddingTop: space[3],
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: theme.border,
              }}
            >
              {/* Q2.8 (T-15): this used to read "Show results · 3", where 3
                  was the number of SELECTED FILTERS — and here led to zero
                  results. There is no count endpoint to ask for the real
                  number before applying, so the button names what it
                  actually knows. */}
              <Button
                label={
                  draftCount > 0
                    ? t('search.filters.applyFilters', { count: draftCount })
                    : t('search.filters.showResults')
                }
                variant="primary"
                size="lg"
                fullWidth
                onPress={() => onApply(filters)}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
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
      <Text
        variant="caption"
        tone="tertiary"
        weight="600"
        style={{ letterSpacing: 0.6 }}
      >
        {label.toUpperCase()}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
        {children}
      </View>
    </Stack>
  );
}
