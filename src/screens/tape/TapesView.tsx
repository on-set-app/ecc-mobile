import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, View } from 'react-native';

import {
  Button,
  ListGroup,
  ListRow,
  Stack,
  Tag,
  Text,
} from '@/src/design/components';
import { StateIllustration } from '@/src/design/illustrations/StateIllustration';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { useTabBarInset } from '@/src/design/use-tab-bar-inset';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { listMyTapeRequests } from '@/src/lib/tape-client';
import { formatDayYear } from '@/src/lib/date-format';
import { isTapeOverdue } from '@/src/lib/tape-dates';
import { sweepOldTakes, type Take } from '@/src/lib/take-store';
import { DeclineTapeSheet } from '@/src/screens/tape/DeclineTapeSheet';
import { formatTakeClock } from '@/src/screens/tape/studio/recording-limits';
import { readTakesSafely } from '@/src/screens/tape/studio/safe-takes';
import { dueText } from '@/src/screens/tape/tape-due';
import { TAPE_LOCAL_TAKE_RETENTION_DAYS } from '@/src/shared/constants/tape';
import type { TapeRequestView } from '@/src/shared/dto/tape-request';
import { TapeRequestStatuses } from '@/src/shared/enums';

// =============================================================================
// TapesView — the talent's self-tape home (ON-SET 2 pilot T-13).
// -----------------------------------------------------------------------------
// Rendered as the Tapes segment of the Applications tab. The /(tabs)/tapes
// route (kept for stored notification links) redirects there.
//
// One scroll, three sections in the order the talent works through them:
//   To record      — "what do I owe, and by when" (open requests, no takes)
//   Ready to send  — "what's sitting on this phone unsent" (purely local)
//   Sent           — "did they watch it"
//
// v1 stacked a second segmented control inside the tab's own; sections read
// top to bottom instead, so nothing hides behind a toggle.
//
// Ready to send reads the local take store, so it is the one list that works
// with no network at all. That is deliberate: a talent on a bad connection
// should still be able to see and finish the takes they already recorded.
// =============================================================================

const MS_PER_SECOND = 1000;
// Unicode first-strong isolate / pop directional isolate.
const FSI = '\u2068';
const PDI = '\u2069';

interface Props {
  /** Large title + segment control of the host tab, scrolled with the list. */
  readonly header?: ReactElement;
}

export function TapesView({ header }: Props) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? ('en' as const) : ('ar' as const);
  const theme = useTheme(lang);
  const tabBar = useTabBarInset();
  const router = useRouter();

  const [requests, setRequests] = useState<TapeRequestView[]>([]);
  const [sent, setSent] = useState<TapeRequestView[]>([]);
  // Requests the talent declined (T-15 AC: a declined card moves to Closed).
  const [closed, setClosed] = useState<TapeRequestView[]>([]);
  const [declining, setDeclining] = useState<TapeRequestView | null>(null);
  // Local takes per open request, read alongside each load.
  const [takesById, setTakesById] = useState<Record<string, Take[]>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [loaded, setLoaded] = useState(false);
  // QA 2026-11-02: a failed load used to fall through to the empty state
  // ("no tape requests"), which reads as "nobody asked" rather than "we
  // couldn't check". Only a load that never succeeded shows the error.
  const [loadError, setLoadError] = useState<string | null>(null);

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
      const empty = { items: [] as TapeRequestView[], nextCursor: null };
      const [result, sentResult, declinedResult] = await Promise.all([
        listMyTapeRequests(),
        listMyTapeRequests({ status: TapeRequestStatuses.Submitted }).catch(() => empty),
        listMyTapeRequests({ status: TapeRequestStatuses.Declined }).catch(() => empty),
      ]);
      setRequests(result.items);
      setSent(sentResult.items);
      setClosed(declinedResult.items);
      setLoadError(null);
      setTakesById(
        Object.fromEntries(result.items.map((request) => [request.id, readTakesSafely(request.id)])),
      );
    } catch (err) {
      // Keep whatever is on screen; only a cold failure replaces the list.
      setLoadError(apiErrorCopy(err, t, { fallbackKey: 'tapes.errors.load' }));
    } finally {
      setLoaded(true);
    }
  }, [t]);

  // On focus, not once: a request booked, declined or sent elsewhere must
  // not linger as "To record" when the talent comes back.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // Declining goes through the T-15 sheet (optional reason); the card then
  // moves to Closed without a reload.
  const onDeclined = useCallback((updated: TapeRequestView) => {
    setDeclining(null);
    setRequests((prev) => prev.filter((r) => r.id !== updated.id));
    setClosed((prev) => [updated, ...prev.filter((r) => r.id !== updated.id)]);
  }, []);

  const openRequest = useCallback(
    (request: TapeRequestView) => {
      router.push({
        pathname: '/tape-requests/[id]',
        params: { id: request.id, applicationId: request.applicationId },
      });
    },
    [router],
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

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
    (request: TapeRequestView) => {
      router.push({
        pathname: '/tapes/review/[id]',
        params: { id: request.id, applicationId: request.applicationId },
      });
    },
    [router],
  );

  const open = requests.filter((r) => r.status === TapeRequestStatuses.Requested);
  const toRecord = open.filter((r) => (takesById[r.id]?.length ?? 0) === 0);
  const ready = open.filter((r) => (takesById[r.id]?.length ?? 0) > 0);
  const coldError =
    loaded && loadError !== null && open.length === 0 && sent.length === 0 && closed.length === 0;

  return (
    <ScrollView
      scrollIndicatorInsets={tabBar.scrollIndicatorInsets}
      contentContainerStyle={{
        paddingHorizontal: space[4],
        paddingTop: space[4],
        paddingBottom: space[16] + tabBar.overlap,
        gap: space[6],
      }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void onRefresh()}
          tintColor={theme.text.secondary}
        />
      }
    >
      {header}

      {!loaded ? (
        <View style={{ paddingVertical: space[8], alignItems: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      ) : coldError ? (
        <Stack gap={3} style={{ alignItems: 'flex-start' }}>
          <Text variant="callout" tone="secondary">
            {loadError}
          </Text>
          <Button
            label={t('common.retry')}
            variant="secondary"
            size="sm"
            onPress={() => void onRefresh()}
          />
        </Stack>
      ) : (
        <>
          {open.length === 0 && sent.length === 0 && closed.length === 0 ? <StateIllustration kind="next-scene" /> : null}
          <Stack gap={2}>
            <SectionHeader label={t('tapes.section.toRecord')} />
            {toRecord.length === 0 ? (
              <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[4] }}>
                {t('tapes.empty.requested')}
              </Text>
            ) : (
              <Stack gap={3}>
                {toRecord.map((request) => (
                  <OpenRequestCard
                    key={request.id}
                    request={request}
                    lang={lang}
                    actionLabel={t('tapes.record')}
                    detail={null}
                    onOpen={() => openRequest(request)}
                    onAction={() => openStudio(request)}
                    onDecline={() => setDeclining(request)}
                  />
                ))}
              </Stack>
            )}
          </Stack>

          {ready.length > 0 ? (
            <Stack gap={2}>
              <SectionHeader label={t('tapes.section.ready')} />
              <Stack gap={3}>
                {ready.map((request) => {
                  const takes = takesById[request.id] ?? [];
                  const newest = takes.at(-1);
                  const detail = [
                    t('tapes.recorded.count', { count: takes.length }),
                    newest ? formatTakeClock(Math.round(newest.durationMs / MS_PER_SECOND)) : null,
                  ]
                    .filter(Boolean)
                    .join(' · ');
                  return (
                    <OpenRequestCard
                      key={request.id}
                      request={request}
                      lang={lang}
                      actionLabel={t('tapes.recorded.finish')}
                      detail={detail}
                      onOpen={() => openRequest(request)}
                      onAction={() => openReview(request)}
                      onDecline={() => setDeclining(request)}
                    />
                  );
                })}
              </Stack>
              <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[4] }}>
                {t('tapes.retention', { count: TAPE_LOCAL_TAKE_RETENTION_DAYS })}
              </Text>
            </Stack>
          ) : null}

          {sent.length > 0 ? (
            <Stack gap={2}>
              <SectionHeader label={t('tapes.section.sent')} />
              <ListGroup>
                {sent.map((request) => (
                  <ListRow
                    key={request.id}
                    title={request.role?.title ?? t('tape.sectionTitle')}
                    subtitle={sentLine(request, lang, t)}
                    trailing={
                      <Tag
                        label={
                          request.watchedAt ? t('tapes.sent.watched') : t('tapes.sent.notWatched')
                        }
                        tone="neutral"
                      />
                    }
                  />
                ))}
              </ListGroup>
            </Stack>
          ) : null}

          {closed.length > 0 ? (
            <Stack gap={2}>
              <SectionHeader label={t('tapes.closedHeader')} />
              <ListGroup>
                {closed.map((request) => (
                  <ListRow
                    key={request.id}
                    title={request.role?.title ?? t('tape.sectionTitle')}
                    subtitle={
                      request.declineReason
                        ? t('tapes.youDeclined', { reason: request.declineReason })
                        : t('tapes.youDeclinedNoReason')
                    }
                  />
                ))}
              </ListGroup>
            </Stack>
          ) : null}
        </>
      )}
      {declining ? (
        <DeclineTapeSheet
          visible
          request={declining}
          onClose={() => setDeclining(null)}
          onDeclined={onDeclined}
        />
      ) : null}
    </ScrollView>
  );
}

function sentLine(
  request: TapeRequestView,
  lang: 'en' | 'ar',
  t: ReturnType<typeof useTranslation>['t'],
): string {
  return [
    request.submittedAt ? t('tapes.sentOn', { date: formatDayYear(request.submittedAt, lang) }) : null,
    request.durationMs !== null
      ? formatTakeClock(Math.round(request.durationMs / MS_PER_SECOND))
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

function SectionHeader({ label }: { label: string }) {
  return (
    <Text
      variant="footnote"
      tone="secondary"
      accessibilityRole="header"
      style={{ paddingHorizontal: space[4] }}
    >
      {label}
    </Text>
  );
}

// =============================================================================
// OpenRequestCard — one open request: the role, who asked, the deadline and
// the next step. "Record tape" before any take exists, "Review and send"
// once one does; Decline stays reachable either way.
// =============================================================================
function OpenRequestCard({
  request,
  lang,
  actionLabel,
  detail,
  onOpen,
  onAction,
  onDecline,
}: {
  request: TapeRequestView;
  lang: 'en' | 'ar';
  actionLabel: string;
  /** Takes on this phone, for a request that is ready to send. */
  detail: string | null;
  /** The whole card opens the request (T-14). */
  onOpen: () => void;
  onAction: () => void;
  onDecline: () => void;
}) {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const overdue = isTapeOverdue(request.dueAt);
  // Each user-typed name is bidi-isolated so a Latin title inside an Arabic
  // line keeps its place.
  const context = [request.role?.projectTitle, request.producer?.companyName]
    .filter((part): part is string => Boolean(part))
    .map((part) => `${FSI}${part}${PDI}`)
    .join(' · ');

  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityHint={t('tapeRequest.title')}
      style={({ pressed }) => ({
        backgroundColor: pressed ? theme.pressedFill : theme.surface,
        borderRadius: radius.lg,
        padding: space[4],
      })}
    >
      <Stack gap={3}>
        <View style={{ gap: 2 }}>
          <Text variant="headline" numberOfLines={2} uiDirection>
            {request.role?.title ?? t('tape.sectionTitle')}
          </Text>
          {context ? (
            <Text variant="subhead" tone="secondary" numberOfLines={1} uiDirection>
              {context}
            </Text>
          ) : null}
          {request.dueAt ? (
            <Text variant="footnote" tone={overdue ? 'danger' : 'secondary'}>
              {overdue
                ? `${t('tape.overdue')} · ${dueText(request.dueAt, lang)}`
                : t('tapes.due', { date: dueText(request.dueAt, lang) })}
            </Text>
          ) : null}
          {detail ? (
            <Text variant="footnote" tone="secondary" tabular>
              {detail}
            </Text>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
          <Button label={actionLabel} variant="tinted" size="sm" onPress={onAction} />
          <Button
            label={t('tape.declineCta')}
            variant="ghost"
            size="sm"
            onPress={onDecline}
            accessibilityLabel={t('tape.declineA11y')}
          />
        </View>
      </Stack>
    </Pressable>
  );
}
