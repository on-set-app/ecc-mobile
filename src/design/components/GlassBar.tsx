import { StyleSheet, View, type ViewProps } from 'react-native';

import { blur as blurTokens } from '../tokens';
import { useTheme } from '../theme';

interface Props extends ViewProps {
  /** @deprecated Blur is gone in ON-SET — accepted for compatibility, ignored. */
  intensity?: keyof typeof blurTokens;
  position?: 'top' | 'bottom';
}

/**
 * @deprecated ON-SET is flat — this now renders an opaque `theme.surface`
 * bar with a hairline `theme.border` on its content edge (no BlurView).
 * Kept so existing tab-bar/header call sites keep compiling.
 */
export function GlassBar({
  intensity: _intensity = 'md',
  position = 'bottom',
  style,
  children,
  ...rest
}: Props) {
  const theme = useTheme();
  const borderKey = position === 'bottom' ? 'borderTopWidth' : 'borderBottomWidth';
  const borderColorKey = position === 'bottom' ? 'borderTopColor' : 'borderBottomColor';

  return (
    <View
      {...rest}
      style={[
        {
          backgroundColor: theme.surface,
          [borderKey]: StyleSheet.hairlineWidth,
          [borderColorKey]: theme.border,
        } as any,
        style,
      ]}
    >
      {children}
    </View>
  );
}
