import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import { MaterialSurface } from '@/components/ui/chrome-material';

import { radius } from '../tokens';

// =============================================================================
// MediaPanel — the frosted panel laid over a photo (Welcome). Dark warm glass
// with a light rim, the same in light and dark; its solid twin under Reduce
// Transparency, Increase Contrast, on Android and older iOS. It carries the
// `onMedia` inks and the `media` buttons; scripts/check-contrast.ts holds
// them to AA over a black and a white photo.
// =============================================================================

export function MediaPanel({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return (
    <MaterialSurface tone="mediaPanel" cornerRadius={radius.panel} shadow="panel" style={style}>
      {children}
    </MaterialSurface>
  );
}
