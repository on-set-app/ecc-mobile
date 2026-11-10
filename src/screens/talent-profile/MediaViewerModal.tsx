import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FlatList,
  Modal,
  Pressable,
  View,
  useWindowDimensions,
  type ListViewToken,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/src/design/components';
import { color, MIN_TOUCH_TARGET, space } from '@/src/design/tokens';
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
//
// `activeIndex` MUST resync to `initialIndex` on every open: only the
// <Modal> subtree unmounts on close, this component stays mounted, so a
// stale index from the previous session would gate the player onto the
// wrong page (Showreel opens at a non-zero index) and desync the counter.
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
  const lastIndex = Math.max(media.length - 1, 0);
  const startIndex = Math.min(Math.max(initialIndex, 0), lastIndex);
  const [activeIndex, setActiveIndex] = useState(startIndex);
  const listRef = useRef<FlatList<MediaAssetView>>(null);

  // Every open starts at `initialIndex` — both the gate state and the
  // pager position. Without this, reopening at a different index kept the
  // previous session's page active (poster instead of player, wrong "n/N").
  const [openedAt, setOpenedAt] = useState<number | null>(visible ? startIndex : null);
  const openKey = visible ? startIndex : null;
  if (openKey !== openedAt) {
    setOpenedAt(openKey);
    if (openKey !== null) setActiveIndex(openKey);
  }
  useEffect(() => {
    if (!visible) return;
    // The list remounts with `initialScrollIndex`, but scroll explicitly so
    // an already-mounted list (Fast Refresh, platform quirks) also corrects.
    listRef.current?.scrollToIndex({ index: startIndex, animated: false });
  }, [visible, startIndex]);

  // Track the visible page to gate video-player creation. Kept in a ref
  // callback (FlatList requires a stable identity).
  const [onViewableItemsChanged] = useState(
    () =>
      ({ viewableItems }: { viewableItems: ListViewToken[] }) => {
        const first = viewableItems[0];
        if (first?.index != null) setActiveIndex(first.index);
      },
  );

  const renderItem = useCallback(
    ({ item, index }: { item: MediaAssetView; index: number }) => (
      <View style={{ width, height, alignItems: 'center', justifyContent: 'center' }}>
        {item.kind === 'VIDEO' ? (
          index === activeIndex ? (
            <ActiveVideo uri={item.url} width={width} height={height} />
          ) : (
            // Tappable: viewability can fail to report (a single-item list
            // never scrolls), and a showreel stuck on its poster with no
            // way to start it is a dead end.
            <VideoPoster
              item={item}
              width={width}
              height={height}
              onPress={() => setActiveIndex(index)}
            />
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
      <View style={{ flex: 1, backgroundColor: color.slateInk }}>
        <FlatList
          ref={listRef}
          data={media}
          horizontal
          pagingEnabled
          keyExtractor={(m) => m.id}
          renderItem={renderItem}
          initialScrollIndex={startIndex}
          onScrollToIndexFailed={({ index }) => {
            // getItemLayout makes this near-impossible, but a failed scroll
            // must never throw over a full-screen viewer.
            listRef.current?.scrollToOffset({ offset: width * index, animated: false });
          }}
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
          {/* 48 hit box around a 36 scrim disc (touch target, not hitSlop). */}
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t('profile.gallery.closeViewerA11y')}
            style={{
              width: MIN_TOUCH_TARGET,
              height: MIN_TOUCH_TARGET,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: color.scrim.overlay,
                borderWidth: 1,
                borderColor: color.onMedia.faint,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                <Path
                  d="M6 6 L18 18 M18 6 L6 18"
                  stroke={color.onMedia.primary}
                  strokeWidth={2.2}
                  strokeLinecap="round"
                />
              </Svg>
            </View>
          </Pressable>
          <Text variant="label" compact tabular style={{ color: color.onMedia.secondary }}>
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
      fullscreenOptions={{ enable: false }}
    />
  );
}

function VideoPoster({
  item,
  width,
  height,
  onPress,
}: {
  item: MediaAssetView;
  width: number;
  height: number;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('profile.gallery.videoTileA11y', { defaultValue: 'Play video' })}
      style={{ width, height, alignItems: 'center', justifyContent: 'center' }}
    >
      {item.thumbUrl ? (
        <Image
          source={{ uri: item.thumbUrl }}
          style={{ width, height, position: 'absolute' }}
          contentFit="contain"
        />
      ) : null}
      <PlayGlyph size={56} />
    </Pressable>
  );
}
