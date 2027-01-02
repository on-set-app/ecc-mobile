import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { color } from '@/src/design/tokens';

// =============================================================================
// Media badges shared by the profile and the gallery editor: the play mark
// on a video poster and the m:ss duration text.
// =============================================================================

export function PlayGlyph({ size }: { size: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color.scrim.overlay,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Svg width={size * 0.5} height={size * 0.5} viewBox="0 0 24 24" fill="none">
        <Path d="M8 5.5 L18.5 12 L8 18.5 Z" fill={color.onMedia.primary} />
      </Svg>
    </View>
  );
}

export function formatDuration(durationMs: number): string {
  const totalSeconds = Math.round(durationMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
