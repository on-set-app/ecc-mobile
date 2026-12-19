import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Text } from '@/src/design/components';
import { color, radius } from '@/src/design/tokens';

// =============================================================================
// Media badges shared by the profile and the gallery editor: the photo age
// badge, the play mark on a video poster, and the m:ss duration text.
// =============================================================================

/**
 * "Nmo" freshness overlay for photo tiles — dark pill at a logical corner
 * (flips in RTL). Defaults to bottom-start; the GalleryManager passes
 * other corners where that spot hosts the reorder controls.
 */
export function AgeBadge({
  months,
  position = { bottom: 4, start: 4 },
}: {
  months: number;
  position?: { top?: number; bottom?: number; start?: number; end?: number };
}) {
  const { t } = useTranslation();
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        ...position,
        paddingHorizontal: 6,
        paddingVertical: 1,
        borderRadius: radius.pill,
        backgroundColor: color.scrim.overlay,
      }}
    >
      <Text variant="caption" compact style={{ color: color.onMedia.primary }}>
        {t('profile.gallery.ageBadge', { defaultValue: '{{count}} months old', count: months })}
      </Text>
    </View>
  );
}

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
