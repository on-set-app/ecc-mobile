import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { numberRange } from '@/src/lib/bidi';
import type { StatCell } from '@/src/lib/profile-view-model';

// =============================================================================
// ProfileStatsCard — up to three figures under the name: Height / cm ·
// Playing age ("22–30", else the Age) · Rating ★ with the review count.
// On the profile page it is not a card: transparent, a hairline above and
// below, hairlines between the cells. The cells come from statCells(); the
// row splits evenly into however many there are and hides with none. Each
// cell is one element for a screen reader ("Height 181 cm").
// =============================================================================

function cellWords(
  t: ReturnType<typeof useTranslation>['t'],
  cell: StatCell,
): { value: string; label: string; a11y: string } {
  switch (cell.kind) {
    case 'height':
      return {
        value: String(cell.cm),
        label: t('profile.stats.heightCm'),
        a11y: t('profile.stats.heightA11y', { n: cell.cm }),
      };
    case 'playingAge':
      return {
        value: numberRange(cell.min, cell.max),
        label: t('profile.stats.playingAge'),
        a11y: t('profile.stats.playingAgeA11y', { min: cell.min, max: cell.max }),
      };
    case 'age':
      return {
        value: String(cell.years),
        label: t('profile.stats.age'),
        a11y: t('profile.stats.ageA11y', { n: cell.years }),
      };
    case 'rating': {
      const average = cell.average.toFixed(1);
      const reviews = t('profile.stats.reviews', { count: cell.count });
      return {
        value: t('profile.stats.ratingValue', { avg: average }),
        label: reviews,
        a11y: t('profile.stats.ratingA11y', { avg: average, reviews }),
      };
    }
  }
}

export function ProfileStatsCard({ cells }: { readonly cells: readonly StatCell[] }) {
  const { t } = useTranslation();
  const theme = useTheme();
  if (cells.length === 0) return null;
  return (
    <View
      style={{
        flexDirection: 'row',
        borderTopWidth: StyleSheet.hairlineWidth,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderColor: theme.border,
        paddingVertical: space[3],
      }}
    >
      {cells.map((cell, i) => {
        const words = cellWords(t, cell);
        return (
          <Fragment key={cell.kind}>
            {/* A divider of its own between cells: the same in either direction. */}
            {i > 0 ? (
              <View style={{ width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: theme.border }} />
            ) : null}
            <View
              accessible
              accessibilityLabel={words.a11y}
              style={{ flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: space[1] }}
            >
              <Text variant="title2" tabular align="center">
                {words.value}
              </Text>
              <Text variant="subhead" tone="secondary" align="center">
                {words.label}
              </Text>
            </View>
          </Fragment>
        );
      })}
    </View>
  );
}
