import { CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BackLink, Button, Stack, Surface, Text, useToast } from '@/src/design/components';
import { MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';
import { safeBack } from '@/src/lib/safe-back';
import { listApplicationTapeRequests } from '@/src/lib/tape-client';
import { saveTake } from '@/src/lib/take-store';
import {
  formatTakeClock,
  isTakeTooShort,
  MAX_RECORDING_BYTES,
  RECORDING_VIDEO_QUALITY,
  resolveTapeLimitSec,
} from '@/src/screens/tape/studio/recording-limits';
import { TapeSidesBlock } from '@/src/screens/tape/TapeSidesBlock';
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
// =============================================================================

const TICK_MS = 250;

export default function RecordTakeScreen() {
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
  const leave = () => safeBack(router, '/(tabs)/tapes');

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
      // HIG pre-permission: explain in context, then ONE primary
      // "Continue" that triggers the system prompt — never a custom
      // "Allow access" that mimics it. Back sits in the header, where every
      // other screen has it, not floating mid-screen.
      <SafeAreaView style={styles.permissionRoot}>
        <View style={styles.permissionHeader}>
          <BackLink onPress={leave} />
        </View>
        <Stack gap={4} style={styles.permissionBody}>
          <Text variant="h1">{t('tapes.studio.permTitle')}</Text>
          <Text variant="body" tone="secondary">
            {t('tapes.studio.permBody')}
          </Text>
        </Stack>
        <Stack gap={2} style={styles.permissionActions}>
          <Button
            label={t('common.continue')}
            size="lg"
            fullWidth
            onPress={() => void requestPermissions()}
          />
          <Button
            label={t('tapes.studio.importInstead')}
            variant="ghost"
            fullWidth
            onPress={() => void importFromLibrary()}
          />
        </Stack>
      </SafeAreaView>
    );
  }

  const elapsedSec = Math.floor(elapsedMs / 1000);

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
        {/* Top: status pill + clock */}
        <View style={styles.topRow}>
          {/* T-27: an exit from the camera too — but never mid-take, where
              it would sit next to the shutter and lose the recording. */}
          {isRecording ? null : (
            <Pressable
              onPress={leave}
              accessibilityRole="button"
              accessibilityLabel={t('common.back')}
              style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' }}
            >
              <Surface style={styles.pill}>
                <Text variant="label">{t('common.back')}</Text>
              </Surface>
            </Pressable>
          )}
          <Surface style={styles.pill}>
            <View
              style={[styles.dot, isRecording ? styles.dotLive : styles.dotIdle]}
            />
            <Text variant="label">
              {isRecording ? t('tapes.studio.rec') : t('tapes.studio.ready')}
            </Text>
          </Surface>
          <Surface style={styles.pill}>
            <Text variant="label">
              {formatTakeClock(elapsedSec)} / {formatTakeClock(limitSec)}
            </Text>
          </Surface>
        </View>

        {/* Framing guide — a plain centred box, not a face outline: the
            point is headroom and centring, and a silhouette would imply we
            are analysing the image, which we are not. */}
        <View pointerEvents="none" style={styles.guideWrap}>
          <View style={styles.guide} />
        </View>

        {showSides && request?.sides ? (
          <Surface style={styles.sides}>
            <TapeSidesBlock sides={request.sides} />
          </Surface>
        ) : null}

        {/* Bottom controls */}
        <Stack gap={3} style={styles.controls}>
          {!isRecording && request?.sides ? (
            <Button
              label={
                showSides ? t('tapes.studio.hideSides') : t('tapes.studio.showSides')
              }
              variant="secondary"
              onPress={() => setShowSides((v) => !v)}
            />
          ) : null}

          <View style={styles.shutterRow}>
            {!isRecording ? (
              <Button
                label={t('tapes.studio.flip')}
                variant="secondary"
                onPress={() => setFacing((f) => (f === 'front' ? 'back' : 'front'))}
              />
            ) : (
              <View style={styles.shutterSpacer} />
            )}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                isRecording ? t('tapes.studio.stop') : t('tapes.studio.start')
              }
              onPress={() => (isRecording ? stopRecording() : void startRecording())}
              style={[styles.shutter, isRecording && styles.shutterRecording]}
            >
              <View style={isRecording ? styles.shutterStop : styles.shutterGo} />
            </Pressable>

            {!isRecording ? (
              <Button
                label={t('tapes.studio.done')}
                variant="secondary"
                onPress={finish}
              />
            ) : (
              <View style={styles.shutterSpacer} />
            )}
          </View>

          {!isRecording ? (
            <Text variant="bodySm" tone="tertiary" style={styles.tip}>
              {t('tapes.studio.tip')}
            </Text>
          ) : null}
        </Stack>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  overlay: { flex: 1, justifyContent: 'space-between' },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: space[4],
    paddingTop: space[3],
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    paddingHorizontal: space[3],
    paddingVertical: space[1],
    borderRadius: radius.pill,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotLive: { backgroundColor: '#EF4444' },
  dotIdle: { backgroundColor: '#8E8E93' },
  guideWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  guide: {
    width: '70%',
    aspectRatio: 3 / 4,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    borderRadius: radius.lg,
  },
  sides: {
    marginHorizontal: space[4],
    padding: space[3],
    borderRadius: radius.lg,
    maxHeight: 200,
  },
  controls: { padding: space[4] },
  shutterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  shutterSpacer: { width: 88 },
  shutter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterRecording: { borderColor: '#EF4444' },
  shutterGo: { width: 58, height: 58, borderRadius: 29, backgroundColor: '#EF4444' },
  shutterStop: { width: 30, height: 30, borderRadius: 4, backgroundColor: '#EF4444' },
  tip: { textAlign: 'center' },
  permissionRoot: { flex: 1 },
  permissionHeader: { paddingHorizontal: space[5], paddingTop: space[2] },
  permissionBody: { flex: 1, justifyContent: 'center', paddingHorizontal: space[6] },
  permissionActions: { paddingHorizontal: space[6], paddingBottom: space[6] },
});
