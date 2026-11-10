import { Pressable, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '../theme';
import { MIN_TOUCH_TARGET, radius, size, space } from '../tokens';
import { Text } from './Text';

// =============================================================================
// SkillProficiencyChip — pill with 3-dot proficiency indicator.
// -----------------------------------------------------------------------------
// P2.1 (Backstage pattern, DNA-translated): casting platforms commonly
// surface "how well do you know this skill" via a 3-dot scale (beginner /
// intermediate / experienced). ON-SET 2: ink does the selecting — a
// selected chip has an ink outline, ink label and ink dots; unlit dots stay
// tertiary. Amber is kept for the one primary action. The 36 pt pill sits
// in a 48 pt hit box.
//
// Tap-to-cycle: each tap advances the level (0 → 1 → 2 → 3 → 0). Holding
// shows the label so screen-readers and slow taps don't lose context.
//
// Level semantics:
//   0 — none / not selected     (chip is greyed; equivalent to "skill not in profile")
//   1 — beginner                (1 dot lit)
//   2 — intermediate            (2 dots lit)
//   3 — experienced / expert    (all 3 dots lit)
//
// On the read side, level lives next to the skill in the talent profile DTO
// (Sprint 4 wire-up). For now this component is exposed as a primitive so
// the design system + an editor screen can consume it ahead of the schema
// change.
// =============================================================================

export type SkillProficiencyLevel = 0 | 1 | 2 | 3;

interface Props {
  label: string;
  level: SkillProficiencyLevel;
  onChange?: (next: SkillProficiencyLevel) => void;
  disabled?: boolean;
}

export function SkillProficiencyChip({ label, level, onChange, disabled }: Props) {
  const theme = useTheme();
  const pressed = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - pressed.value * 0.03 }],
  }));

  const handlePress = () => {
    if (disabled || !onChange) return;
    const next = ((level + 1) % 4) as SkillProficiencyLevel;
    onChange(next);
  };

  const isSelected = level > 0;
  const ink = isSelected ? theme.text.primary : theme.text.secondary;
  // Selected = ink outline; resting = borderless chip fill (transparent
  // border keeps the layout box stable across states).
  const borderColor = isSelected ? theme.text.primary : 'transparent';

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: isSelected, disabled }}
        accessibilityValue={{ min: 0, max: 3, now: level }}
        accessibilityHint={
          disabled ? undefined : 'Tap to change proficiency level'
        }
        onPressIn={() => {
          pressed.value = withTiming(1, { duration: 80 });
        }}
        onPressOut={() => {
          pressed.value = withTiming(0, { duration: 140 });
        }}
        onPress={handlePress}
        disabled={disabled}
        style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' }}
      >
        <View
          style={{
            minHeight: size.controlSm,
            flexDirection: 'row',
            alignItems: 'center',
            gap: space[2],
            backgroundColor: theme.chip,
            borderColor,
            borderWidth: 1,
            borderRadius: radius.pill,
            paddingHorizontal: space[3],
          }}
        >
          <Text variant="label" weight={isSelected ? '600' : '500'} compact style={{ color: disabled ? theme.text.tertiary : ink }}>
            {label}
          </Text>
          <Dots level={level} accent={theme.text.primary} muted={theme.text.tertiary} />
        </View>
      </Pressable>
    </Animated.View>
  );
}

// =============================================================================
// Dots — 3 flat dots; lit ones take ink, unlit stay muted.
// =============================================================================
function Dots({
  level,
  accent,
  muted,
}: {
  level: SkillProficiencyLevel;
  accent: string;
  muted: string;
}) {
  return (
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {[1, 2, 3].map((i) => {
        const lit = i <= level;
        return (
          <View
            key={i}
            style={{
              width: 6,
              height: 6,
              borderRadius: 3,
              backgroundColor: lit ? accent : muted,
            }}
          />
        );
      })}
    </View>
  );
}

// Read-only display variant — no interaction, used in talent profile cards
// (producer-side browse view). Same dot semantics, but no onPress.
export function SkillProficiencyChipDisplay({
  label,
  level,
}: {
  label: string;
  level: SkillProficiencyLevel;
}) {
  return <SkillProficiencyChip label={label} level={level} disabled />;
}
