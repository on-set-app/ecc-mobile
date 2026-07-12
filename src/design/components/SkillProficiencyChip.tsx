import { Pressable, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '../theme';
import { radius, space } from '../tokens';
import { Text } from './Text';

// =============================================================================
// SkillProficiencyChip — pill with 3-dot proficiency indicator.
// -----------------------------------------------------------------------------
// P2.1 (Backstage pattern, DNA-translated): casting platforms commonly
// surface "how well do you know this skill" via a 3-dot scale (beginner /
// intermediate / experienced). Backstage uses flat blue dots; we render
// gold-glow halos on the active dots so the chip reads as part of the
// Cinematic Gold system instead of a generic library control.
//
// Tap-to-cycle: each tap advances the level (0 → 1 → 2 → 3 → 0). Holding
// shows the label so screen-readers and slow taps don't lose context.
//
// Level semantics:
//   0 — none / not selected     (chip is greyed; equivalent to "skill not in profile")
//   1 — beginner                (1 dot lit)
//   2 — intermediate            (2 dots lit)
//   3 — experienced / expert    (3 dots lit, gold halo brightest)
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
  const ink = isSelected ? theme.accent : theme.text.secondary;
  const borderColor = isSelected ? theme.accent : theme.glassBorder;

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
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[2],
          backgroundColor: isSelected ? theme.accentSoft : theme.glass,
          borderColor,
          borderWidth: 1,
          borderRadius: radius.pill,
          paddingHorizontal: space[3],
          paddingVertical: space[2],
          opacity: disabled ? 0.5 : 1,
        }}
      >
        <Text variant="caption" weight={isSelected ? '600' : '500'} style={{ color: ink }}>
          {label}
        </Text>
        <Dots level={level} accent={theme.accent} muted={theme.text.tertiary} />
      </Pressable>
    </Animated.View>
  );
}

// =============================================================================
// Dots — 3 dots, lit ones get the gold-glow halo. Pure presentation.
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
              // Halo: a subtle glow on lit dots. RN doesn't support box-shadow
              // reliably on Android, so we use a slightly larger transparent
              // ring on iOS only via overlap. For Android the saturation step
              // is enough to read "active".
              shadowColor: accent,
              shadowOpacity: lit ? 0.7 : 0,
              shadowRadius: lit ? 4 : 0,
              shadowOffset: { width: 0, height: 0 },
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
