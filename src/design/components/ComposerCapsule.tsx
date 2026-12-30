import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import { MaterialSurface } from '@/components/ui/chrome-material';

// =============================================================================
// ComposerCapsule — the chat composer's capsule (DESIGN.md, Messages): the
// quoted reply, the text field and the send disc in one piece that floats
// over the conversation, as Messages' field does. The `composer` glass tone:
// the system's regular Liquid Glass on iOS 26+ with a near-opaque veil, so
// the typed text, the muted placeholder and the quote hold AA over any
// bubble that scrolls beneath it; the solid surface with its float shadow on
// Android, older iOS and with Reduce Transparency. It only holds controls
// (the field and the send disc), so it is not a touch target itself.
// =============================================================================

export interface ComposerCapsuleProps {
  /** A capsule while it holds one line; the screen's composer metrics. */
  cornerRadius: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

export function ComposerCapsule({ cornerRadius, style, children }: ComposerCapsuleProps) {
  return (
    <MaterialSurface tone="composer" cornerRadius={cornerRadius} shadow="float" style={style}>
      {children}
    </MaterialSurface>
  );
}
