import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';

import {
  Button,
  HeaderTextButton,
  ListGroup,
  ListRow,
  NativeHeader,
  Stack,
  Tag,
  Text,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { API_ERROR_AUDIENCES, apiErrorCopy } from '@/src/lib/api-error-copy';
import { isolateLines } from '@/src/lib/isolate-lines';
import { getClientLink } from '@/src/lib/client-link-client';
import { markPicksSeen } from '@/src/lib/client-link-seen';
import {
  inactiveAction,
  isEntryVisible,
  isLinkActive,
  linkDetailLine,
  orderedPicks,
  picksSummary,
  statusLine,
  submittedLabel,
  visibleEntryCount,
} from '@/src/lib/client-links';
import { withProducerRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { LockGlyph } from '@/src/screens/applicant-notes/NoteGlyphs';
import { StarGlyph } from '@/src/screens/client-links/glyphs';
import { LinkUrl } from '@/src/screens/client-links/LinkCard';
import { useClientLinkActions } from '@/src/screens/client-links/useClientLinkActions';
import type { ClientLinkDetail, ClientLinkView } from '@/src/shared/dto/client-link';
import { isolate } from '@/src/lib/bidi';

// =============================================================================
// Client link detail (producer) — pushed from R-18, and the target of the
// CLIENT_PICKS_RECEIVED notification (`/client-links/:id`).
// -----------------------------------------------------------------------------
// Leads with the answer: name, "role · N people", the URL in mono and one
// status line ("Expires Sun 8 Nov · 14 views", local time). Then Copy, Share
// and Turn off (Undo turns it back on) — or Turn on / Extend 7 days when it
// is not active. Then the latest picks (favourites first with a star, the
// client's comments, who sent them and when), the facts (PIN, last opened,
// what the page shows), and the people in the order the client sees them.
// Someone the page currently leaves out (withdrawn, blocked, suspended…)
// stays in the list, unnumbered, with "Not shown to your client"; the
// "N people" line counts only those the client sees.
// Opening this marks the picks seen, which clears R-18's banner. Pull to
// refresh.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; link: ClientLinkDetail };

function ClientLinkDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const toast = useToast();

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const loadedRef = useRef(false);
  // A GET that started before a newer GET, or before a PATCH landed, would
  // put back the old state: drop it.
  const fetchSeqRef = useRef(0);
  const mutationSeqRef = useRef(0);

  const fetchLink = useCallback(async () => {
    if (!id) return;
    const request = ++fetchSeqRef.current;
    const mutationsAtStart = mutationSeqRef.current;
    const stale = () =>
      request !== fetchSeqRef.current || mutationsAtStart !== mutationSeqRef.current;
    try {
      const link = await getClientLink(id);
      if (stale()) return;
      setLoad({ status: 'ready', link });
      loadedRef.current = true;
      if (link.latestSubmission) void markPicksSeen(link.id, link.latestSubmission.submittedAt);
    } catch (err) {
      if (stale()) return;
      const message = apiErrorCopy(err, t, {
        fallbackKey: 'clientLinks.errors.loadOne',
        audience: API_ERROR_AUDIENCES.PRODUCER,
      });
      if (loadedRef.current) toast.showError(message);
      else setLoad({ status: 'error', message });
    }
  }, [id, t, toast]);

  useFocusEffect(
    useCallback(() => {
      void fetchLink();
    }, [fetchLink]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchLink();
    setRefreshing(false);
  };

  // A PATCH returns the view without people or picks; keep those.
  const mergeView = useCallback((updated: ClientLinkView) => {
    mutationSeqRef.current += 1;
    setLoad((prev) =>
      prev.status === 'ready' && prev.link.id === updated.id
        ? { status: 'ready', link: { ...prev.link, ...updated } }
        : prev,
    );
  }, []);
  const actions = useClientLinkActions(mergeView);

  if (load.status !== 'ready') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <NativeHeader title={t('clientLinks.detail.title')} />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[6] }}>
          {load.status === 'loading' ? (
            <ActivityIndicator color={theme.text.secondary} />
          ) : (
            <Stack gap={3} style={{ alignItems: 'center' }}>
              <Text variant="callout" tone="secondary" align="center">
                {load.message}
              </Text>
              <Button label={t('common.retry')} variant="secondary" size="md" onPress={() => void fetchLink()} />
              <Button
                label={t('common.back')}
                variant="ghost"
                size="md"
                onPress={() => safeBack(router, '/(tabs)/projects')}
              />
            </Stack>
          )}
        </View>
      </View>
    );
  }

  const { link } = load;
  const active = isLinkActive(link);
  const busy = actions.isBusy(link.id);
  const submission = link.latestSubmission ?? null;
  const picks = submission ? orderedPicks(submission.picks) : [];
  const shows = [
    link.includePhotos ? t('clientLinks.detail.photos') : null,
    link.includeTapes ? t('clientLinks.detail.tapes') : null,
    link.includeNotes ? t('clientLinks.detail.notes') : null,
  ].filter((s): s is string => s !== null);
  const people = [...link.entries].sort((a, b) => a.position - b.position);
  // The number each shown person has on the client's page.
  const shownNumbers = new Map<string, number>();
  for (const entry of people) {
    if (isEntryVisible(entry)) shownNumbers.set(entry.applicationId, shownNumbers.size + 1);
  }
  const from = submission
    ? submission.reviewerName?.trim()
      ? t('clientLinks.picks.from', {
          name: submission.reviewerName.trim(),
          when: submittedLabel(submission.submittedAt, lang, t),
        })
      : t('clientLinks.picks.fromAnon', { when: submittedLabel(submission.submittedAt, lang, t) })
    : undefined;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <NativeHeader title={t('clientLinks.detail.title')} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />}
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: space[12],
          gap: space[6],
        }}
      >
        <Stack gap={2}>
          {!active ? (
            <View style={{ alignSelf: 'flex-start' }}>
              <Tag
                label={
                  inactiveAction(link) === 'extend' ? t('clientLinks.tagExpired') : t('clientLinks.tagOff')
                }
              />
            </View>
          ) : null}
          <Text variant="title2" accessibilityRole="header" uiDirection>
            {link.name}
          </Text>
          <Text variant="callout">
            {linkDetailLine({ ...link, visibleEntryCount: visibleEntryCount(link.entries) }, t)}
          </Text>
          <LinkUrl url={link.url} />
          <Text variant="subhead" tone="secondary">
            {statusLine(link, lang, t)}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space[2], paddingTop: space[2] }}>
            {active ? (
              <>
                <Button label={t('clientLinks.copy')} variant="secondary" size="sm" disabled={busy} onPress={() => void actions.copy(link)} />
                <Button label={t('clientLinks.share')} variant="secondary" size="sm" disabled={busy} onPress={() => void actions.share(link)} />
                <View style={{ flex: 1 }} />
                <HeaderTextButton
                  label={t('clientLinks.turnOff')}
                  tone="danger"
                  disabled={busy}
                  onPress={() => void actions.turnOff(link)}
                />
              </>
            ) : inactiveAction(link) === 'extend' ? (
              <Button label={t('clientLinks.extend')} variant="secondary" size="sm" disabled={busy} onPress={() => void actions.extend(link)} />
            ) : (
              <Button label={t('clientLinks.turnOn')} variant="secondary" size="sm" disabled={busy} onPress={() => void actions.turnOn(link)} />
            )}
          </View>
        </Stack>

        {submission ? (
          <ListGroup header={`${t('clientLinks.picks.header')} · ${picksSummary(submission.picks, t)}`} footer={from}>
            {picks.length > 0 ? (
              picks.map((pick) => (
                <ListRow
                  key={pick.applicationId}
                  title={pick.talentName}
                  subtitle={pick.comment?.trim() ? isolateLines(pick.comment.trim()) : undefined}
                  leading={
                    <View style={{ width: 18 }}>
                      {pick.favourite ? <StarGlyph color={theme.accentText} /> : null}
                    </View>
                  }
                  accessibilityLabel={[
                    pick.talentName,
                    pick.favourite ? t('clientLinks.picks.favouriteA11y') : null,
                    pick.comment?.trim() || null,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                />
              ))
            ) : (
              <ListRow kind="fact" title={t('clientLinks.picks.noFavourites')} />
            )}
          </ListGroup>
        ) : (
          <Stack gap={2}>
            <Text variant="footnote" tone="secondary" accessibilityRole="header" style={{ paddingHorizontal: space[4] }}>
              {t('clientLinks.picks.header')}
            </Text>
            <Text variant="callout" tone="secondary" style={{ paddingHorizontal: space[4] }}>
              {t('clientLinks.picks.none')}
            </Text>
          </Stack>
        )}

        <ListGroup>
          <ListRow kind="fact" title={t('clientLinks.detail.role')} value={link.roleTitle} />
          <ListRow kind="fact" title={t('clientLinks.detail.pin')} value={link.pin ?? t('clientLinks.detail.noPin')} />
          <ListRow
            kind="fact"
            title={t('clientLinks.detail.lastViewed')}
            value={
              link.lastViewedAt
                ? submittedLabel(link.lastViewedAt, lang, t)
                : t('clientLinks.detail.neverViewed')
            }
          />
          <ListRow
            kind="fact"
            title={t('clientLinks.detail.shows')}
            value={shows.length > 0 ? shows.join(' · ') : t('clientLinks.detail.nothingExtra')}
          />
        </ListGroup>

        {people.length > 0 ? (
          <ListGroup header={t('clientLinks.detail.people')}>
            {people.map((entry) => {
              const shown = shownNumbers.get(entry.applicationId);
              return (
                <ListRow
                  key={entry.applicationId}
                  title={shown !== undefined ? `${shown}. ${isolate(entry.talentName)}` : entry.talentName}
                  subtitle={shown === undefined ? t('clientLinks.detail.notShown') : undefined}
                />
              );
            })}
          </ListGroup>
        ) : null}

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[4] }}>
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <LockGlyph size={14} color={theme.text.secondary} />
          </View>
          <Text variant="footnote" tone="secondary" style={{ flex: 1 }}>
            {t('clientLinks.detail.footnote')}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

export default withProducerRoute(ClientLinkDetailScreen);
