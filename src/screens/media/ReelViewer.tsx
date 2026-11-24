import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Animated,
  Modal,
  StyleSheet,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { color, space } from '@/src/design/tokens';
import { useLayoutDirection } from '@/src/i18n/layout-direction-context';

import { MediaChromeButton } from './MediaChromeButton';
import { CloseGlyph } from './ReelGlyphs';
import { ReelVideo, type ReelCaption } from './ReelVideo';
import { useReelGestures } from './useReelGestures';

// =============================================================================
// ReelViewer — full-screen, reels-style video viewer.
// -----------------------------------------------------------------------------
// Opens over the current screen on black with a light status bar. Each item
// fills the screen (contain-fit, so a portrait self-tape fills a phone) and
// autoplays; with more than one item, a vertical swipe pages between them
// (the next page autoplays, the one left behind is unmounted and stops).
// Swipe down on the first item, the close button at the top leading edge,
// Android Back and the VoiceOver escape gesture all close it.
//
// Pages are stacked at i × pageHeight inside one translated container, and
// only the current page and its two neighbours render; only the current one
// holds a player (ReelVideo). Every open starts fresh: the stage below is a
// child of the Modal, so it unmounts on close.
// =============================================================================

export interface ReelItem {
  readonly id: string;
  readonly videoUrl: string;
  readonly posterUrl: string | null;
  readonly durationMs: number | null;
  readonly caption?: ReelCaption;
}

export interface ReelViewerProps {
  readonly items: readonly ReelItem[];
  /** Page to open at; clamped into range. */
  readonly initialIndex: number;
  readonly visible: boolean;
  readonly onClose: () => void;
  /**
   * Fires when an item actually starts playing for the first time on its
   * page. Paging away and back fires again; callers that need once per item
   * (the producer's watched receipt) dedupe by id.
   */
  readonly onItemFirstPlay?: (item: ReelItem) => void;
}

export function ReelViewer({ items, initialIndex, visible, onClose, onItemFirstPlay }: ReelViewerProps) {
  // A transparent modal with nothing in it would swallow every touch.
  const open = visible && items.length > 0;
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
      {open ? (
        <ReelStage
          items={items}
          initialIndex={initialIndex}
          onClose={onClose}
          onItemFirstPlay={onItemFirstPlay}
        />
      ) : null}
    </Modal>
  );
}

function clampIndex(index: number, count: number): number {
  return Math.min(Math.max(0, index), Math.max(0, count - 1));
}

function ReelStage({
  items,
  initialIndex,
  onClose,
  onItemFirstPlay,
}: Omit<ReelViewerProps, 'visible'>) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  // The Modal is its own native root: set the direction on it explicitly so
  // start / end resolve the same way as in the app behind it.
  const direction = useLayoutDirection();
  const reduceMotion = useReducedMotion();
  const [size, setSize] = useState({ width: window.width, height: window.height });
  const [pageIndex, setIndex] = useState(() => clampIndex(initialIndex, items.length));
  // Stay in range if the host's list shrinks while the viewer is open.
  const index = clampIndex(pageIndex, items.length);
  const [muted, setMuted] = useState(false);

  const gestures = useReelGestures({
    count: items.length,
    index,
    pageHeight: size.height,
    reduceMotion,
    onIndexChange: setIndex,
    onDismiss: onClose,
  });

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width !== size.width || height !== size.height) setSize({ width, height });
  };

  const paging = {
    onNext: index < items.length - 1 ? () => gestures.goTo(index + 1) : undefined,
    onPrevious: index > 0 ? () => gestures.goTo(index - 1) : undefined,
  };
  const rendered = [index - 1, index, index + 1].filter((i) => i >= 0 && i < items.length);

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
          overflow: 'hidden',
          opacity: gestures.stageOpacity,
          transform: [{ translateY: gestures.dismissTranslateY }],
        }}
      >
        <Animated.View
          style={{
            position: 'absolute',
            top: 0,
            start: 0,
            width: size.width,
            // Tall enough to contain every page, so touches on any page land
            // inside its parent's bounds (Android hit-testing).
            height: size.height * items.length,
            transform: [{ translateY: gestures.pagesTranslateY }],
          }}
        >
          {rendered.map((i) => {
            const item = items[i];
            const isCurrent = i === index;
            return (
              <View
                key={item.id}
                accessibilityElementsHidden={!isCurrent}
                importantForAccessibility={isCurrent ? 'auto' : 'no-hide-descendants'}
                style={{
                  position: 'absolute',
                  top: i * size.height,
                  start: 0,
                  width: size.width,
                  height: size.height,
                }}
              >
                <ReelVideo
                  uri={item.videoUrl}
                  posterUri={item.posterUrl}
                  durationMs={item.durationMs}
                  width={size.width}
                  height={size.height}
                  active={isCurrent}
                  muted={muted}
                  onToggleMute={() => setMuted((value) => !value)}
                  onFirstPlay={onItemFirstPlay ? () => onItemFirstPlay(item) : undefined}
                  caption={item.caption}
                  bottomInset={insets.bottom}
                  paging={isCurrent ? paging : undefined}
                />
              </View>
            );
          })}
        </Animated.View>

        {/* Close, at the top leading edge. */}
        <View style={{ position: 'absolute', top: insets.top + space[2], start: space[2] }}>
          <MediaChromeButton onPress={onClose} accessibilityLabel={t('reel.closeA11y')}>
            <CloseGlyph size={16} />
          </MediaChromeButton>
        </View>
      </Animated.View>
    </View>
  );
}
