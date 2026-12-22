import {
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, Chip, FormSheet, Stack, Text } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import {
  RoleGenderValues,
  RolePayStatusValues,
  type DiscoverSort,
  type Gender,
  type PayStatus,
  type ProjectType,
  type TalentCategory,
} from '@/src/shared/enums';
import { EgyptGovernorates, type EgyptGovernorate } from '@/src/shared/taxonomy/egypt';
import { governorateLabel } from '@/src/lib/location-labels';
import {
  displayTalentCategory,
  offeredCategories,
  talentCategoryLabel,
  toggleCategoryFilter,
} from '@/src/lib/talent-types';
import { withProjectTypeFilter } from '@/src/lib/project-types';
import { useTalentTypesServer } from '@/src/store/talent-types';

import { ProjectTypeFilterSection } from './ProjectTypeFilterSection';

// =============================================================================
// RoleFilterSheet — "Filter roles", the Roles tab's filter sheet: the
// shared form sheet (grabber, Cancel leading, "Apply filters" trailing),
// the feed's order first (Sort: Best match / Newest, which the Roles screen
// no longer shows as chips, so it keeps only the design's controls), then
// chip sections for governorate, type, pay, project type and gender, and
// "Clear filters" as a quiet text action at the end. There is no count
// endpoint, so the verb does not promise a number it cannot know.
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
  /** An old server (§3.5). */
  projectType?: ProjectType;
  /** Round 4 set 3: one type from the list, or any type in a group. */
  projectTypeKey?: string;
  projectTypeGroup?: string;
}

/** The feed's orders, in the order the Sort section lists them. */
const SORTS: readonly { value: DiscoverSort; key: string }[] = [
  { value: 'MATCH', key: 'search.sort.match' },
  { value: 'NEWEST', key: 'search.sort.newest' },
];

interface Props {
  visible: boolean;
  initial: RoleFilters;
  initialSort: DiscoverSort;
  onApply: (filters: RoleFilters, sort: DiscoverSort) => void;
  onCancel: () => void;
}

export function RoleFilterSheet({ visible, initial, initialSort, onApply, onCancel }: Props) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const [filters, setFilters] = useState<RoleFilters>(initial);
  const [sort, setSort] = useState<DiscoverSort>(initialSort);
  // The design's 5 (TALENT_CATEGORY_CHOICES; on a server known to be
  // pre-set-3, the ones it knows). A filter applied before shows as the
  // chip it folds into (Fashion as Model, Extra as Actor), and the search
  // sends that chip's value (talentCategoryFilterValue).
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
    if (visible) {
      setFilters(initial);
      setSort(initialSort);
    }
  }

  const draftCount = Object.values(filters).filter((v) => v !== undefined).length;

  return (
    <FormSheet
      visible={visible}
      title={t('search.filters.sheetTitle')}
      onCancel={onCancel}
      scrimLabel={t('search.filters.closeA11y')}
      verb={{ label: t('search.filters.apply'), onPress: () => onApply(filters, sort) }}
    >
      {/* The order of the feed: one of two, always one picked. */}
      <FilterSection label={t('search.filters.sort')}>
        {SORTS.map((option) => (
          <Chip
            key={option.value}
            label={t(option.key)}
            selected={sort === option.value}
            size="sm"
            onPress={() => setSort(option.value)}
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

      <FilterSection label={t('search.filters.category')}>
        {categoryOptions.map((c) => (
          <Chip
            key={c}
            label={talentCategoryLabel(t, c)}
            selected={filters.category !== undefined && displayTalentCategory(filters.category) === c}
            size="sm"
            onPress={() =>
              setFilters((p) => ({
                ...p,
                category: toggleCategoryFilter(p.category, c),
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

      {/* TODO(profile values): eyes, hair, build, size and levels go here. */}

      {/* Clearing is a quiet text action at the end: the bar holds only
          Cancel and the verb. */}
      <View style={{ alignItems: 'center' }}>
        <Button
          label={t('search.filters.resetAll')}
          variant="ghost"
          size="sm"
          disabled={draftCount === 0}
          onPress={() => setFilters({})}
        />
      </View>
    </FormSheet>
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
