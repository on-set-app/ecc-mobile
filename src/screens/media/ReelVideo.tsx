import { useEvent, useEventListener } from 'expo';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Animated,
  AppState,
  Pressable,
  StyleSheet,
  View,
  type AccessibilityActionEvent,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Text } from '@/src/design/components';
import { color, motion, space } from '@/src/design/tokens';
import { REEL_PLAYBACK } from '@/src/lib/reel-playback';

import { MediaChromeButton } from './MediaChromeButton';
import { PauseMark, PlayMark, ReplayMark, SpeakerMark } from './ReelGlyphs';
import { configureReelPlayer, seekReel, setReelMuted } from './reel-player';
import { ReelTimeline } from './ReelTimeline';

// =============================================================================
// ReelVideo — one full-bleed video page with reel controls.
// -----------------------------------------------------------------------------
// Shared by the vertical ReelViewer (self-tapes, showreel) and the video
// pages of the horizontal MediaViewerModal (gallery, application media).
//
// Only the ACTIVE page creates an expo-video player; every other page is a
// poster. Paging away or closing unmounts the player, which stops playback
// and releases the codec, so a viewer never holds more than one (Android).
//
// Controls, all custom (no native controls):
//   - tap anywhere: pause / play. Paused shows a persistent play mark (state
//     is never carried by motion alone); resuming flashes a pause mark.
//   - bottom: caption at the start, mute at the end, then the scrubbable
//     timeline with elapsed / total time.
//   - at the end: a Replay button. No loop (see reel-player.ts for why).
// Video is contain-fit, so a portrait self-tape fills a phone and a
// landscape one letterboxes. Media is never mirrored in Arabic.
// =============================================================================

export interface ReelCaption {
  /** The person on the tape, e.g. the talent's name. */
  readonly title?: string;
  /** What this video is, e.g. "Self-tape 1 of 2 · Submitted 24 Nov". */
  readonly subtitle?: string;
}

/** Screen-reader paging between items, offered when the host pages. */
export interface ReelPaging {
  readonly onNext?: () => void;
  readonly onPrevious?: () => void;
}

export interface ReelVideoProps {
  readonly uri: string;
  readonly posterUri: string | null;
  /** Stored length; the total shown until the file's own metadata loads. */
  readonly durationMs: number | null;
  readonly width: number;
  readonly height: number;
  /** Only the active page holds a player and plays. */
  readonly active: boolean;
  readonly muted: boolean;
  readonly onToggleMute: () => void;
  /** Fires the first time this page actually starts playing (once per mount). */
  readonly onFirstPlay?: () => void;
  /** Inactive pages: tapping the poster makes this page active. */
  readonly onActivate?: () => void;
  /** The host can lock its own pager while the timeline is being dragged. */
  readonly onScrubbingChange?: (scrubbing: boolean) => void;
  readonly caption?: ReelCaption;
  /** Bottom safe-area inset; the controls sit above it. */
  readonly bottomInset: number;
  readonly paging?: ReelPaging;
}

/** Overlay text grows with Dynamic Type up to this, then the video keeps the room. */
const REEL_OVERLAY_MAX_SCALE = 2;
const CENTRE_DISC = 72;
const CENTRE_GLYPH = 32;
const SCRIM_HEIGHT = 200;
const PAUSE_FLASH_FADE_MS = motion.duration.base;

type Intent = 'play' | 'pause';

export function ReelVideo(props: ReelVideoProps) {
  // A failed load retries by remounting the active page with a fresh player.
  const [attempt, setAttempt] = useState(0);
  if (!props.active) return <ReelPoster {...props} />;
  return <ActiveReel key={attempt} {...props} onRetry={() => setAttempt((n) => n + 1)} />;
}

// -----------------------------------------------------------------------------
// Inactive page: poster + caption, so the neighbour slides in looking right.
// -----------------------------------------------------------------------------

function ReelPoster({ posterUri, width, height, caption, bottomInset, onActivate }: ReelVideoProps) {
  const { t } = useTranslation();
  return (
    <View style={{ width, height, backgroundColor: color.slateInk }}>
      <Poster uri={posterUri} width={width} height={height} />
      {onActivate ? (
        <Pressable
          onPress={onActivate}
          accessibilityRole="button"
          accessibilityLabel={t('reel.playA11y')}
          style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}
        >
          <CentreDisc>
            <PlayMark size={CENTRE_GLYPH} />
          </CentreDisc>
        </Pressable>
      ) : null}
      {caption ? (
        <BottomChrome bottomInset={bottomInset}>
          <CaptionBlock caption={caption} />
        </BottomChrome>
      ) : null}
    </View>
  );
}

// -----------------------------------------------------------------------------
// Active page: the player and its controls.
// -----------------------------------------------------------------------------

function ActiveReel({
  uri,
  posterUri,
  durationMs,
  width,
  height,
  muted,
  onToggleMute,
  onFirstPlay,
  onScrubbingChange,
  caption,
  bottomInset,
  paging,
  onRetry,
}: ReelVideoProps & { readonly onRetry: () => void }) {
  const { t } = useTranslation();
  const player = useVideoPlayer({ uri }, (created) => configureReelPlayer(created, muted));
  const { status } = useEvent(player, 'statusChange', { status: player.status });

  const [intent, setIntent] = useState<Intent>('play');
  const [ended, setEnded] = useState(false);
  const [scrubbing, setScrubbing] = useState(false);
  // Each resume by tap bumps the token, remounting the brief pause mark.
  const [flashToken, setFlashToken] = useState(0);
  const firstPlayFired = useRef(false);
  const playingBeforeScrub = useRef(false);

  useEventListener(player, 'playingChange', ({ isPlaying }) => {
    if (!isPlaying) return;
    setIntent('play');
    setEnded(false);
    if (!firstPlayFired.current) {
      firstPlayFired.current = true;
      onFirstPlay?.();
    }
  });
  useEventListener(player, 'playToEnd', () => {
    setEnded(true);
    setIntent('pause');
  });
  // The setup starts playback before the listeners above subscribe (they
  // attach in an effect); catch a start that beat them. The ref keeps it
  // to one call per mount either way.
  useEffect(() => {
    if (player.playing && !firstPlayFired.current) {
      firstPlayFired.current = true;
      onFirstPlay?.();
    }
  }, [player, onFirstPlay]);

  useEffect(() => {
    setReelMuted(player, muted);
  }, [player, muted]);

  // Leaving the app pauses the tape (expo-video does too; pausing here makes
  // sure the play mark never sits over a video that kept playing).
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next !== 'background') return;
      setIntent('pause');
      player.pause();
    });
    return () => subscription.remove();
  }, [player]);

  const play = () => {
    setIntent('play');
    player.play();
  };
  const replay = () => {
    setEnded(false);
    setIntent('play');
    player.replay();
  };
  const togglePlayback = () => {
    if (ended) {
      replay();
      return;
    }
    if (intent === 'play') {
      setIntent('pause');
      player.pause();
      return;
    }
    play();
    setFlashToken((n) => n + 1);
  };

  const onScrubStart = () => {
    playingBeforeScrub.current = intent === 'play' && !ended;
    setScrubbing(true);
    onScrubbingChange?.(true);
    player.pause();
  };
  const onScrubEnd = (seconds: number) => {
    seekReel(player, seconds);
    setEnded(false);
    setScrubbing(false);
    onScrubbingChange?.(false);
    if (playingBeforeScrub.current) {
      play();
    } else {
      setIntent('pause');
    }
  };

  const failed = status === 'error';
  const surfaceLabel = ended
    ? t('reel.replay')
    : intent === 'play'
      ? t('reel.pauseA11y')
      : t('reel.playA11y');
  const pagingActions = [
    ...(paging?.onNext ? [{ name: 'next', label: t('reel.nextA11y') }] : []),
    ...(paging?.onPrevious ? [{ name: 'previous', label: t('reel.previousA11y') }] : []),
  ];
  const onSurfaceAction = (event: AccessibilityActionEvent) => {
    if (event.nativeEvent.actionName === 'next') paging?.onNext?.();
    if (event.nativeEvent.actionName === 'previous') paging?.onPrevious?.();
  };

  return (
    <View style={{ width, height, backgroundColor: color.slateInk }} onMagicTap={togglePlayback}>
      <Poster uri={posterUri} width={width} height={height} />
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <VideoView
          player={player}
          style={{ width, height }}
          contentFit="contain"
          nativeControls={false}
          // The page moves under the finger (paging, dismiss); a TextureView
          // follows transforms on Android, a SurfaceView does not.
          surfaceType="textureView"
          allowsPictureInPicture={false}
          fullscreenOptions={{ enable: false }}
        />
      </View>

      <Pressable
        onPress={togglePlayback}
        disabled={failed}
        accessibilityRole="button"
        accessibilityLabel={surfaceLabel}
        accessibilityActions={pagingActions}
        onAccessibilityAction={onSurfaceAction}
        style={StyleSheet.absoluteFill}
      />

      <View
        pointerEvents="box-none"
        style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}
      >
        {failed ? (
          <LoadFailed onRetry={onRetry} />
        ) : ended ? (
          <ReplayButton onPress={replay} />
        ) : intent === 'pause' && !scrubbing ? (
          <CentreDisc>
            <PlayMark size={CENTRE_GLYPH} />
          </CentreDisc>
        ) : intent === 'play' && flashToken > 0 ? (
          <PauseFlash key={flashToken} />
        ) : null}
        {!failed && intent === 'play' && status === 'loading' ? <DelayedSpinner /> : null}
      </View>

      <BottomChrome bottomInset={bottomInset}>
        <View pointerEvents="box-none" style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space[3] }}>
          {caption ? <CaptionBlock caption={caption} /> : <View style={{ flex: 1 }} />}
          <MediaChromeButton
            onPress={onToggleMute}
            accessibilityLabel={muted ? t('reel.unmuteA11y') : t('reel.muteA11y')}
          >
            <SpeakerMark size={18} muted={muted} />
          </MediaChromeButton>
        </View>
        {failed ? null : (
          <ReelTimeline
            player={player}
            fallbackDurationMs={durationMs}
            ended={ended}
            onScrubStart={onScrubStart}
            onScrubEnd={onScrubEnd}
          />
        )}
      </BottomChrome>
    </View>
  );
}

// -----------------------------------------------------------------------------
// Pieces
// -----------------------------------------------------------------------------

function Poster({ uri, width, height }: { uri: string | null; width: number; height: number }) {
  if (!uri) return null;
  return (
    <Image
      source={{ uri }}
      style={{ position: 'absolute', top: 0, start: 0, width, height }}
      contentFit="contain"
      cachePolicy="memory-disk"
      accessible={false}
    />
  );
}

function CentreDisc({ children }: { children: ReactNode }) {
  return (
    <View
      pointerEvents="none"
      style={{
        width: CENTRE_DISC,
        height: CENTRE_DISC,
        borderRadius: CENTRE_DISC / 2,
        backgroundColor: color.scrim.overlay,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {children}
    </View>
  );
}

/** The pause mark shown briefly after a tap resumes playback. */
function PauseFlash() {
  const reduceMotion = useReducedMotion();
  const [opacity] = useState(() => new Animated.Value(1));
  const [done, setDone] = useState(false);

  useEffect(() => {
    // Reduce Motion: the mark simply disappears after the same time.
    if (reduceMotion) {
      const timer = setTimeout(() => setDone(true), REEL_PLAYBACK.TAP_GLYPH_MS);
      return () => clearTimeout(timer);
    }
    const animation = Animated.sequence([
      Animated.delay(REEL_PLAYBACK.TAP_GLYPH_MS - PAUSE_FLASH_FADE_MS),
      Animated.timing(opacity, {
        toValue: 0,
        duration: PAUSE_FLASH_FADE_MS,
        useNativeDriver: true,
      }),
    ]);
    animation.start(({ finished }) => {
      if (finished) setDone(true);
    });
    return () => animation.stop();
  }, [opacity, reduceMotion]);

  if (done) return null;
  return (
    <Animated.View pointerEvents="none" style={{ opacity }}>
      <CentreDisc>
        <PauseMark size={CENTRE_GLYPH} />
      </CentreDisc>
    </Animated.View>
  );
}

/** Buffering: a spinner only if loading takes longer than a beat. */
function DelayedSpinner() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShown(true), motion.duration.skeletonDelay);
    return () => clearTimeout(timer);
  }, []);
  if (!shown) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
      <ActivityIndicator color={color.onMedia.primary} size="large" />
    </View>
  );
}

function ReplayButton({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('reel.replay')}
      style={({ pressed }) => ({ alignItems: 'center', gap: space[2], opacity: pressed ? 0.7 : 1 })}
    >
      <CentreDisc>
        <ReplayMark size={CENTRE_GLYPH} />
      </CentreDisc>
      <Text
        variant="label"
        compact
        accessible={false}
        style={{ color: color.onMedia.primary }}
      >
        {t('reel.replay')}
      </Text>
    </Pressable>
  );
}

function LoadFailed({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={{ alignItems: 'center', gap: space[3], paddingHorizontal: space[8] }}>
      <Text
        variant="body"
        align="center"
        maxFontSizeMultiplier={REEL_OVERLAY_MAX_SCALE}
        style={{ color: color.onMedia.primary }}
      >
        {t('reel.loadFailed')}
      </Text>
      <Pressable
        onPress={onRetry}
        accessibilityRole="button"
        style={({ pressed }) => ({
          minHeight: 48,
          paddingHorizontal: space[4],
          justifyContent: 'center',
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <Text variant="label" compact style={{ color: color.onMedia.primary }}>
          {t('reel.retry')}
        </Text>
      </Pressable>
    </View>
  );
}

function BottomChrome({ bottomInset, children }: { bottomInset: number; children: ReactNode }) {
  return (
    <>
      <BottomScrim height={SCRIM_HEIGHT + bottomInset} />
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          start: 0,
          end: 0,
          bottom: 0,
          paddingHorizontal: space[4],
          paddingBottom: bottomInset + space[2],
          gap: space[1],
        }}
      >
        {children}
      </View>
    </>
  );
}

/** The media scrim (the one gradient DESIGN.md allows), so white text reads on any frame. */
function BottomScrim({ height }: { height: number }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', start: 0, end: 0, bottom: 0, height }}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="reelScrim" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={color.slateInk} stopOpacity={0} />
            <Stop offset="1" stopColor={color.slateInk} stopOpacity={0.7} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#reelScrim)" />
      </Svg>
    </View>
  );
}

function CaptionBlock({ caption }: { caption: ReelCaption }) {
  const label = [caption.title, caption.subtitle].filter(Boolean).join(', ');
  return (
    <View
      accessible
      accessibilityLabel={label}
      pointerEvents="none"
      style={{ flex: 1, gap: 2, paddingBottom: space[2] }}
    >
      {caption.title ? (
        <Text
          variant="headline"
          numberOfLines={2}
          uiDirection
          maxFontSizeMultiplier={REEL_OVERLAY_MAX_SCALE}
          style={{ color: color.onMedia.primary }}
        >
          {caption.title}
        </Text>
      ) : null}
      {caption.subtitle ? (
        <Text
          variant="footnote"
          numberOfLines={2}
          maxFontSizeMultiplier={REEL_OVERLAY_MAX_SCALE}
          style={{ color: color.onMedia.secondary }}
        >
          {caption.subtitle}
        </Text>
      ) : null}
    </View>
  );
}
