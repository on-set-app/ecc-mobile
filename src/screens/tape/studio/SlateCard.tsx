import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Pattern, Rect } from 'react-native-svg';

import { Text } from '@/src/design/components';
import { color, radius, space } from '@/src/design/tokens';
import type { TapeSlateSnapshot } from '@/src/shared/dto/tape-request';

// =============================================================================
// SlateCard — the auto-slate rendered above a tape (ON-SET Phase 5).
// -----------------------------------------------------------------------------
// Replaces the industry habit of opening a self-tape by reciting your own
// name, height and agent to camera. The card is built and frozen server-side
// at submit, so this component only renders — it must never derive or
// "helpfully" fill a field the server left null, because a null here means
// the talent's privacy settings withheld it.
//
// ON-SET 2: drawn as a clapperboard — slate ink in every theme, a striped
// clapstick, the name in the display line and the facts in slate cells
// (mono labels). This is the one place a label/value grid is right: it IS a
// slate.
// =============================================================================

const STRIPE_HEIGHT = 22;
const STRIPE_WIDTH = 14;
const LABEL_OPACITY = 0.7;

interface Props {
  readonly slate: TapeSlateSnapshot;
}

interface Cell {
  readonly key: string;
  readonly label: string;
  readonly value: string;
}

export function SlateCard({ slate }: Props) {
  const { t } = useTranslation();

  // Only facts the server actually provided. A missing height is a talent
  // who hasn't entered one; a missing city is a privacy setting. Neither is
  // an invitation to guess.
  const facts: Cell[] = [
    slate.heightCm !== null
      ? { key: 'h', label: t('tapes.slate.heightLabel'), value: t('tapes.slate.height', { cm: slate.heightCm }) }
      : null,
    slate.age !== null ? { key: 'a', label: t('tapes.slate.ageLabel'), value: String(slate.age) } : null,
    slate.city ? { key: 'c', label: t('tapes.slate.cityLabel'), value: slate.city } : null,
  ].filter((cell): cell is Cell => cell !== null);

  const record: Cell[] = [
    { key: 'v', label: t('tapes.slate.checksLabel'), value: String(slate.verifiedCount) },
    ...(slate.creditsCount > 0
      ? [{ key: 'k', label: t('tapes.slate.creditsLabel'), value: String(slate.creditsCount) }]
      : []),
  ];

  const a11y = [
    slate.name,
    ...facts.map((cell) => cell.value),
    t('tapes.slate.verified', { count: slate.verifiedCount }),
    slate.creditsCount > 0 ? t('tapes.slate.credits', { count: slate.creditsCount }) : null,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <View
      accessible
      accessibilityLabel={`${t('tapes.slate.a11y')}: ${a11y}`}
      style={styles.card}
    >
      <SlateStripes />
      <Text variant="title2" style={styles.name} numberOfLines={2}>
        {slate.name}
      </Text>
      {facts.length > 0 ? <SlateRow cells={facts} /> : null}
      <SlateRow cells={record} />
    </View>
  );
}

function SlateRow({ cells }: { cells: readonly Cell[] }) {
  return (
    <View style={styles.row}>
      {cells.map((cell, i) => (
        <View
          key={cell.key}
          style={[styles.cell, i < cells.length - 1 ? styles.cellDivider : null]}
        >
          <Text variant="slate" numberOfLines={1} style={styles.cellLabel}>
            {cell.label.toUpperCase()}
          </Text>
          <Text variant="callout" weight="500" numberOfLines={1} style={styles.cellValue}>
            {cell.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** The clapstick: diagonal paper/ink stripes, mirrored for right-to-left. */
function SlateStripes() {
  const { i18n } = useTranslation();
  const rtl = i18n.language !== 'en';
  // useId yields ":r1:", which is not a valid url(#…) fragment everywhere.
  const patternId = `slate-stripes-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <View style={rtl ? styles.mirrored : undefined}>
      <Svg width="100%" height={STRIPE_HEIGHT}>
        <Defs>
          <Pattern
            id={patternId}
            patternUnits="userSpaceOnUse"
            width={STRIPE_WIDTH * 2}
            height={STRIPE_WIDTH * 2}
            patternTransform="rotate(35)"
          >
            <Rect width={STRIPE_WIDTH} height={STRIPE_WIDTH * 2} fill={color.slatePaper} />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill={color.slateInk} />
        <Rect width="100%" height="100%" fill={`url(#${patternId})`} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: color.slateInk,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  mirrored: { transform: [{ scaleX: -1 }] },
  name: {
    color: color.slatePaper,
    paddingHorizontal: space[3],
    paddingTop: space[2],
    paddingBottom: space[3],
  },
  row: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.onMedia.faint,
  },
  cell: {
    flex: 1,
    minWidth: 0,
    gap: 2,
    paddingVertical: space[2],
    paddingHorizontal: space[3],
  },
  cellDivider: {
    borderEndWidth: StyleSheet.hairlineWidth,
    borderEndColor: color.onMedia.faint,
  },
  cellLabel: { color: color.slatePaper, opacity: LABEL_OPACITY },
  cellValue: { color: color.slatePaper },
});
