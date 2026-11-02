import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, RefreshControl, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  Segment,
  Stack,
  Surface,
  Tag,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { declineTape, listMyTapeRequests } from '@/src/lib/tape-client';
import { formatTapeDate, isTapeOverdue } from '@/src/lib/tape-dates';
import { listTakes, sweepOldTakes, type Take } from '@/src/lib/take-store';
import { formatTakeClock } from '@/src/screens/tape/studio/recording-limits';
import type { TapeRequestView } from '@/src/shared/dto/tape-request';
import { TapeRequestStatuses } from '@/src/shared/enums';

// =============================================================================
// Tapes tab (ON-SET Phase 5) — the talent's self-tape home.
// -----------------------------------------------------------------------------
// Three segments, each answering a different question:
//   Requested — "what do I owe, and by when"
//   Recorded  — "what's sitting on this phone unsent" (purely local)
//   Sent      — "did they watch it"
//
// Recorded reads the local take store, so it is the one list that works
// with no network at all. That is deliberate: a talent on a bad connection
// should still be able to see and finish the takes they already recorded.
// =============================================================================

type Section = 'requested' | 'recorded' | 'sent';

interface RecordedGroup {
  readonly tapeRequestId: string;
  readonly takes: Take[];
}

export default function TapesScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language.startsWith('ar') ? ('ar' as const) : ('en' as const);
  const router = useRouter();

  const [section, setSection] = useState<Section>('requested');
  const [requests, setRequests] = useState<TapeRequestView[]>([]);
  const [sent, setSent] = useState<TapeRequestView[]>([]);
  const [recorded, setRecorded] = useState<RecordedGroup[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loaded, setLoaded] = useState(false);
  // QA 2026-11-02: a failed load used to fall through to the empty state
  // ("no tape requests"), which reads as "nobody asked" rather than "we
  // couldn't check". Only a load that never succeeded shows the error.
  const [loadError, setLoadError] = useState<string | null>(null);
  const [decliningId, setDecliningId] = useState<string | null>(null);
  const toast = useToast();
  const confirmSheet = useConfirmSheet();

  // The local retention sweep runs here rather than at app boot: this is
  // the only screen that reads the take store, so it is the first place a
  // stale directory could become visible.
  useEffect(() => {
    try {
      sweepOldTakes();
    } catch {
      // A failed sweep costs disk space, never functionality.
    }
  }, []);

  const load = useCallback(async () => {
    try {
      // Two independent slices: the open inbox and the sent history. They
      // are separate calls so a failure in one never blanks the other.
      const [result, sentResult] = await Promise.all([
        listMyTapeRequests(),
        listMyTapeRequests({ status: TapeRequestStatuses.Submitted }).catch(
          () => ({ items: [], nextCursor: null }),
        ),
      ]);
      setRequests(result.items);
      setSent(sentResult.items);
      setLoadError(null);
      setRecorded(
        result.items
          .map((request) => ({
            tapeRequestId: request.id,
            takes: listTakes(request.id),
          }))
          .filter((group) => group.takes.length > 0),
      );
    } catch (err) {
      // Keep whatever is on screen; only a cold failure replaces the list.
      setLoadError(apiErrorCopy(err, t, { fallbackKey: 'tapes.errors.load' }));
    } finally {
      setLoaded(true);
    }
  }, [t]);

  // On focus, not once: a request booked, declined or sent elsewhere must
  // not linger as "Requested" when the talent comes back.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // The talent can say no to a tape request (the API always allowed it;
  // only the producer's screen offered the action).
  const onDecline = useCallback(
    (request: TapeRequestView) => {
      confirmSheet.show({
        title: t('tape.declineConfirmTitle'),
        message: t('tape.declineConfirmBody'),
        cancelLabel: t('common.cancel'),
        actions: [
          {
            label: t('tape.declineCta'),
            variant: 'destructive',
            onPress: () => {
              void (async () => {
                setDecliningId(request.id);
                try {
                  await declineTape(request.id);
                  setRequests((prev) => prev.filter((r) => r.id !== request.id));
                } catch (err) {
                  toast.showError(
                    apiErrorCopy(err, t, { fallbackKey: 'tape.errors.declineFailed' }),
                  );
                  void load();
                } finally {
                  setDecliningId(null);
                }
              })();
            },
          },
        ],
      });
    },
    [confirmSheet, load, t, toast],
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const rows: (TapeRequestView | RecordedGroup)[] =
    section === 'requested'
      ? requests.filter((r) => r.status === TapeRequestStatuses.Requested)
      : section === 'recorded'
        ? recorded
        : sent;

  const openStudio = useCallback(
    (request: TapeRequestView) => {
      router.push({
        pathname: '/tapes/record/[id]',
        params: { id: request.id, applicationId: request.applicationId },
      });
    },
    [router],
  );

  const openReview = useCallback(
    (tapeRequestId: string) => {
      const request = requests.find((r) => r.id === tapeRequestId);
      router.push({
        pathname: '/tapes/review/[id]',
        params: { id: tapeRequestId, applicationId: request?.applicationId },
      });
    },
    [requests, router],
  );

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <Stack gap={3} style={{ padding: space[4], paddingBottom: space[2] }}>
        <Text variant="displayLg">{t('tapes.title')}</Text>
        <Segment
          value={section}
          onChange={(next) => setSection(next as Section)}
          options={[
            { value: 'requested', label: t('tapes.seg.requested') },
            { value: 'recorded', label: t('tapes.seg.recorded') },
            { value: 'sent', label: t('tapes.seg.sent') },
          ]}
        />
      </Stack>

      <FlatList
        data={rows}
        keyExtractor={(item) =>
          'tapeRequestId' in item ? item.tapeRequestId : item.id
        }
        contentContainerStyle={{ padding: space[4], gap: space[3] }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />
        }
        ListEmptyComponent={
          loaded && loadError && rows.length === 0 && section !== 'recorded' ? (
            <Surface style={{ padding: space[4], gap: space[3] }}>
              <Text variant="body" tone="secondary">
                {loadError}
              </Text>
              <Button
                label={t('common.retry')}
                variant="secondary"
                onPress={() => void onRefresh()}
              />
            </Surface>
          ) : loaded ? (
            <Surface style={{ padding: space[4] }}>
              <Text variant="body" tone="tertiary">
                {t(`tapes.empty.${section}`)}
              </Text>
            </Surface>
          ) : undefined
        }
        renderItem={({ item }) => {
          if ('tapeRequestId' in item) {
            const newest = item.takes.at(-1);
            return (
              <Surface style={{ padding: space[3], gap: space[2] }}>
                <Text variant="h3">
                  {t('tapes.recorded.count', { count: item.takes.length })}
                </Text>
                {newest ? (
                  <Text variant="bodySm" tone="tertiary">
                    {formatTakeClock(Math.round(newest.durationMs / 1000))}
                  </Text>
                ) : null}
                <Button
                  label={t('tapes.recorded.finish')}
                  onPress={() => openReview(item.tapeRequestId)}
                />
              </Surface>
            );
          }

          const overdue = isTapeOverdue(item.dueAt);
          return (
            <Surface style={{ padding: space[3], gap: space[2] }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[1] }}>
                {item.role ? <Text variant="h3">{item.role.title}</Text> : null}
                {item.status === TapeRequestStatuses.Submitted ? (
                  <Tag
                    label={
                      item.watchedAt
                        ? t('tapes.sent.watched')
                        : t('tapes.sent.notWatched')
                    }
                    tone={item.watchedAt ? 'success' : 'neutral'}
                    size="sm"
                  />
                ) : null}
              </View>

              {item.producer ? (
                <Text variant="bodySm" tone="tertiary">
                  {item.producer.companyName}
                </Text>
              ) : null}

              {item.dueAt ? (
                <Text variant="bodySm" tone={overdue ? 'danger' : 'tertiary'}>
                  {t('tapes.due', { date: formatTapeDate(item.dueAt, lang) })}
                </Text>
              ) : null}

              {item.status === TapeRequestStatuses.Requested ? (
                <View style={{ flexDirection: 'row', gap: space[2] }}>
                  <Button
                    label={t('tape.declineCta')}
                    variant="secondary"
                    disabled={decliningId === item.id}
                    onPress={() => onDecline(item)}
                  />
                  <View style={{ flex: 1 }}>
                    <Button
                      label={t('tapes.record')}
                      fullWidth
                      onPress={() => openStudio(item)}
                    />
                  </View>
                </View>
              ) : null}
            </Surface>
          );
        }}
      />
    </SafeAreaView>
  );
}
