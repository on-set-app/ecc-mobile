import { useVideoPlayer, VideoView } from 'expo-video';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  useCallback,
  useMemo,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Button,
  HeaderTextButton,
  NativeHeader,
  Stack,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { color, radius, space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { submitTape, TAPE_ERROR_CODES } from '@/src/lib/tape-client';
import { clearRequest, deleteTake, type Take } from '@/src/lib/take-store';
import { uploadTapeVideo } from '@/src/lib/upload-tape';
import { resolveVideoDurationMs } from '@/src/lib/video-duration';
import { formatTakeClock } from '@/src/screens/tape/studio/recording-limits';
import { TAPES_HOME_HREF } from '@/src/screens/tape/applications-segments';
import { readTakesSafely } from '@/src/screens/tape/studio/safe-takes';
import { SlateCard } from '@/src/screens/tape/studio/SlateCard';
import type { TapeSlateSnapshot } from '@/src/shared/dto/tape-request';

// =============================================================================
// Self-tape studio — review & send (ON-SET Phase 5).
// -----------------------------------------------------------------------------
// The talent picks one of their local takes, sees the slate the producer
// will see, and sends. Sending is the only step that touches the network.
//
// The local takes are cleared ONLY after the server has confirmed the
// submit. If the upload fails the takes must still be there — a failed
// send that also destroys the performance is unforgivable.
//
// ON-SET 2 (pilot T-17): native header "Pick your take" with "Record
// another" in the bar, the player, the take rail (selection is ink), and the
// one committing action, Send tape, in a bottom bar. Swipe-back is blocked
// while an upload is in flight.
// =============================================================================

/** Take rail tile: width of a tile; the frame below it is 3:4. */
const TAKE_TILE_WIDTH = 76;
const TAKE_SELECTED_BORDER = 2;

export default function ReviewTakeScreen() {
  const { id, applicationId } = useLocalSearchParams<{
    id: string;
    applicationId?: string;
  }>();
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();

  const [takes, setTakes] = useState<Take[]>(() => readTakesSafely(id));
  const [selectedId, setSelectedId] = useState<string | null>(
    () => readTakesSafely(id).at(-1)?.id ?? null,
  );
  const [sending, setSending] = useState(false);
  const [slate, setSlate] = useState<TapeSlateSnapshot | null>(null);

  const selected = useMemo(
    () => takes.find((take) => take.id === selectedId) ?? null,
    [takes, selectedId],
  );

  const player = useVideoPlayer(selected?.uri ?? null, (p) => {
    p.loop = false;
  });

  const refresh = useCallback(() => {
    const next = readTakesSafely(id);
    setTakes(next);
    setSelectedId((current) =>
      next.some((take) => take.id === current) ? current : (next.at(-1)?.id ?? null),
    );
  }, [id]);

  // The initial state already reads the takes; re-read only when the
  // request id changes (adjusted during render, not in an effect).
  const [loadedId, setLoadedId] = useState(id);
  if (loadedId !== id) {
    setLoadedId(id);
    refresh();
  }

  const onDelete = useCallback(
    (takeId: string) => {
      confirmSheet.show({
        title: t('tapes.review.deleteTitle'),
        message: t('tapes.review.deleteBody'),
        cancelLabel: t('common.cancel'),
        actions: [
          {
            label: t('common.delete'),
            variant: 'destructive',
            onPress: () => {
              deleteTake(id, takeId);
              refresh();
            },
          },
        ],
      });
    },
    [confirmSheet, id, refresh, t],
  );

  const onSend = useCallback(async () => {
    if (!selected || sending) return;
    setSending(true);
    try {
      // The API requires the length; a take whose length is unknown (web
      // import) is measured from the file first.
      const durationMs = await resolveVideoDurationMs(selected.uri, selected.durationMs);
      if (durationMs === null) {
        toast.showError(t('tape.errors.noDuration'));
        return;
      }
      const uploaded = await uploadTapeVideo({ uri: selected.uri, durationMs });
      const updated = await submitTape(id, {
        tapeKey: uploaded.tapeKey,
        ...(uploaded.thumbKey ? { thumbKey: uploaded.thumbKey } : {}),
        durationMs,
      });
      setSlate(updated.slate);
      // Confirmed by the server — only now is it safe to drop the takes.
      clearRequest(id);
      toast.showSuccess(t('tapes.review.sent'));
      router.replace(TAPES_HOME_HREF);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : undefined;
      const message =
        code === TAPE_ERROR_CODES.InvalidTransition
          ? t('tapes.review.stale')
          : t('tapes.review.sendFailed');
      toast.showError(message);
    } finally {
      setSending(false);
    }
  }, [id, router, selected, sending, t, toast]);

  const goRecord = useCallback(() => {
    router.push({ pathname: '/tapes/record/[id]', params: { id, applicationId } });
  }, [applicationId, id, router]);

  const header = (
    <NativeHeader
      title={t('tapes.review.title')}
      gestureEnabled={!sending}
      // With no takes the empty state's own button records; say it once.
      right={
        takes.length > 0
          ? () => (
              <HeaderTextButton
                label={t('tapes.review.recordAgain')}
                onPress={goRecord}
                disabled={sending}
              />
            )
          : undefined
      }
    />
  );

  if (takes.length === 0) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        {header}
        <Stack gap={3} style={styles.empty}>
          <Text variant="title2" align="center">
            {t('tapes.review.emptyTitle')}
          </Text>
          <Text variant="body" tone="secondary" align="center">
            {t('tapes.review.emptyBody')}
          </Text>
          <Button label={t('tapes.review.recordFirst')} onPress={goRecord} />
        </Stack>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {header}
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
      >
        <Stack gap={6}>
          {selected ? (
            <View style={styles.playerWrap}>
              <VideoView
                player={player}
                style={styles.player}
                nativeControls
                contentFit="contain"
              />
            </View>
          ) : null}

          {/* Take rail — selection is ink, never amber. */}
          <Stack gap={2}>
            <Text variant="footnote" tone="secondary" accessibilityRole="header" style={styles.inset}>
              {t('tapes.review.takes', { count: takes.length })}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.rail} accessibilityRole="radiogroup">
                {takes.map((take, index) => {
                  const isSelected = take.id === selectedId;
                  const label = t('tapes.review.takeN', { n: index + 1 });
                  const clock = formatTakeClock(Math.round(take.durationMs / 1000));
                  return (
                    <Pressable
                      key={take.id}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: isSelected }}
                      accessibilityLabel={`${label}, ${clock}`}
                      accessibilityHint={t('tapes.review.longPressHint')}
                      onPress={() => setSelectedId(take.id)}
                      onLongPress={() => onDelete(take.id)}
                      style={styles.take}
                    >
                      <View
                        style={[
                          styles.takeFrameRing,
                          { borderColor: isSelected ? theme.text.primary : 'transparent' },
                        ]}
                      >
                        <View style={styles.takeFrame}>
                          <View style={styles.takeClock}>
                            <Text variant="slate" compact style={styles.onMedia}>
                              {clock}
                            </Text>
                          </View>
                        </View>
                      </View>
                      <Text
                        variant="footnote"
                        weight={isSelected ? '600' : '400'}
                        tone={isSelected ? 'primary' : 'secondary'}
                        align="center"
                        numberOfLines={1}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
            <Text variant="footnote" tone="secondary" style={styles.inset}>
              {t('tapes.review.longPressHint')}
            </Text>
          </Stack>

          {/* The slate the producer will see. Before sending we have no
              server-built slate, so this is only shown after a submit
              round-trip — we never fabricate one client-side. */}
          {slate ? (
            <Stack gap={2}>
              <Text variant="footnote" tone="secondary" accessibilityRole="header" style={styles.inset}>
                {t('tapes.review.producerSees')}
              </Text>
              <SlateCard slate={slate} />
            </Stack>
          ) : (
            <Text variant="footnote" tone="secondary" style={styles.inset}>
              {t('tapes.review.slateNote')}
            </Text>
          )}
        </Stack>
      </ScrollView>

      {/* The one committing action, in a bottom bar (DESIGN.md). */}
      <View
        style={[
          styles.bottomBar,
          {
            backgroundColor: theme.bg,
            borderTopColor: theme.border,
            paddingBottom: insets.bottom + space[3],
          },
        ]}
      >
        <Button
          label={sending ? t('tapes.review.sending') : t('tapes.review.send')}
          size="lg"
          fullWidth
          loading={sending}
          onPress={() => void onSend()}
          disabled={!selected || sending}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: space[4], paddingTop: space[4], paddingBottom: space[8] },
  empty: { padding: space[6], flex: 1, justifyContent: 'center', alignItems: 'center' },
  inset: { paddingHorizontal: space[4] },
  playerWrap: {
    alignSelf: 'center',
    width: '64%',
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: color.slateInk,
  },
  player: { width: '100%', aspectRatio: 9 / 16 },
  rail: { flexDirection: 'row', gap: space[2] },
  take: { width: TAKE_TILE_WIDTH, gap: space[1] },
  takeFrameRing: {
    borderWidth: TAKE_SELECTED_BORDER,
    borderRadius: radius.md + TAKE_SELECTED_BORDER,
    padding: TAKE_SELECTED_BORDER,
  },
  takeFrame: {
    aspectRatio: 3 / 4,
    borderRadius: radius.md - TAKE_SELECTED_BORDER,
    backgroundColor: color.slateInk,
    justifyContent: 'flex-end',
    alignItems: 'flex-end',
    padding: space[1],
  },
  takeClock: {
    backgroundColor: color.scrim.overlay,
    borderRadius: radius.pill,
    paddingHorizontal: space[1] + 2,
    paddingVertical: 1,
  },
  onMedia: { color: color.onMedia.primary },
  bottomBar: {
    paddingHorizontal: space[4],
    paddingTop: space[3],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
