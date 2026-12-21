import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { AnimatedIcon, Text, useSelectIconTrigger } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';

// =============================================================================
// AccountTypeCard — one role card of the account-type screen: glyph, title,
// one line. The card that /welcome used to navigate with, now selectable
// (radio semantics): the user picks, then confirms with Continue.
// -----------------------------------------------------------------------------
// Ink does the selecting, and never colour alone: a selected card takes a
// 2 pt ink outline AND its radio fills with an ink check; the state is also
// in the accessibility state.
//
// The glyph springs once when a press selects the card (never on mount, a
// re-render or deselect; docs/design/motion-guideline.md).
// =============================================================================

const CARD_MIN_HEIGHT = 76;
const GLYPH_SIZE = 40;
const OUTLINE_WIDTH = 2;
const RADIO_SIZE = 24;

export type AccountTypeCardKind = 'talent' | 'producer';

interface Props {
  kind: AccountTypeCardKind;
  /** Replaces the kind's glyph (round 4 set 3: the producer group cards). */
  glyph?: ReactNode;
  title: string;
  sub: string;
  selected: boolean;
  onPress: () => void;
}

export function AccountTypeCard({ kind, glyph, title, sub, selected, onPress }: Props) {
  const theme = useTheme();
  const selectMotion = useSelectIconTrigger(selected);
  return (
    <Pressable
      onPress={() => {
        selectMotion.arm();
        onPress();
      }}
      accessibilityRole="radio"
      accessibilityLabel={`${title}, ${sub}`}
      accessibilityState={{ checked: selected, selected }}
      aria-checked={selected}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        minHeight: CARD_MIN_HEIGHT,
        paddingVertical: space[3],
        paddingHorizontal: space[4],
        borderRadius: radius.lg,
        borderWidth: OUTLINE_WIDTH,
        borderColor: selected ? theme.text.primary : 'transparent',
        backgroundColor: pressed ? theme.pressedFill : theme.surface,
      })}
    >
      <AnimatedIcon
        trigger={selectMotion.trigger}
        style={{
          width: GLYPH_SIZE,
          height: GLYPH_SIZE,
          borderRadius: GLYPH_SIZE / 2,
          backgroundColor: theme.chip,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {glyph ?? (kind === 'talent' ? (
          <PersonGlyph color={theme.text.primary} />
        ) : (
          <FilmGlyph color={theme.text.primary} />
        ))}
      </AnimatedIcon>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="headline">{title}</Text>
        <Text variant="subhead" tone="secondary">
          {sub}
        </Text>
      </View>
      <View
        style={{
          width: RADIO_SIZE,
          height: RADIO_SIZE,
          borderRadius: RADIO_SIZE / 2,
          borderWidth: selected ? 0 : 1.5,
          borderColor: theme.borderControl,
          backgroundColor: selected ? theme.text.primary : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {selected ? <CheckGlyph color={theme.bg} /> : null}
      </View>
    </Pressable>
  );
}
/** The ink tick in the card's radio. */
/** The ink tick shared by the card's radio and the consent box. */
function CheckGlyph({ color, size = 12 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 12.5 L9.5 18 L20 6.5"
        stroke={color}
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function PersonGlyph({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Circle cx={12} cy={8} r={4} stroke={color} strokeWidth={1.8} />
      <Path
        d="M4.5 20c.8-3.6 3.8-6 7.5-6s6.7 2.4 7.5 6"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function FilmGlyph({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Rect x={3.5} y={4} width={17} height={16} rx={2.5} stroke={color} strokeWidth={1.8} />
      <Path
        d="M8 4v16M16 4v16M3.5 9H8M3.5 15H8M16 9h4.5M16 15h4.5"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
      />
    </Svg>
  );
}
