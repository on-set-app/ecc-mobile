import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Chip, Stack, Text } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import {
  legacyProjectTypeCopy,
  localizedLabel,
  pickerShowsGroupTitles,
  projectTypeFilterLabel,
  projectTypePickerSections,
  type ProjectTypeFilter,
  type ProjectTypeFilterPick,
} from '@/src/lib/project-types';
import { ProjectTypeValues } from '@/src/shared/enums';
import { useProjectTypes } from '@/src/store/project-types';

// =============================================================================
// The filter sheet's project-type section (round 4 set 3, contract §3.5).
// -----------------------------------------------------------------------------
// A server with the list: groups, then types, from the cached list without
// archived nodes. With more than one group, each group's title is followed
// by an "All <group>" chip (`projectTypeGroup`) and its types
// (`projectTypeKey`). A filter already applied that the list no longer
// offers (an old saved search's `projectType`, an archived key or group)
// stays listed, selected, so it can be seen and cleared.
//
// A server without the list (404): the 8 old types (`projectType`), as
// before. One project-type filter at a time (withProjectTypeFilter).
// =============================================================================

interface Props {
  readonly filters: ProjectTypeFilter;
  readonly onPick: (pick: ProjectTypeFilterPick) => void;
}

export function ProjectTypeFilterSection({ filters, onPick }: Props) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const { taxonomy, index, support } = useProjectTypes({ refreshIfStale: true });

  const chip = (key: string, label: string, selected: boolean, pick: ProjectTypeFilterPick) => (
    <Chip key={key} label={label} selected={selected} size="sm" onPress={() => onPick(pick)} />
  );

  if (support === 'unsupported') {
    return (
      <ChipRow>
        {ProjectTypeValues.map((type) =>
          chip(type, t(legacyProjectTypeCopy(type)), filters.projectType === type, {
            kind: 'legacy',
            type,
          }),
        )}
      </ChipRow>
    );
  }

  const sections = projectTypePickerSections(taxonomy, { keep: filters.projectTypeKey ?? null });
  const titled = pickerShowsGroupTitles(sections);
  const keyListed = sections.some((s) => s.types.some((type) => type.key === filters.projectTypeKey));
  const groupListed = titled && sections.some((s) => s.slug === filters.projectTypeGroup);
  const appliedLabel = projectTypeFilterLabel(filters, taxonomy, index, lang, t);

  // The one filter applied that no chip below would show.
  let stray: ReactNode = null;
  if (filters.projectTypeKey && !keyListed && appliedLabel) {
    stray = chip('stray-key', appliedLabel, true, { kind: 'key', key: filters.projectTypeKey });
  } else if (filters.projectTypeGroup && !groupListed && appliedLabel) {
    stray = chip('stray-group', appliedLabel, true, { kind: 'group', slug: filters.projectTypeGroup });
  } else if (filters.projectType && appliedLabel) {
    stray = chip('stray-legacy', appliedLabel, true, { kind: 'legacy', type: filters.projectType });
  }

  return (
    <Stack gap={3}>
      {stray ? <ChipRow>{stray}</ChipRow> : null}
      {sections.map((section) => {
        const groupName = localizedLabel(section.name, lang);
        return (
          <Stack key={section.slug} gap={2}>
            {titled ? (
              <Text variant="footnote" tone="secondary" accessibilityRole="header">
                {groupName}
              </Text>
            ) : null}
            <ChipRow>
              {titled
                ? chip(
                    `group-${section.slug}`,
                    t('search.filters.anyInGroup', { group: groupName }),
                    filters.projectTypeGroup === section.slug,
                    { kind: 'group', slug: section.slug },
                  )
                : null}
              {section.types.map((type) =>
                chip(type.key, localizedLabel(type.label, lang), filters.projectTypeKey === type.key, {
                  kind: 'key',
                  key: type.key,
                }),
              )}
            </ChipRow>
          </Stack>
        );
      })}
    </Stack>
  );
}

function ChipRow({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>{children}</View>;
}
