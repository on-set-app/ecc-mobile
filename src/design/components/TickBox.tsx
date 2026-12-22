import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useMotionAllowed } from '@/hooks/use-motion-effects';

import { MIN_TOUCH_TARGET, radius, space } from '../tokens';
import { useTheme } from '../theme';
import { AnimatedIcon, useSelectIconTrigger } from './AnimatedIcon';
import { Text } from './Text';

// =============================================================================
// TickBox — one tick box row (DESIGN.md, Shared parts): the box leading and
// its sentence beside it, the whole row one checkbox control.
// -----------------------------------------------------------------------------
// Used for the stored ticks ("I am available for the shoot dates") that an
// action waits for. The row is at least 48 high, announced as a checkbox
// with its checked (and disabled) state, and named by its sentence, so a
// screen reader reads one control. Logical layout only: the box leads in
// both directions.
//
// TickMark is the box itself, shared with ChecklistField and the sign-up
// consent: an ink fill with a canvas tick when checked, the control outline
// when empty. It springs once when a press ticks it, only while motion is
// allowed (Reduce Motion off and Motion effects on); the fill changes either
// way. Never glass: a tick box sits in rows and sheets.
// =============================================================================

export const TICK_BOX_SIZE = 22;
const TICK_SIZE = 14;

/** The select spring for a tick box, armed only while motion is allowed. */
export function useTickMotion(checked: boolean): { trigger: number; arm: () => void } {
  const motionAllowed = useMotionAllowed();
  const select = useSelectIconTrigger(checked);
  return { trigger: select.trigger, arm: motionAllowed ? select.arm : noop };
}

function noop() {}

export function TickMark({
  checked,
  disabled = false,
  trigger,
}: {
  checked: boolean;
  disabled?: boolean;
  trigger: number;
}) {
  const theme = useTheme();
  return (
    <AnimatedIcon
      trigger={trigger}
      style={{
        width: TICK_BOX_SIZE,
        height: TICK_BOX_SIZE,
        borderRadius: radius.xs,
        borderWidth: checked ? 0 : 1.5,
        borderColor: disabled ? theme.border : theme.borderControl,
        backgroundColor: checked ? theme.text.primary : 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {checked ? (
        <Svg width={TICK_SIZE} height={TICK_SIZE} viewBox="0 0 24 24" fill="none">
          <Path
            d="M5 12.5 10 17.5 19 7"
            stroke={theme.bg}
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      ) : null}
    </AnimatedIcon>
  );
}

export interface TickBoxProps {
  /** The sentence ticked; also the control's accessible name. */
  label: string;
  checked: boolean;
  onToggle: () => void;
  disabled?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

export function TickBox({ label, checked, onToggle, disabled = false, accessibilityHint, style }: TickBoxProps) {
  const theme = useTheme();
  const motion = useTickMotion(checked);
  return (
    <Pressable
      onPress={() => {
        motion.arm();
        onToggle();
      }}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ checked, disabled }}
      aria-checked={checked}
      style={({ pressed }) => [
        {
          minHeight: MIN_TOUCH_TARGET,
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[3],
          paddingVertical: space[2],
          // The box lines up with the content edge; the pressed fill reaches
          // a hair past it.
          paddingHorizontal: space[1],
          marginHorizontal: -space[1],
          borderRadius: radius.md,
          backgroundColor: pressed && !disabled ? theme.pressedFill : 'transparent',
        },
        style,
      ]}
    >
      <TickMark checked={checked} disabled={disabled} trigger={motion.trigger} />
      <View style={{ flex: 1 }}>
        <Text variant="callout" tone={disabled ? 'tertiary' : 'primary'}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}
