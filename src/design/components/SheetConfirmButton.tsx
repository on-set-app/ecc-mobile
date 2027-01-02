import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AccentSurface } from '@/components/ui/chrome-material';
import { IconSymbol } from '@/components/ui/icon-symbol';

import { roundButtonMetrics, RoundButtonSizes } from '../../lib/floating-chrome';
import { useTheme } from '../theme';

// =============================================================================
// SheetConfirmButton — the trailing action of a sheet's bar (DESIGN.md,
// Sheets): the round gold check of a sheet that filters, picks a date or
// edits (Apply, Done, Save). The shared gold primary (AccentSurface) as a 44
// circle in a 48 hit box, the size of the close button across from it.
//
// The button has no text: the verb it stands for ("Apply filters", "Done",
// "Save") is its accessibility label, so screen readers and the e2e flows
// still find it by that name. Disabled is the chip fill with a muted check
// (never hidden); busy keeps the circle and shows a spinner.
// =============================================================================

/** The check inside the 44 circle, the weight of the close button's xmark. */
const CHECK_GLYPH_SIZE = 19;

interface Props {
  /** The verb, spoken by screen readers ("Apply filters", "Done", "Save"). */
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** A request in flight: a spinner in the circle. */
  busy?: boolean;
  /** What happens, or why it is disabled ("Tick the agreement to continue"). */
  accessibilityHint?: string;
  testID?: string;
}

export function SheetConfirmButton({ label, onPress, disabled = false, busy = false, accessibilityHint, testID }: Props) {
  const theme = useTheme();
  const { diameter, hitBox } = roundButtonMetrics(RoundButtonSizes.Regular);
  // Busy wins over disabled: a verb in flight keeps its gold.
  const muted = disabled && !busy;
  const pressable = !disabled && !busy;
  const ink = muted ? theme.text.tertiary : theme.accentContrast;
  return (
    <Pressable
      onPress={onPress}
      disabled={!pressable}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !pressable, busy }}
      testID={testID}
      style={{ width: hitBox, height: hitBox, alignItems: 'center', justifyContent: 'center' }}
    >
      {({ pressed }) => (
        <AccentSurface
          cornerRadius={diameter / 2}
          pressed={pressed}
          disabled={muted}
          interactive={pressable}
          style={{ width: diameter, height: diameter, alignItems: 'center', justifyContent: 'center' }}
        >
          <View style={{ opacity: busy ? 0 : 1 }}>
            <IconSymbol name="checkmark" size={CHECK_GLYPH_SIZE} weight="bold" color={ink} />
          </View>
          {busy ? (
            <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
              <ActivityIndicator size="small" color={ink} />
            </View>
          ) : null}
        </AccentSurface>
      )}
    </Pressable>
  );
}
