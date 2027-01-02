import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { MaterialSurface, useRimWidth } from '@/components/ui/chrome-material';
import { IconSymbol, type IconSymbolName } from '@/components/ui/icon-symbol';

import { mirrorForDirection } from '../../i18n/direction';
import { useLayoutDirection } from '../../i18n/layout-direction-context';
import { radius, size, space } from '../tokens';
import { useTheme } from '../theme';
import { Text } from './Text';

// =============================================================================
// ListGroup / ListRow — the section card of rows (DESIGN.md, Shared parts).
// -----------------------------------------------------------------------------
// A plain `card` surface (opaque, never glass) holding rows: an optional icon box (41, amber ink
// on a warm tint) or avatar leading, title and subtitle, value or chevron
// trailing, hairline separators between rows.
//
//   <ListGroup header="Shoot details" footer="Contact details unlock after you accept.">
//     <ListRow title="Call time" value="07:30" />
//     <ListRow title="Location" value="Giza" onPress={openMap} />
//   </ListGroup>
//
// A long, paged list (an inbox) draws the same card one row at a time with
// ListGroupCell inside a FlatList, so the rows stay virtualized:
//
//   renderItem={({ item, index }) => (
//     <ListGroupCell first={index === 0} last={index === items.length - 1} separatorInset={76}>
//       <Row … />
//     </ListGroupCell>
//   )}
//
// A panel (`title`): the same card with its heading (title2) inside, above
// the rows — the profile's "Languages & dialects", "Acting credits".
//
// Header: footnote, secondary, sentence case (never small caps).
// Footer: footnote, secondary — the one place for a helper sentence.
// Row: min 63 high, row title 15 bold, subtitle 13 muted, chevron when it
// drills in. A fact row (`kind="fact"`) is 44 high: label leading in muted,
// value trailing in semibold ink, no glyph.
// =============================================================================

interface ListGroupProps {
  header?: string;
  /** The panel's heading, drawn inside the card above the rows. */
  title?: string;
  footer?: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function ListGroup({ header, title, footer, children, style }: ListGroupProps) {
  const theme = useTheme();
  const rimWidth = useRimWidth();
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={[{ gap: space[2] }, style]}>
      {header ? (
        <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[4] }} accessibilityRole="header">
          {header}
        </Text>
      ) : null}
      {/* The clip is on an inner view so the card's shadow is not cut off on iOS. */}
      <MaterialSurface tone="card" shadow="card" cornerRadius={radius.lg}>
        <View style={{ borderRadius: radius.lg - rimWidth, borderCurve: 'continuous', overflow: 'hidden' }}>
        {title ? (
          <Text
            variant="title2"
            accessibilityRole="header"
            style={{ paddingHorizontal: space[3] + 2, paddingTop: space[4], paddingBottom: space[1] }}
          >
            {title}
          </Text>
        ) : null}
        {rows.map((row, i) => (
          <Fragment key={row.key ?? i}>
            {i > 0 ? (
              <View
                style={{
                  height: StyleSheet.hairlineWidth,
                  backgroundColor: theme.border,
                  marginStart: space[4],
                }}
              />
            ) : null}
            {row}
          </Fragment>
        ))}
        </View>
      </MaterialSurface>
      {footer ? (
        <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[4] }}>
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

/** The most lines a row's `detail` takes before it ends in an ellipsis. */
export const DETAIL_LINES = 2;

export interface ListRowProps {
  title: string;
  /** Second line under the title. */
  subtitle?: string;
  /**
   * A third line under the subtitle, for someone's own words (an invite's
   * note): clamped to DETAIL_LINES lines with an ellipsis, so a long note
   * never stretches the card. The accessibility label reads it whole.
   */
  detail?: string;
  /** Trailing value ("07:30", "English"). */
  value?: string;
  onPress?: () => void;
  /**
   * The row is the trigger of an ActionMenu wrapped around it (no `onPress`:
   * the menu answers the tap). It reads as a button and keeps its chevron.
   */
  menuTrigger?: boolean;
  /** Show the drill-in chevron. Defaults to true when the row is pressable and has no `trailing`. */
  chevron?: boolean;
  tone?: 'primary' | 'danger' | 'accent';
  /** Leading element (avatar, thumbnail). Facts never get a glyph. */
  leading?: ReactNode;
  /** A leading icon box with this symbol (amber ink on a warm tint). Instead of `leading`. */
  icon?: IconSymbolName;
  /** Inline mark after the title, e.g. <VerifiedMark size={16} /> beside a name. */
  titleAccessory?: ReactNode;
  /** Trailing element replacing value + chevron (a Switch, a Tag). */
  trailing?: ReactNode;
  /**
   * A second button at the row's end (a "…" options button). Rendered BESIDE
   * the row's own button, never inside it: a button in a button is invalid on
   * web and VoiceOver reads them as one element.
   */
  trailingAction?: ReactNode;
  disabled?: boolean;
  /** Announced as selected (a picked row in a pick list); pair it with a visible mark. */
  selected?: boolean;
  /** `fact` = label/value pair (callout label); `row` = navigable item (rowTitle). */
  kind?: 'row' | 'fact';
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

export function ListRow({
  title,
  subtitle,
  detail,
  value,
  onPress,
  menuTrigger = false,
  chevron,
  tone = 'primary',
  leading,
  icon,
  titleAccessory,
  trailing,
  trailingAction,
  disabled = false,
  selected,
  kind = 'row',
  accessibilityLabel,
  accessibilityHint,
}: ListRowProps) {
  const theme = useTheme();
  const showChevron = chevron ?? ((Boolean(onPress) || menuTrigger) && !trailing);
  const titleTone = tone === 'danger' ? 'danger' : tone === 'accent' ? 'accent' : 'primary';

  const body = (
    <>
      {icon ? <IconBox name={icon} /> : leading}
      <View style={{ flex: 1, gap: 2 }}>
        {titleAccessory ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
            <Text variant={kind === 'fact' ? 'subhead' : 'rowTitle'} tone={disabled ? 'tertiary' : kind === 'fact' ? 'secondary' : titleTone} style={{ flexShrink: 1 }}>
              {title}
            </Text>
            {titleAccessory}
          </View>
        ) : (
          <Text variant={kind === 'fact' ? 'subhead' : 'rowTitle'} tone={disabled ? 'tertiary' : kind === 'fact' ? 'secondary' : titleTone}>
            {title}
          </Text>
        )}
        {subtitle ? (
          <Text variant="subhead" tone="secondary">
            {subtitle}
          </Text>
        ) : null}
        {detail ? (
          <Text variant="footnote" tone="secondary" numberOfLines={DETAIL_LINES} uiDirection>
            {detail}
          </Text>
        ) : null}
      </View>
      {trailing ??
        (value ? (
          <Text
            variant={kind === 'fact' ? 'subhead' : 'callout'}
            tone={kind === 'fact' ? 'primary' : 'secondary'}
            weight={kind === 'fact' ? '600' : undefined}
            align="end"
            style={{ flexShrink: 1, maxWidth: '60%' }}
          >
            {value}
          </Text>
        ) : null)}
      {showChevron ? <DisclosureChevron /> : null}
    </>
  );

  const rowStyle: ViewStyle = {
    minHeight: kind === 'fact' ? size.factRow : size.row,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[3] + 2,
    paddingVertical: kind === 'fact' ? space[2] + 2 : space[3] + 1,
  };

  if (!onPress && menuTrigger) {
    return (
      <View
        style={rowStyle}
        accessible
        accessibilityRole="button"
        accessibilityState={{ disabled, selected }}
        accessibilityLabel={accessibilityLabel ?? [title, subtitle, detail, value].filter(Boolean).join(', ')}
        accessibilityHint={accessibilityHint}
      >
        {body}
      </View>
    );
  }
  if (!onPress) {
    return (
      <View style={rowStyle} accessible accessibilityLabel={accessibilityLabel ?? [title, subtitle, detail, value].filter(Boolean).join(', ')}>
        {body}
      </View>
    );
  }
  const row = (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled, selected }}
      accessibilityLabel={accessibilityLabel ?? [title, subtitle, detail, value].filter(Boolean).join(', ')}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [
        rowStyle,
        trailingAction ? { flex: 1, paddingEnd: space[1] } : null,
        pressed && { backgroundColor: theme.pressedFill },
      ]}
    >
      {body}
    </Pressable>
  );
  if (!trailingAction) return row;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {row}
      <View style={{ paddingEnd: space[2] }}>{trailingAction}</View>
    </View>
  );
}

/** The icon box at the start of a row: 41 pt, radius 13, amber ink on a warm tint. */
export function IconBox({ name }: { name: IconSymbolName }) {
  const theme = useTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size.iconBox,
        height: size.iconBox,
        borderRadius: radius.icon,
        backgroundColor: theme.iconBox,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <IconSymbol name={name} size={size.icon} color={theme.accentText} />
    </View>
  );
}

/**
 * The drill-in chevron a navigable row ends with: tertiary ink, mirrored in
 * Arabic so it points into the destination. Decorative — the row's label and
 * hint carry the meaning.
 */
export function DisclosureChevron() {
  const theme = useTheme();
  const mirror = mirrorForDirection(useLayoutDirection());
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={mirror}
    >
      <Svg width={8} height={14} viewBox="0 0 8 14">
        <Path d="M1 1l6 6-6 6" stroke={theme.text.tertiary} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}

export interface ListGroupCellProps {
  /** The first row: rounds the top corners and draws no separator. */
  first: boolean;
  /** The last row: rounds the bottom corners. */
  last: boolean;
  /** Where the separator above the row starts (the row's text). Defaults to the ListGroup inset. */
  separatorInset?: number;
  children: ReactNode;
}

/**
 * One row of a ListGroup card, drawn on its own. The card's fill and its
 * outer rim are split across the cells: the first rounds the top, the last
 * the bottom, the inner edges have no rim, and a hairline separates
 * neighbours. No shadow, which would fall across the neighbouring cells;
 * the rim lifts the card.
 */
export function ListGroupCell({ first, last, separatorInset = space[4], children }: ListGroupCellProps) {
  const theme = useTheme();
  const rimWidth = useRimWidth();
  const corners = first && last ? 'all' : first ? 'top' : last ? 'bottom' : 'none';
  const inner = radius.lg - rimWidth;
  return (
    <MaterialSurface
      tone="card"
      cornerRadius={radius.lg}
      corners={corners}
      openEdges={{ top: !first, bottom: !last }}
    >
      <View
        style={{
          borderTopStartRadius: first ? inner : 0,
          borderTopEndRadius: first ? inner : 0,
          borderBottomStartRadius: last ? inner : 0,
          borderBottomEndRadius: last ? inner : 0,
          borderCurve: 'continuous',
          overflow: 'hidden',
        }}
      >
        {first ? null : (
          <View
            style={{
              height: StyleSheet.hairlineWidth,
              backgroundColor: theme.border,
              marginStart: separatorInset,
            }}
          />
        )}
        {children}
      </View>
    </MaterialSurface>
  );
}
