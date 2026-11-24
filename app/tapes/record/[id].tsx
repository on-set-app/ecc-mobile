import { CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BackLink, Button, Stack, Text, useToast } from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useTheme } from '@/src/design/theme';
import { color, MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';
import { safeBack } from '@/src/lib/safe-back';
import { listApplicationTapeRequests } from '@/src/lib/tape-client';
import { saveTake } from '@/src/lib/take-store';
import { withTalentRoute } from '@/src/lib/route-guard';
import { TAPES_HOME_HREF } from '@/src/screens/tape/applications-segments';
import {
  formatTakeClock,
  isTakeTooShort,
  MAX_RECORDING_BYTES,
  RECORDING_VIDEO_QUALITY,
  resolveTapeLimitSec,
} from '@/src/screens/tape/studio/recording-limits';
import { readTakesSafely } from '@/src/screens/tape/studio/safe-takes';
import { CloseGlyph, FlipCameraGlyph, SidesGlyph } from '@/src/screens/tape/studio/StudioGlyphs';
import { TAPE_MIN_TAKE_SEC } from '@/src/shared/constants/tape';
import { MEDIA_MAX_VIDEO_DURATION_MS } from '@/src/shared/dto/media';
import type { TapeRequestView } from '@/src/shared/dto/tape-request';

// =============================================================================
// Self-tape studio — record screen (ON-SET Phase 5).
// -----------------------------------------------------------------------------
// The talent records straight into the app rather than hunting for a video
// in their camera roll. Takes are saved locally (take-store) and nothing is
// uploaded from here — the review screen owns sending.
//
// Behaviours that matter and are easy to lose in a refactor:
//   - The camera hard-stops at the request's tapeLimitSec AND at a byte
//     ceiling, so a finished performance can never be rejected by the
//     upload afterwards.
//   - Leaving the screen mid-record stops and SAVES rather than discarding.
//     Someone who taps away has not agreed to lose the take they just did.
//   - Takes under TAPE_MIN_TAKE_SEC are discarded with an explanation.
//
// ON-SET 2 (pilot T-16): full-bleed camera that keeps its own chrome. Close
// leading and flip + sides grouped trailing, as glyphs on scrim pills; the
// sides read as a prompter over the frame; timecode and take number sit on
// pills above the shutter (timecode in the slate mono). The shutter and the
// REC dot are the tally red — the only red in the app.
// =============================================================================

const TICK_MS = 250;
const SHUTTER_SIZE = 76;
const SHUTTER_RING = 4;
const SHUTTER_CORE = 60;
const SHUTTER_STOP = 28;
const SHUTTER_STOP_RADIUS = 6;
const TALLY_DOT = 8;
const PROMPTER_MAX_HEIGHT = 200;

function RecordTakeScreen() {
  const { id, applicationId } = useLocalSearchParams<{
    id: string;
    applicationId?: string;
  }>();
  const { t } = useTranslation();
  const router = useRouter();
  const navigation = useNavigation();
  const toast = useToast();

  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [micPermission, requestMicPermission] = useMicrophonePermissions();

  const cameraRef = useRef<CameraView | null>(null);
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const [request, setRequest] = useState<TapeRequestView | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [showSides, setShowSides] = useState(false);
  // Takes already on this phone for the request, for the "Take N" pill.
  const [takeCount, setTakeCount] = useState(() => readTakesSafely(id).length);

  // Refs the unmount cleanup reads. State would be stale by then.
  const recordingRef = useRef(false);
  const startedAtRef = useRef(0);

  const limitSec = resolveTapeLimitSec(request?.tapeLimitSec);

  // ---- Load the request so we know the limit and can show the sides -----
  useEffect(() => {
    if (!applicationId) return;
    let cancelled = false;
    void listApplicationTapeRequests(applicationId)
      .then((rows) => {
        if (cancelled) return;
        setRequest(rows.find((r) => r.id === id) ?? null);
      })
      .catch(() => {
        // Non-fatal: the studio still records at the default limit. Failing
        // to fetch a brief must not block someone from taping.
        if (!cancelled) setRequest(null);
      });
    return () => {
      cancelled = true;
    };
  }, [applicationId, id]);

  // ---- Elapsed clock ----------------------------------------------------
  useEffect(() => {
    if (!isRecording) return;
    const timer = setInterval(() => {
      setElapsedMs(Date.now() - startedAtRef.current);
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [isRecording]);

  const persistTake = useCallback(
    (uri: string, durationMs: number): boolean => {
      if (isTakeTooShort(durationMs)) {
        toast.showError(t('tapes.studio.tooShort', { count: TAPE_MIN_TAKE_SEC }));
        return false;
      }
      try {
        saveTake(id, { uri, durationMs });
        setTakeCount((count) => count + 1);
        return true;
      } catch {
        toast.showError(t('tapes.studio.saveFailed'));
        return false;
      }
    },
    [id, t, toast],
  );

  const stopRecording = useCallback(() => {
    if (!recordingRef.current) return;
    recordingRef.current = false;
    cameraRef.current?.stopRecording();
  }, []);

  const startRecording = useCallback(async () => {
    if (recordingRef.current || !cameraRef.current) return;
    recordingRef.current = true;
    startedAtRef.current = Date.now();
    setElapsedMs(0);
    setIsRecording(true);

    try {
      const result = await cameraRef.current.recordAsync({
        maxDuration: limitSec,
        maxFileSize: MAX_RECORDING_BYTES,
      });
      const durationMs = Date.now() - startedAtRef.current;
      if (result?.uri) persistTake(result.uri, durationMs);
    } catch {
      toast.showError(t('tapes.studio.recordFailed'));
    } finally {
      recordingRef.current = false;
      setIsRecording(false);
      setElapsedMs(0);
    }
  }, [limitSec, persistTake, t, toast]);

  // ---- Auto-stop-and-save on leave --------------------------------------
  // A talent who backgrounds the app or taps back mid-take has not agreed to
  // throw the take away. stopRecording resolves recordAsync, which lands in
  // the same persist path a manual stop uses.
  useEffect(() => {
    const unsubscribe = navigation.addListener('blur', () => {
      if (recordingRef.current) stopRecording();
    });
    return unsubscribe;
  }, [navigation, stopRecording]);

  useEffect(() => stopRecording, [stopRecording]);

  // ---- Import from library (fallback) -----------------------------------
  const importFromLibrary = useCallback(async () => {
    const perms = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perms.granted) {
      toast.showError(t('tapes.studio.libraryDenied'));
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['videos'],
      videoMaxDuration: limitSec,
      quality: 0.8,
    });
    const asset = picked.assets?.[0];
    if (picked.canceled || !asset) return;

    const durationMs = asset.duration ?? 0;
    // Pre-check before anything is copied: the picker's videoMaxDuration is
    // advisory on some platforms, and a too-long file would only fail at
    // upload time.
    if (durationMs > Math.min(limitSec * 1000, MEDIA_MAX_VIDEO_DURATION_MS)) {
      toast.showError(t('tapes.studio.tooLong', { count: limitSec }));
      return;
    }
    if (persistTake(asset.uri, durationMs)) {
      router.replace({ pathname: '/tapes/review/[id]', params: { id, applicationId } });
    }
  }, [applicationId, id, limitSec, persistTake, router, t, toast]);

  const finish = useCallback(() => {
    router.replace({ pathname: '/tapes/review/[id]', params: { id, applicationId } });
  }, [applicationId, id, router]);

  // Q2.10 (T-27): the only way off this screen used to be the browser's
  // back button — every control on the permission view was part of the
  // flow. Leaving is a real answer to "may we use your camera".
  const leave = () => safeBack(router, TAPES_HOME_HREF);

  // ---- Permission gate ---------------------------------------------------
  const needsPermission = !cameraPermission?.granted || !micPermission?.granted;
  if (needsPermission) {
    // T-27: a denied prompt returned silently, so "Allow access" looked
    // broken. A permission the OS or browser will not ask for again cannot
    // be fixed from in here — say where it can be.
    const requestPermissions = async () => {
      const [camera, mic] = await Promise.all([
        requestCameraPermission(),
        requestMicPermission(),
      ]);
      if (camera.granted && mic.granted) return;
      const blocked =
        (!camera.granted && !camera.canAskAgain) || (!mic.granted && !mic.canAskAgain);
      toast.showWarning(
        blocked ? t('tapes.studio.permBlocked') : t('tapes.studio.permDenied'),
      );
    };

    return (
      <PermissionGate
        onBack={leave}
        onContinue={() => void requestPermissions()}
        onImport={() => void importFromLibrary()}
      />
    );
  }

  const elapsedSec = Math.floor(elapsedMs / 1000);
  const clock = `${formatTakeClock(elapsedSec)} / ${formatTakeClock(limitSec)}`;
  const takeLabel = t('tapes.review.takeN', { n: takeCount + 1 });

  return (
    <View style={styles.root}>
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        facing={facing}
        mode="video"
        videoQuality={RECORDING_VIDEO_QUALITY}
      />

      <SafeAreaView style={styles.overlay}>
        {/* Top: close leading; flip and sides grouped trailing. No title —
            the role rides on the slate the producer sees. */}
        <View style={styles.topRow}>
          {/* T-27: an exit from the camera too — but never mid-take, where
              it would sit next to the shutter and lose the recording. */}
          {isRecording ? (
            <View style={styles.glyphSlot} />
          ) : (
            <View style={styles.glass}>
              <GlassIconButton label={t('tapes.studio.closeA11y')} onPress={leave}>
                <CloseGlyph color={color.onMedia.primary} />
              </GlassIconButton>
            </View>
          )}
          <View style={[styles.glass, styles.glassGroup]}>
            {isRecording ? null : (
              <GlassIconButton
                label={t('tapes.studio.flip')}
                onPress={() => setFacing((f) => (f === 'front' ? 'back' : 'front'))}
              >
                <FlipCameraGlyph color={color.onMedia.primary} />
              </GlassIconButton>
            )}
            {request?.sides ? (
              <GlassIconButton
                label={showSides ? t('tapes.studio.hideSides') : t('tapes.studio.showSides')}
                selected={showSides}
                onPress={() => setShowSides((v) => !v)}
              >
                <SidesGlyph color={color.onMedia.primary} />
              </GlassIconButton>
            ) : null}
          </View>
        </View>

        {/* Sides as a prompter over the frame. */}
        {showSides && request?.sides ? (
          <View style={styles.prompter}>
            <ScrollView>
              <Text variant="title3" weight="500" style={styles.onMediaPrimary}>
                {request.sides}
              </Text>
            </ScrollView>
          </View>
        ) : null}

        {/* Framing guide — a plain centred box, not a face outline: the
            point is headroom and centring, and a silhouette would imply we
            are analysing the image, which we are not. */}
        <View pointerEvents="none" style={styles.guideWrap}>
          <View style={styles.guide} />
        </View>

        {/* Bottom: timecode + take, then the shutter row. */}
        <Stack gap={3} style={styles.controls}>
          <View style={styles.pillRow}>
            <View
              style={styles.pill}
              accessible
              accessibilityLabel={`${
                isRecording ? t('tapes.studio.rec') : t('tapes.studio.ready')
              }, ${clock}`}
            >
              {isRecording ? <View style={styles.tallyDot} /> : null}
              <Text variant="slate" compact style={styles.onMediaPrimary}>
                {clock}
              </Text>
            </View>
            <View style={styles.pill}>
              <Text variant="footnote" weight="600" compact style={styles.onMediaPrimary}>
                {takeLabel}
              </Text>
            </View>
          </View>

          <View style={styles.shutterRow}>
            <View style={styles.shutterSide} />

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                isRecording ? t('tapes.studio.stop') : t('tapes.studio.start')
              }
              onPress={() => (isRecording ? stopRecording() : void startRecording())}
              style={styles.shutter}
            >
              <View style={isRecording ? styles.shutterStop : styles.shutterGo} />
            </Pressable>

            <View style={[styles.shutterSide, styles.shutterSideEnd]}>
              {isRecording ? null : (
                <Pressable
                  accessibilityRole="button"
                  onPress={finish}
                  style={({ pressed }) => [styles.glass, styles.donePill, pressed && styles.pressed]}
                >
                  <Text variant="label" compact style={styles.onMediaPrimary}>
                    {t('tapes.studio.done')}
                  </Text>
                </Pressable>
              )}
            </View>
          </View>

          {!isRecording ? (
            <Text variant="footnote" align="center" style={styles.onMediaSecondary}>
              {t('tapes.studio.tip')}
            </Text>
          ) : null}
        </Stack>
      </SafeAreaView>
    </View>
  );
}

/** A 48 pt glyph button inside a scrim pill. Selected = filled white ring. */
function GlassIconButton({
  label,
  selected,
  onPress,
  children,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={selected === undefined ? undefined : { selected }}
      style={({ pressed }) => [
        styles.glyphButton,
        selected && styles.glyphSelected,
        pressed && styles.pressed,
      ]}
    >
      {children}
    </Pressable>
  );
}

// HIG pre-permission: explain in context, then ONE primary "Continue" that
// triggers the system prompt — never a custom "Allow access" that mimics it.
// Back sits at the top leading edge, where every other screen has it. This
// view keeps the studio's own chrome (no native header): the camera that
// follows is full-bleed.
function PermissionGate({
  onBack,
  onContinue,
  onImport,
}: {
  onBack: () => void;
  onContinue: () => void;
  onImport: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <SafeAreaView style={[styles.permissionRoot, { backgroundColor: theme.bg }]}>
      <View style={styles.permissionHeader}>
        <BackLink onPress={onBack} />
      </View>
      <Stack gap={3} style={styles.permissionBody}>
        <WithPageIllustration kind="self-tape">
          <Text variant="title1" accessibilityRole="header">
            {t('tapes.studio.permTitle')}
          </Text>
        </WithPageIllustration>
        {/* uiDirection: the Arabic copy opens with the Latin "ON-SET". */}
        <Text variant="body" tone="secondary" uiDirection>
          {t('tapes.studio.permBody')}
        </Text>
      </Stack>
      <Stack gap={2} style={styles.permissionActions}>
        <Button label={t('common.continue')} size="lg" fullWidth onPress={onContinue} />
        <Button
          label={t('tapes.studio.importInstead')}
          variant="ghost"
          fullWidth
          onPress={onImport}
        />
      </Stack>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.slateInk },
  overlay: { flex: 1 },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: space[3],
    paddingTop: space[1],
  },
  glass: { backgroundColor: color.scrim.overlay, borderRadius: radius.pill },
  glassGroup: { flexDirection: 'row' },
  glyphSlot: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET },
  glyphButton: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glyphSelected: { borderWidth: 1.5, borderColor: color.onMedia.primary },
  pressed: { opacity: 0.7 },
  prompter: {
    marginHorizontal: space[3],
    marginTop: space[3],
    padding: space[3],
    borderRadius: radius.lg,
    backgroundColor: color.scrim.overlay,
    maxHeight: PROMPTER_MAX_HEIGHT,
  },
  onMediaPrimary: { color: color.onMedia.primary },
  onMediaSecondary: { color: color.onMedia.secondary },
  guideWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  guide: {
    width: '70%',
    aspectRatio: 3 / 4,
    borderWidth: 1,
    borderColor: color.onMedia.faint,
    borderRadius: radius.lg,
  },
  controls: { paddingHorizontal: space[6], paddingBottom: space[4] },
  pillRow: { flexDirection: 'row', justifyContent: 'center', gap: space[2] },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1] + 2,
    paddingHorizontal: space[3],
    paddingVertical: space[1],
    borderRadius: radius.pill,
    backgroundColor: color.scrim.overlay,
  },
  tallyDot: {
    width: TALLY_DOT,
    height: TALLY_DOT,
    borderRadius: TALLY_DOT / 2,
    backgroundColor: color.tally,
  },
  shutterRow: { flexDirection: 'row', alignItems: 'center' },
  shutterSide: { flex: 1, alignItems: 'flex-start' },
  shutterSideEnd: { alignItems: 'flex-end' },
  shutter: {
    width: SHUTTER_SIZE,
    height: SHUTTER_SIZE,
    borderRadius: SHUTTER_SIZE / 2,
    borderWidth: SHUTTER_RING,
    borderColor: color.onMedia.primary,
    backgroundColor: color.scrim.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterGo: {
    width: SHUTTER_CORE,
    height: SHUTTER_CORE,
    borderRadius: SHUTTER_CORE / 2,
    backgroundColor: color.tally,
  },
  shutterStop: {
    width: SHUTTER_STOP,
    height: SHUTTER_STOP,
    borderRadius: SHUTTER_STOP_RADIUS,
    backgroundColor: color.tally,
  },
  donePill: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: space[5],
    alignItems: 'center',
    justifyContent: 'center',
  },
  permissionRoot: { flex: 1 },
  permissionHeader: { paddingHorizontal: space[4], paddingTop: space[2] },
  permissionBody: { flex: 1, justifyContent: 'center', paddingHorizontal: space[6] },
  permissionActions: { paddingHorizontal: space[6], paddingBottom: space[6] },
});

export default withTalentRoute(RecordTakeScreen);
