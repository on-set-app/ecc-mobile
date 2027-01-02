import { useMemo } from 'react';
import { View } from 'react-native';

import { ListGroup, Text, TickBox } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { governorateLabel } from '@/src/lib/location-labels';
import { LOCATION_PICK_MODES, searchLocations } from '@/src/lib/location-search';
import { EgyptGovernorates, type EgyptGovernorate } from '@/src/shared/taxonomy/egypt';

// =============================================================================
// CityFilterPage — the City page inside a filter sheet (Talent's and Roles'):
// the governorates in alphabetical order, each a tick row, under the sheet's
// search field. A city typed finds its governorate (Sheikh Zayed finds
// Giza): the search filters by governorate. The filter sheet opens it from
// its one City row and draws the bar (Back) and the search field.
// =============================================================================

export function CityFilterPage({
  query,
  lang,
  picked,
  onToggle,
  noMatchLabel,
}: {
  query: string;
  lang: 'en' | 'ar';
  picked: readonly EgyptGovernorate[];
  onToggle: (g: EgyptGovernorate) => void;
  /** Said when the search finds no governorate. */
  noMatchLabel: string;
}) {
  const governorates = useMemo(() => {
    if (!query.trim()) {
      return [...EgyptGovernorates].sort((a, b) =>
        governorateLabel(a, lang).localeCompare(governorateLabel(b, lang), lang),
      );
    }
    const seen = new Set<EgyptGovernorate>();
    for (const hit of searchLocations(query, { lang, mode: LOCATION_PICK_MODES.GOVERNORATE })) {
      seen.add(hit.governorate);
    }
    return [...seen];
  }, [query, lang]);

  if (governorates.length === 0) {
    return (
      <Text tone="secondary" align="center">
        {noMatchLabel}
      </Text>
    );
  }
  return (
    <ListGroup>
      {governorates.map((g) => (
        <FilterTickRow
          key={g}
          label={governorateLabel(g, lang)}
          checked={picked.includes(g)}
          onToggle={() => onToggle(g)}
        />
      ))}
    </ListGroup>
  );
}

/** A tick row inside a list card: the shared TickBox, inset like a row. */
export function FilterTickRow({
  label,
  checked,
  onToggle,
}: {
  label: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <View style={{ paddingHorizontal: space[4], paddingVertical: space[1] }}>
      <TickBox label={label} checked={checked} onToggle={onToggle} />
    </View>
  );
}
