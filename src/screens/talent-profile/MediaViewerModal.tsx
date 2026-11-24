import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Animated,
  FlatList,
  Modal,
  StyleSheet,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type ListViewToken,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/src/design/components';
import { color, space } from '@/src/design/tokens';
import { useLayoutDirection } from '@/src/i18n/layout-direction-context';
import { MediaChromeButton } from '@/src/screens/media/MediaChromeButton';
import { CloseGlyph } from '@/src/screens/media/ReelGlyphs';
import { ReelVideo } from '@/src/screens/media/ReelVideo';
import { useReelGestures } from '@/src/screens/media/useReelGestures';
import type { MediaAssetView } from '@/src/shared/dto/media';

// =============================================================================
// MediaViewerModal — full-screen dark pager over the gallery.
// -----------------------------------------------------------------------------
// Horizontal paging FlatList: photos contain-fit; videos are ReelVideo pages
// (full-bleed, custom reel controls, no native controls), the same player
// the vertical ReelViewer uses for self-tapes and the showreel. ReelVideo
// only creates an expo-video player for the ACTIVE page (inactive pages show
// the poster), so swiping through a 15-item gallery never holds more than
// one Android codec, and swiping away from a video stops it.
//
// Close: the button at the top leading edge, swipe down (a fade under Reduce
// Motion), Android Back, or the VoiceOver escape gesture. The stage is a
// child of the Modal, so every open starts fresh at `initialIndex`.
// =============================================================================

interface Props {
  readonly media: MediaAssetView[];
  readonly initialIndex: number;
  readonly visible: boolean;
  readonly onClose: () => void;
}

const VIEWABILITY_CONFIG = { itemVisiblePercentThreshold: 60 } as const;

export function MediaViewerModal({ media, initialIndex, visible, onClose }: Props) {
  // A transparent modal with nothing in it would swallow every touch.
  const open = visible && media.length > 0;
  return (
    <Modal
      visible={open}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      supportedOrientations={['portrait']}
      onRequestClose={onClose}
    >
      {open ? <MediaStage media={media} initialIndex={initialIndex} onClose={onClose} /> : null}
    </Modal>
  );
}

function MediaStage({ media, initialIndex, onClose }: Omit<Props, 'visible'>) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  // The Modal is its own native root: set the direction explicitly.
  const direction = useLayoutDirection();
  const reduceMotion = useReducedMotion();
  const [size, setSize] = useState({ width: window.width, height: window.height });
  const startIndex = Math.min(Math.max(initialIndex, 0), media.length - 1);
  const [activeIndex, setActiveIndex] = useState(startIndex);
  const [muted, setMuted] = useState(false);
  // While the video timeline is dragged, the pager must not page.
  const [scrubbing, setScrubbing] = useState(false);
  const listRef = useRef<FlatList<MediaAssetView>>(null);

  // Swipe down to dismiss; there is no vertical paging here (count 1).
  const gestures = useReelGestures({
    count: 1,
    index: 0,
    pageHeight: size.height,
    reduceMotion,
    dismissOnly: true,
    onIndexChange: () => {},
    onDismiss: onClose,
  });

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width !== size.width || height !== size.height) setSize({ width, height });
  };

  // Track the visible page to gate video-player creation. FlatList requires
  // a stable identity for this callback.
  const [onViewableItemsChanged] = useState(
    () =>
      ({ viewableItems }: { viewableItems: ListViewToken[] }) => {
        const first = viewableItems[0];
        if (first?.index != null) setActiveIndex(first.index);
      },
  );

  const { width, height } = size;
  const renderItem = useCallback(
    ({ item, index }: { item: MediaAssetView; index: number }) => (
      <View style={{ width, height, alignItems: 'center', justifyContent: 'center' }}>
        {item.kind === 'VIDEO' ? (
          <ReelVideo
            uri={item.url}
            posterUri={item.thumbUrl}
            durationMs={item.durationMs}
            width={width}
            height={height}
            active={index === activeIndex}
            muted={muted}
            onToggleMute={() => setMuted((value) => !value)}
            // Tappable poster: viewability can fail to report (a single-item
            // list never scrolls), and a video stuck on its poster with no
            // way to start it is a dead end.
            onActivate={() => setActiveIndex(index)}
            onScrubbingChange={setScrubbing}
            bottomInset={insets.bottom}
          />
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
    [activeIndex, height, insets.bottom, muted, width],
  );

  return (
    <View
      style={{ flex: 1, direction }}
      onLayout={onLayout}
      accessibilityViewIsModal
      onAccessibilityEscape={onClose}
      {...gestures.responderProps}
    >
      <StatusBar style="light" />
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: color.slateInk, opacity: gestures.backdropOpacity },
        ]}
      />
      <Animated.View
        style={{
          flex: 1,
          opacity: gestures.stageOpacity,
          transform: [{ translateY: gestures.dismissTranslateY }],
        }}
      >
        <FlatList
          ref={listRef}
          data={media}
          horizontal
          pagingEnabled
          scrollEnabled={!scrubbing}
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

        {/* Top chrome: close at the leading edge, position at the trailing. */}
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            top: insets.top + space[2],
            start: space[2],
            end: space[4],
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <MediaChromeButton
            onPress={onClose}
            accessibilityLabel={t('profile.gallery.closeViewerA11y')}
          >
            <CloseGlyph size={16} />
          </MediaChromeButton>
          <Text variant="label" compact tabular style={{ color: color.onMedia.secondary }}>
            {activeIndex + 1} / {media.length}
          </Text>
        </View>
      </Animated.View>
    </View>
  );
}
