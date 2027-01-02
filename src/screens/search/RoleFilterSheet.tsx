import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import {
  Button,
  Chip,
  FormSheet,
  ListGroup,
  ListRow,
  SearchField,
  Segment,
  Stack,
  Text,
  ToggleSwitch,
} from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { RolePayStatusValues, type DiscoverSort, type TalentCategory } from '@/src/shared/enums';
import { joinList } from '@/src/lib/date-format';
import { governorateLabel } from '@/src/lib/location-labels';
import { EMPTY_ROLE_FILTERS, type RoleFilterState } from '@/src/lib/role-search-filters';
import type { RoleSearchCaps } from '@/src/lib/search-seams';
import { togglePick } from '@/src/lib/talent-search-filters';
import { displayTalentCategory, offeredCategories, talentCategoryLabel } from '@/src/lib/talent-types';
import { withProjectTypeFilter } from '@/src/lib/project-types';
import { useTalentTypesServer } from '@/src/store/talent-types';

import { CityFilterPage } from './CityFilterPage';
import { ProjectTypeFilterSection } from './ProjectTypeFilterSection';

// =============================================================================
// RoleFilterSheet — "Filter roles", the Roles tab's filter sheet, laid out
// like Talent's (the approved search plan): Cancel at the top, then
// "Only roles that fit my profile" first (shown once the server takes
// fitsMe), City (one row that opens the City page inside the sheet, with
// its own search and Back, as Talent's does), Talent type, Pay, Project
// type and the feed's order; the footer holds the gold "Apply filters" and
// "Clear filters" under it, on both pages.
// Clear filters empties the sheet; nothing reaches the feed until Apply.
// There is no count for roles, so Apply carries no number.
//
// City and Talent type hold lists; until the server takes several
// (RoleSearchCaps.multiValue) a pick replaces the one held.
//
// A note on `payStatus` being here at all: filtering for paid work is the
// TALENT's preference, applied after ranking. It is the opposite of the
// platform ordering the feed by pay, which it never does — see
// shared/matching/role-match.ts.
// =============================================================================

/** The feed's orders, in the order the Sort control lists them. */
const SEARCH_MAX_LENGTH = 60;

const SORTS: readonly { value: DiscoverSort; key: string }[] = [
  { value: 'MATCH', key: 'search.sort.match' },
  { value: 'NEWEST', key: 'search.sort.newest' },
];

interface Props {
  visible: boolean;
  initial: RoleFilterState;
  initialSort: DiscoverSort;
  caps: RoleSearchCaps;
  onApply: (filters: RoleFilterState, sort: DiscoverSort) => void;
  onCancel: () => void;
}

export function RoleFilterSheet({ visible, initial, initialSort, caps, onApply, onCancel }: Props) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const [filters, setFilters] = useState<RoleFilterState>(initial);
  const [sort, setSort] = useState<DiscoverSort>(initialSort);
  const [cityPage, setCityPage] = useState(false);
  const [cityQuery, setCityQuery] = useState('');
  // The design's 5 (TALENT_CATEGORY_CHOICES; on a server known to be
  // pre-set-3, the ones it knows). A filter applied before shows as the
  // chip it folds into (Fashion as Model, Extra as Actor), and the search
  // sends that chip's value (talentCategoryFilterValue).
  const typesServer = useTalentTypesServer();
  const categoryOptions = offeredCategories(typesServer, initial.categories);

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
      setCityPage(false);
      setCityQuery('');
    }
  }

  const empty =
    filters.governorates.length === 0 &&
    filters.categories.length === 0 &&
    !filters.payStatus &&
    !filters.projectType &&
    !filters.projectTypeKey &&
    !filters.projectTypeGroup &&
    !(caps.fitsMe && filters.fitsMe);

  const categoryPicked = (c: TalentCategory) => filters.categories.some((v) => displayTalentCategory(v) === c);
  const toggleCategory = (c: TalentCategory) =>
    setFilters((p) =>
      categoryPicked(c)
        ? { ...p, categories: p.categories.filter((v) => displayTalentCategory(v) !== c) }
        : { ...p, categories: togglePick(p.categories, c, caps.multiValue) },
    );

  const footer = (
    <Stack gap={2}>
      <Button
        label={t('search.filters.apply')}
        variant="primary"
        size="lg"
        fullWidth
        onPress={() => onApply(filters, sort)}
      />
      <Button
        label={t('search.filters.resetAll')}
        variant="ghost"
        size="md"
        fullWidth
        disabled={empty}
        onPress={() => setFilters(EMPTY_ROLE_FILTERS)}
      />
    </Stack>
  );

  if (cityPage) {
    return (
      <FormSheet
        visible={visible}
        title={t('search.filters.city')}
        onCancel={onCancel}
        scrimLabel={t('search.filters.closeA11y')}
        leadingAction={{ label: t('common.back'), onPress: () => setCityPage(false) }}
        fill
        gap={4}
        header={
          <SearchField
            value={cityQuery}
            onChangeText={setCityQuery}
            placeholder={t('search.filters.citySearch')}
            clearLabel={t('search.filters.citySearchClear')}
            maxLength={SEARCH_MAX_LENGTH}
            autoCorrect={false}
            returnKeyType="search"
          />
        }
        footer={footer}
      >
        <CityFilterPage
          query={cityQuery}
          lang={lang}
          noMatchLabel={t('search.filters.cityNoMatch')}
          picked={filters.governorates}
          onToggle={(g) =>
            setFilters((p) => ({ ...p, governorates: togglePick(p.governorates, g, caps.multiValue) }))
          }
        />
      </FormSheet>
    );
  }

  const cityValue =
    filters.governorates.length === 0
      ? t('search.filters.anyCity')
      : joinList(
          filters.governorates.map((g) => governorateLabel(g, lang)),
          lang,
        );

  return (
    <FormSheet
      visible={visible}
      title={t('search.filters.sheetTitle')}
      onCancel={onCancel}
      scrimLabel={t('search.filters.closeA11y')}
      footer={footer}
    >
      <ListGroup>
        {caps.fitsMe ? (
          <ListRow
            kind="fact"
            title={t('search.filters.fitsMe')}
            subtitle={t('search.filters.fitsMeHint')}
            trailing={
              <ToggleSwitch
                value={filters.fitsMe === true}
                onValueChange={(on) => setFilters((p) => ({ ...p, fitsMe: on ? true : undefined }))}
                accessibilityLabel={t('search.filters.fitsMe')}
              />
            }
          />
        ) : null}
        <ListRow
          title={t('search.filters.city')}
          value={cityValue}
          chevron
          onPress={() => {
            setCityQuery('');
            setCityPage(true);
          }}
        />
      </ListGroup>

      <FilterSection label={t('search.filters.talentType')}>
        {categoryOptions.map((c) => (
          <Chip
            key={c}
            label={talentCategoryLabel(t, c)}
            selected={categoryPicked(c)}
            size="sm"
            onPress={() => toggleCategory(c)}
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

      {/* The order of the feed: one of two, always one picked. */}
      <FilterSection label={t('search.filters.sort')} stacked>
        <Segment<DiscoverSort>
          value={sort}
          onChange={setSort}
          fullWidth
          options={SORTS.map((o) => ({ value: o.value, label: t(o.key) }))}
        />
      </FilterSection>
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
