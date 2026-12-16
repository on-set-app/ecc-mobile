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
  useWindowDimensions,
  View,
} from 'react-native';

import { Button, Chip, HeaderTextButton, Stack, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import {
  RoleGenderValues,
  RolePayStatusValues,
  type Gender,
  type PayStatus,
  type ProjectType,
  type TalentCategory,
} from '@/src/shared/enums';
import { EgyptGovernorates, type EgyptGovernorate } from '@/src/shared/taxonomy/egypt';
import { governorateLabel } from '@/src/lib/location-labels';
import { offeredCategories } from '@/src/lib/talent-types';
import { withProjectTypeFilter } from '@/src/lib/project-types';
import { useTalentTypesServer } from '@/src/store/talent-types';

import { ProjectTypeFilterSection } from './ProjectTypeFilterSection';

// =============================================================================
// RoleFilterSheet (ON-SET Phase 7) — filters for the talent's Search tab.
// -----------------------------------------------------------------------------
// A form sheet (T-03): grabber, Cancel leading, "Show" trailing in the
// header, headline section titles over tappable chips, and Reset as a quiet
// text action at the end. There is no count endpoint, so the verb does not
// promise a number it cannot know.
//
// A note on `payStatus` being here at all: filtering for paid work is the
// TALENT's preference, applied after ranking. It is the opposite of the
// platform ordering the feed by pay, which it never does — see
// shared/matching/role-match.ts.
// =============================================================================

const SHEET_MAX_HEIGHT_RATIO = 0.88;

export interface RoleFilters {
  category?: TalentCategory;
  gender?: Gender;
  governorate?: EgyptGovernorate;
  payStatus?: PayStatus;
  /** An old server, or an old saved search (§3.5). */
  projectType?: ProjectType;
  /** Round 4 set 3: one type from the list, or any type in a group. */
  projectTypeKey?: string;
  projectTypeGroup?: string;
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
  const { height: windowHeight } = useWindowDimensions();
  const [filters, setFilters] = useState<RoleFilters>(initial);
  // Round 4 set 3 (B1): the nine types (the old five on a server known to
  // be pre-set-3, once Today or Edit profile has read the talent's own
  // profile; before that, the nine); a MODEL filter already applied stays listed, labelled
  // "Modeling (any type)", but is never offered for a new pick.
  const typesServer = useTalentTypesServer();
  const categoryOptions = offeredCategories(typesServer, initial.category ? [initial.category] : []);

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
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.scrimSheet }]}
          onPress={onCancel}
          accessibilityRole="button"
          accessibilityLabel={t('search.filters.closeA11y')}
        />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View
            style={{
              backgroundColor: theme.surface,
              borderTopLeftRadius: radius.xl,
              borderTopRightRadius: radius.xl,
              // A number, not '88%': the sheet's parent has no height on web,
              // so a percentage never resolves and the sheet overflowed.
              maxHeight: Math.round(windowHeight * SHEET_MAX_HEIGHT_RATIO),
              paddingBottom: Platform.OS === 'ios' ? space[8] : space[5],
            }}
          >
            <View style={{ alignItems: 'center', paddingTop: space[2] }}>
              <View
                style={{
                  width: 36,
                  height: 5,
                  borderRadius: radius.pill,
                  backgroundColor: theme.borderControl,
                }}
              />
            </View>

            {/* Form sheet grammar: Cancel leading, the verb trailing. */}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                paddingHorizontal: space[3],
              }}
            >
              <View style={{ flex: 1, alignItems: 'flex-start' }}>
                <HeaderTextButton
                  label={t('common.cancel')}
                  onPress={onCancel}
                />
              </View>
              <Text variant="headline" align="center" accessibilityRole="header">
                {t('search.filters.title')}
              </Text>
              <View style={{ flex: 1, alignItems: 'flex-end' }}>
                <HeaderTextButton
                  label={t('search.filters.show')}
                  prominent
                  onPress={() => onApply(filters)}
                />
              </View>
            </View>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              style={{ flexShrink: 1 }}
              contentContainerStyle={{
                paddingHorizontal: space[4],
                paddingTop: space[2],
                paddingBottom: space[4],
              }}
            >
              <Stack gap={6}>
                <FilterSection label={t('search.filters.category')}>
                  {categoryOptions.map((c) => (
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

                <FilterSection label={t('search.filters.projectType')} stacked>
                  <ProjectTypeFilterSection
                    filters={filters}
                    onPick={(pick) => setFilters((p) => withProjectTypeFilter(p, pick))}
                  />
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

                {/* Reset is a quiet text action at the end, not a header item:
                    the header holds only Cancel and the verb. */}
                <View style={{ alignItems: 'center' }}>
                  <Button
                    label={t('search.filters.resetAll')}
                    variant="ghost"
                    size="sm"
                    disabled={draftCount === 0}
                    onPress={() => setFilters({})}
                  />
                </View>
              </Stack>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

function FilterSection({
  label,
  stacked = false,
  children,
}: {
  label: string;
  /** The children lay themselves out (rows of their own) instead of one wrapping row. */
  stacked?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Stack gap={2}>
      <Text variant="headline" accessibilityRole="header">
        {label}
      </Text>
      {stacked ? (
        children
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>{children}</View>
      )}
    </Stack>
  );
}
