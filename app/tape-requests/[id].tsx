import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Button,
  ListGroup,
  ListRow,
  NativeHeader,
  Stack,
  Tag,
  Text,
} from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { tapeStatusTone } from '@/src/design/status-tones';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { isolate } from '@/src/lib/bidi';
import { isolateLines } from '@/src/lib/isolate-lines';
import { countTextLines } from '@/src/lib/reader-text';
import { formatDayYear } from '@/src/lib/date-format';
import { withTalentRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { isTapeOverdue } from '@/src/lib/tape-dates';
import { VerifiedMark } from '@/src/screens/search/RoleCard';
import { TAPES_HOME_HREF } from '@/src/screens/tape/applications-segments';
import { DeclineTapeSheet } from '@/src/screens/tape/DeclineTapeSheet';
import { findTapeRequest } from '@/src/screens/tape/find-tape-request';
import { readTakesSafely } from '@/src/screens/tape/studio/safe-takes';
import { dueText } from '@/src/screens/tape/tape-due';
import type { TapeRequestView } from '@/src/shared/dto/tape-request';
import { TapeRequestStatuses } from '@/src/shared/enums';

// =============================================================================
// Tape request (pilot T-14) — what the producer wants, in one place.
// -----------------------------------------------------------------------------
// Lead line (role, project · producer), the facts that decide the take
// (due, length = the request's tapeLimitSec), the instructions and the
// sides. One primary action in the bottom bar: "Record tape" (or "Review
// and send" once takes exist on this phone). "Can't do this one" is a text
// button under it — declining is never the primary action — and opens the
// T-15 sheet. A past-due request cannot start recording.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; request: TapeRequestView };

/** Lines of instructions shown here; the reader (T-08) has the rest. */
const INSTRUCTIONS_PREVIEW_LINES = 4;

function TapeRequestScreen() {
  const { id, applicationId } = useLocalSearchParams<{ id: string; applicationId?: string }>();
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? ('en' as const) : ('ar' as const);
  const theme = useTheme(lang);
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [declineOpen, setDeclineOpen] = useState(false);
  const [takeCount, setTakeCount] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const request = await findTapeRequest(id, applicationId);
      if (!request) {
        setLoad({ status: 'error', message: t('tapeRequest.notFound') });
        return;
      }
      setLoad({ status: 'ready', request });
      setTakeCount(readTakesSafely(request.id).length);
    } catch (err) {
      setLoad({ status: 'error', message: apiErrorCopy(err, t, { fallbackKey: 'tapes.errors.load' }) });
    }
  }, [applicationId, id, t]);

  // On focus: coming back from the studio, the takes count has changed.
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const header = <NativeHeader title={t('tapeRequest.title')} />;

  if (load.status !== 'ready') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        {header}
        <View style={styles.center}>
          {load.status === 'loading' ? (
            <ActivityIndicator color={theme.text.secondary} />
          ) : (
            <Text variant="callout" tone="secondary" align="center">
              {load.message}
            </Text>
          )}
        </View>
      </View>
    );
  }

  const request = load.request;
  const isOpen = request.status === TapeRequestStatuses.Requested;
  const pastDue = isOpen && isTapeOverdue(request.dueAt);
  const canRecord = isOpen && !pastDue;
  const context = [request.role?.projectTitle, request.producer?.companyName]
    .filter((part): part is string => Boolean(part))
    .map(isolate)
    .join(' · ');

  const openStudio = () =>
    router.push({
      pathname: '/tapes/record/[id]',
      params: { id: request.id, applicationId: request.applicationId },
    });
  const openReader = (show: 'instructions' | 'sides') =>
    router.push({
      pathname: '/tape-requests/sides/[id]',
      params: { id: request.id, applicationId: request.applicationId, show },
    } as never);
  const openReview = () =>
    router.push({
      pathname: '/tapes/review/[id]',
      params: { id: request.id, applicationId: request.applicationId },
    });

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {header}
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
      >
        <Stack gap={6}>
          {/* Lead line; the status sits here only once the request is closed. */}
          <WithPageIllustration kind="self-tape">
            <View style={styles.lead}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="title2" uiDirection>
                  {request.role?.title ?? t('tape.sectionTitle')}
                </Text>
                <View style={styles.contextRow}>
                  <Text variant="subhead" tone="secondary" numberOfLines={1} style={{ flexShrink: 1 }}>
                    {context}
                  </Text>
                  {request.producer?.verified ? (
                    <VerifiedMark label={t('profile.verified')} size={14} />
                  ) : null}
                </View>
              </View>
              {isOpen ? null : (
                <Tag
                  label={t(`tape.status.${request.status}`, { defaultValue: request.status })}
                  tone={tapeStatusTone(request.status)}
                />
              )}
            </View>
          </WithPageIllustration>

          {pastDue && request.dueAt ? (
            <Text variant="callout" tone="secondary">
              {t('tapeRequest.pastDue', { date: formatDayYear(request.dueAt, lang) })}
            </Text>
          ) : null}

          <ListGroup>
            <ListRow
              kind="fact"
              title={t('tapeRequest.due')}
              value={request.dueAt ? dueText(request.dueAt, lang) : t('tape.dueNone')}
            />
            <ListRow
              kind="fact"
              title={t('tapeRequest.length')}
              value={t('tapeRequest.lengthValue', { count: request.tapeLimitSec })}
            />
          </ListGroup>

          <Stack gap={2}>
            <SectionLabel label={t('tapeRequest.instructions')} />
            {/* A preview only; the full brief and the sides open in the
                reader (T-08), with adjustable text size. The producer's
                words keep their own direction (isolated). */}
            <Text variant="body" numberOfLines={INSTRUCTIONS_PREVIEW_LINES}>
              {isolateLines(request.instructions)}
            </Text>
          </Stack>

          <ListGroup>
            <ListRow
              title={t('sidesReader.readInstructions')}
              onPress={() => openReader('instructions')}
            />
            {request.sides ? (
              <ListRow
                title={t('tapeRequest.sides')}
                subtitle={t('sidesReader.sidesRowHint', { count: countTextLines(request.sides) })}
                onPress={() => openReader('sides')}
              />
            ) : null}
          </ListGroup>
        </Stack>
      </ScrollView>

      {isOpen ? (
        <View
          style={[
            styles.bottomBar,
            {
              backgroundColor: theme.bg,
              borderTopColor: theme.border,
              paddingBottom: insets.bottom + space[2],
            },
          ]}
        >
          {canRecord ? (
            <Button
              label={takeCount > 0 ? t('tapes.recorded.finish') : t('tapes.record')}
              size="lg"
              fullWidth
              onPress={takeCount > 0 ? openReview : openStudio}
            />
          ) : null}
          <Button
            label={t('tapeRequest.cantDo')}
            variant="ghost"
            fullWidth
            onPress={() => setDeclineOpen(true)}
            accessibilityLabel={t('tape.declineA11y')}
          />
        </View>
      ) : null}

      <DeclineTapeSheet
        visible={declineOpen}
        request={request}
        onClose={() => setDeclineOpen(false)}
        onDeclined={(updated) => {
          setDeclineOpen(false);
          setLoad({ status: 'ready', request: updated });
          safeBack(router, TAPES_HOME_HREF);
        }}
      />
    </View>
  );
}

function SectionLabel({ label }: { label: string }) {
  return (
    <Text variant="footnote" tone="secondary" accessibilityRole="header" style={{ paddingHorizontal: space[4] }}>
      {label}
    </Text>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space[6] },
  content: { paddingHorizontal: space[4], paddingTop: space[4], paddingBottom: space[8] },
  lead: { flexDirection: 'row', alignItems: 'flex-start', gap: space[3] },
  contextRow: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  bottomBar: {
    paddingHorizontal: space[4],
    paddingTop: space[3],
    gap: space[1],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});

export default withTalentRoute(TapeRequestScreen);
