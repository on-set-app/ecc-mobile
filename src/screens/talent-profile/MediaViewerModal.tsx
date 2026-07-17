import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FlatList,
  Modal,
  Pressable,
  View,
  useWindowDimensions,
  type ViewToken,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import type { MediaAssetView } from '@/src/shared/dto/media';

import { PlayGlyph } from './MediaGallery';

// =============================================================================
// MediaViewerModal — full-screen dark pager over the gallery.
// -----------------------------------------------------------------------------
// Horizontal paging FlatList: photos contain-fit, videos play via
// expo-video with native controls. The expo-video player is only
// instantiated for the ACTIVE page (inactive pages render the poster) so
// swiping through a 15-item gallery never holds more than one Android
// codec. Swiping away from a video unmounts its player → playback stops.
// =============================================================================

interface Props {
  readonly media: MediaAssetView[];
  readonly initialIndex: number;
  readonly visible: boolean;
  readonly onClose: () => void;
}

const VIEWABILITY_CONFIG = { itemVisiblePercentThreshold: 60 } as const;

export function MediaViewerModal({ media, initialIndex, visible, onClose }: Props) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [activeIndex, setActiveIndex] = useState(initialIndex);

  // Track the visible page to gate video-player creation. Kept in a ref
  // callback (FlatList requires a stable identity).
  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: ViewToken[] }) => {
      const first = viewableItems[0];
      if (first?.index != null) setActiveIndex(first.index);
    },
  ).current;

  const renderItem = useCallback(
    ({ item, index }: { item: MediaAssetView; index: number }) => (
      <View style={{ width, height, alignItems: 'center', justifyContent: 'center' }}>
        {item.kind === 'VIDEO' ? (
          index === activeIndex ? (
            <ActiveVideo uri={item.url} width={width} height={height} />
          ) : (
            <VideoPoster item={item} width={width} height={height} />
          )
        ) : (
          <Image
            source={{ uri: item.url }}
            style={{ width, height }}
            contentFit="contain"
            cachePolicy="memory-disk"
            transition={150}
          />
        )}
      </View>
    ),
    [activeIndex, width, height],
  );

  return (
    <Modal
      visible={visible}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={{ flex: 1, backgroundColor: '#000000' }}>
        <FlatList
          data={media}
          horizontal
          pagingEnabled
          keyExtractor={(m) => m.id}
          renderItem={renderItem}
          initialScrollIndex={Math.min(initialIndex, Math.max(media.length - 1, 0))}
          getItemLayout={(_, index) => ({
            length: width,
            offset: width * index,
            index,
          })}
          windowSize={3}
          maxToRenderPerBatch={2}
          removeClippedSubviews
          showsHorizontalScrollIndicator={false}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={VIEWABILITY_CONFIG}
        />

        {/* Top chrome: close + position indicator. */}
        <View
          style={{
            position: 'absolute',
            top: insets.top + space[2],
            start: space[4],
            end: space[4],
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Pressable
            onPress={onClose}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t('profile.gallery.closeViewerA11y', {
              defaultValue: 'Close media viewer',
            })}
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              backgroundColor: 'rgba(255,255,255,0.14)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
              <Path
                d="M6 6 L18 18 M18 6 L6 18"
                stroke="#FFFFFF"
                strokeWidth={2.2}
                strokeLinecap="round"
              />
            </Svg>
          </Pressable>
          <Text variant="label" weight="600" compact style={{ color: 'rgba(255,255,255,0.85)' }}>
            {activeIndex + 1} / {media.length}
          </Text>
        </View>
      </View>
    </Modal>
  );
}

/**
 * Only mounted for the active page — mounting creates the native player,
 * unmounting (swipe away / close) releases it and stops playback.
 */
function ActiveVideo({ uri, width, height }: { uri: string; width: number; height: number }) {
  const player = useVideoPlayer({ uri }, (p) => {
    p.play();
  });
  return (
    <VideoView
      player={player}
      style={{ width, height }}
      contentFit="contain"
      nativeControls
      allowsFullscreen={false}
    />
  );
}

function VideoPoster({
  item,
  width,
  height,
}: {
  item: MediaAssetView;
  width: number;
  height: number;
}) {
  return (
    <View style={{ width, height, alignItems: 'center', justifyContent: 'center' }}>
      {item.thumbUrl ? (
        <Image
          source={{ uri: item.thumbUrl }}
          style={{ width, height, position: 'absolute' }}
          contentFit="contain"
        />
      ) : null}
      <PlayGlyph size={56} />
    </View>
  );
}
