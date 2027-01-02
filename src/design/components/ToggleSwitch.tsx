import { Platform, Switch, type SwitchProps } from 'react-native';

import { useTheme } from '../theme';

// =============================================================================
// ToggleSwitch — the app's one switch (DESIGN.md, Shared parts): the
// platform's own control, on in gold everywhere. On iOS the knob is left to
// the system, so on iOS 26+ it turns to glass while the finger is on it
// (Apple's own touch response for controls inside content); Android keeps a
// light knob on the same tracks.
// =============================================================================

export type ToggleSwitchProps = Omit<SwitchProps, 'trackColor' | 'thumbColor' | 'ios_backgroundColor'>;

export function ToggleSwitch(props: ToggleSwitchProps) {
  const theme = useTheme();
  return (
    <Switch
      {...props}
      trackColor={{ false: theme.chip, true: theme.accent }}
      ios_backgroundColor={theme.chip}
      // A painted knob would hide the system's glass knob on iOS.
      thumbColor={Platform.OS === 'android' ? theme.surface : undefined}
    />
  );
}
