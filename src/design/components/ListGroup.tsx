import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { mirrorForDirection } from '../../i18n/direction';
import { useLayoutDirection } from '../../i18n/layout-direction-context';
import { radius, size, space } from '../tokens';
import { useTheme } from '../theme';
import { Text } from './Text';

// =============================================================================
// ListGroup / ListRow — the iOS inset grouped list (Settings, Mail, Calendar).
// -----------------------------------------------------------------------------
// DESIGN.md: secondary facts and settings are an inset grouped list — label
// leading, value trailing, hairline separators inset to the text. Hierarchy
// comes from grouping, not from boxes around each fact.
//
//   <ListGroup header="Shoot details" footer="Contact details unlock after you accept.">
//     <ListRow title="Call time" value="07:30" />
//     <ListRow title="Location" value="Giza" onPress={openMap} />
//   </ListGroup>
//
// Header: footnote, secondary, sentence case (never small caps).
// Footer: footnote, secondary — the one place for a helper sentence.
// Row: min 52 high, rowTitle 17 medium (or callout for a fact label), value
// trailing in secondary, chevron when it drills in, never a glyph per fact.
// =============================================================================

interface ListGroupProps {
  header?: string;
  footer?: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function ListGroup({ header, footer, children, style }: ListGroupProps) {
  const theme = useTheme();
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={[{ gap: space[2] }, style]}>
      {header ? (
        <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[4] }} accessibilityRole="header">
          {header}
        </Text>
      ) : null}
      <View style={{ backgroundColor: theme.surface, borderRadius: radius.lg, overflow: 'hidden' }}>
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
      {footer ? (
        <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[4] }}>
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

export interface ListRowProps {
  title: string;
  /** Second line under the title. */
  subtitle?: string;
  /** Trailing value ("07:30", "English"). */
  value?: string;
  onPress?: () => void;
  /** Show the drill-in chevron. Defaults to true when the row is pressable and has no `trailing`. */
  chevron?: boolean;
  tone?: 'primary' | 'danger' | 'accent';
  /** Leading element (avatar, thumbnail). Facts never get a glyph. */
  leading?: ReactNode;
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
  value,
  onPress,
  chevron,
  tone = 'primary',
  leading,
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
  const showChevron = chevron ?? (Boolean(onPress) && !trailing);
  const titleTone = tone === 'danger' ? 'danger' : tone === 'accent' ? 'accent' : 'primary';

  const body = (
    <>
      {leading}
      <View style={{ flex: 1, gap: 2 }}>
        {titleAccessory ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
            <Text variant={kind === 'fact' ? 'callout' : 'rowTitle'} tone={disabled ? 'tertiary' : titleTone} style={{ flexShrink: 1 }}>
              {title}
            </Text>
            {titleAccessory}
          </View>
        ) : (
          <Text variant={kind === 'fact' ? 'callout' : 'rowTitle'} tone={disabled ? 'tertiary' : titleTone}>
            {title}
          </Text>
        )}
        {subtitle ? (
          <Text variant="subhead" tone="secondary">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing ??
        (value ? (
          <Text variant="callout" tone="secondary" align="end" style={{ flexShrink: 1, maxWidth: '60%' }}>
            {value}
          </Text>
        ) : null)}
      {showChevron ? <DisclosureChevron /> : null}
    </>
  );

  const rowStyle: ViewStyle = {
    minHeight: size.row,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[4],
    paddingVertical: space[3],
  };

  if (!onPress) {
    return (
      <View style={rowStyle} accessible accessibilityLabel={accessibilityLabel ?? [title, subtitle, value].filter(Boolean).join(', ')}>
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
      accessibilityLabel={accessibilityLabel ?? [title, subtitle, value].filter(Boolean).join(', ')}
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
