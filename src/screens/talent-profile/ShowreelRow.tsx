import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import type { MediaAssetView } from '@/src/shared/dto/media';

import { formatDuration, PlayGlyph } from './MediaGallery';

// =============================================================================
// ShowreelRow — the profile's designated showreel as a prominent play row
// (ON-SET Phase 4 §1.3). Rendered when the gallery contains an isShowreel
// VIDEO; tapping opens the shared MediaViewerModal at that asset, so
// playback happens "inside the profile" exactly like any gallery video.
// =============================================================================

interface Props {
  readonly asset: MediaAssetView;
  readonly onOpen: () => void;
}

export function ShowreelRow({ asset, onOpen }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();

  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={t('profile.showreel.label', { defaultValue: 'Showreel' })}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: theme.border,
        backgroundColor: theme.surface,
        paddingHorizontal: space[4],
        paddingVertical: space[3],
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <PlayGlyph size={40} />
      <View style={{ flex: 1 }}>
        <Text variant="body" tone="primary" weight="700" compact>
          {t('profile.showreel.label', { defaultValue: 'Showreel' })}
        </Text>
        <Text variant="caption" tone="tertiary" numberOfLines={1}>
          {t('profile.showreel.sub', {
            defaultValue: '60 seconds · plays inside the profile',
          })}
        </Text>
      </View>
      {asset.durationMs !== null ? (
        <View
          style={{
            paddingHorizontal: space[2],
            paddingVertical: 2,
            borderRadius: radius.pill,
            backgroundColor: theme.chip,
          }}
        >
          <Text variant="caption" tone="secondary" weight="600" compact>
            {formatDuration(asset.durationMs)}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}
