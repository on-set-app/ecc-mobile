import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';

import {
  Button,
  EmptyState,
  ListGroup,
  ListRow,
  Notice,
  Section,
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
  orderedPicks,
  peopleCountLabel,
  picksSummary,
  statusLine,
  submittedLabel,
  visibleEntryCount,
} from '@/src/lib/client-links';
import { withProducerRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { LinkUrl } from '@/src/screens/client-links/LinkCard';
import { Fact, FactsCard } from '@/src/screens/casting/FactsCard';
import { ProjectPage, ProjectPageState } from '@/src/screens/projects/ProjectPage';
import { useClientLinkActions } from '@/src/screens/client-links/useClientLinkActions';
import type { ClientLinkDetail, ClientLinkView } from '@/src/shared/dto/client-link';
import { isolate } from '@/src/lib/bidi';

// =============================================================================
// Client link detail (producer) — pushed from R-18, and the target of the
// CLIENT_PICKS_RECEIVED notification (`/client-links/:id`).
// -----------------------------------------------------------------------------
// Built from the design's parts (the design draws no client links): the
// ProjectPage frame, then one facts card (the state chip, the name, the URL
// in mono, and label-value rows: role, people, "Expires Sun 8 Nov · 14
// views", PIN, last opened, what the page shows). Then Copy and Share, and
// the danger Turn off (Undo turns it back on), or Turn on / Extend 7 days
// when it is not active. Then the latest picks (favourites first with a
// star, the client's comments, who sent them and when) and the people in the
// order the client sees them; a closing Notice.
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

  const onBack = () => safeBack(router, '/(tabs)/projects');
  const title = t('clientLinks.detail.title');

  if (load.status !== 'ready') {
    return (
      <ProjectPage title={title} onBack={onBack}>
        {load.status === 'loading' ? (
          <ProjectPageState error={null} errorTitle={title} />
        ) : (
          <View style={{ paddingHorizontal: space[4], paddingTop: space[2] }}>
            <EmptyState message={load.message} action={{ label: t('common.retry'), onPress: () => void fetchLink() }} />
          </View>
        )}
      </ProjectPage>
    );
  }

  const { link } = load;
  const active = isLinkActive(link);
  const busy = actions.isBusy(link.id);
  const submission = link.latestSubmission ?? null;
  const picks = submission ? orderedPicks(submission.picks) : [];
  const shows = [
    link.includePhotos ? t('clientLinks.detail.photos') : null,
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
    <ProjectPage title={title} onBack={onBack}>
      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />}
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: space[12],
          gap: space[6],
        }}
      >
        {/* The facts card: the state chip, the name and the URL, then
            label-value rows. */}
        <FactsCard
          head={
            <>
              <Tag
                tone={active ? 'success' : 'neutral'}
                alignSelf="flex-start"
                label={
                  active
                    ? t('clientLinks.tagActive')
                    : inactiveAction(link) === 'extend'
                      ? t('clientLinks.tagExpired')
                      : t('clientLinks.tagOff')
                }
              />
              <Text variant="title2" accessibilityRole="header" uiDirection>
                {link.name}
              </Text>
              <LinkUrl url={link.url} />
            </>
          }
        >
          <Fact label={t('clientLinks.detail.role')} value={link.roleTitle} />
          <Fact label={t('clientLinks.detail.peopleCount')} value={peopleCountLabel(visibleEntryCount(link.entries), t)} />
          <Fact label={t('clientLinks.detail.status')} value={statusLine(link, lang, t)} />
          <Fact label={t('clientLinks.detail.pin')} value={link.pin ?? t('clientLinks.detail.noPin')} />
          <Fact
            label={t('clientLinks.detail.lastViewed')}
            value={link.lastViewedAt ? submittedLabel(link.lastViewedAt, lang, t) : t('clientLinks.detail.neverViewed')}
          />
          <Fact
            label={t('clientLinks.detail.shows')}
            value={shows.length > 0 ? shows.join(' · ') : t('clientLinks.detail.nothingExtra')}
          />
        </FactsCard>

        {/* Copy and Share side by side, then the danger action; a link that
            is off offers Turn on or Extend instead. */}
        {active ? (
          <Stack gap={3}>
            <Stack direction="row" gap={3}>
              <View style={{ flex: 1 }}>
                <Button
                  label={t('clientLinks.copy')}
                  variant="secondary"
                  size="lg"
                  fullWidth
                  disabled={busy}
                  onPress={() => void actions.copy(link)}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  label={t('clientLinks.share')}
                  variant="secondary"
                  size="lg"
                  fullWidth
                  disabled={busy}
                  onPress={() => void actions.share(link)}
                />
              </View>
            </Stack>
            <Button
              label={t('clientLinks.turnOff')}
              variant="destructive"
              size="lg"
              fullWidth
              disabled={busy}
              onPress={() => void actions.turnOff(link)}
            />
          </Stack>
        ) : (
          <Button
            label={inactiveAction(link) === 'extend' ? t('clientLinks.extend') : t('clientLinks.turnOn')}
            variant="secondary"
            size="lg"
            fullWidth
            disabled={busy}
            onPress={() => void (inactiveAction(link) === 'extend' ? actions.extend(link) : actions.turnOn(link))}
          />
        )}

        <Section title={t('clientLinks.picks.header')}>
          {submission ? (
            <ListGroup footer={[picksSummary(submission.picks, t), from].filter(Boolean).join(' · ')}>
              {picks.length > 0 ? (
                picks.map((pick) => (
                  <ListRow
                    key={pick.applicationId}
                    icon={pick.favourite ? 'star' : 'person.fill'}
                    title={pick.talentName}
                    subtitle={pick.comment?.trim() ? isolateLines(pick.comment.trim()) : undefined}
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
            <EmptyState message={t('clientLinks.picks.none')} />
          )}
        </Section>

        {people.length > 0 ? (
          <Section title={t('clientLinks.detail.people')}>
            <ListGroup>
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
          </Section>
        ) : null}

        <Notice message={t('clientLinks.detail.footnote')} />
      </ScrollView>
    </ProjectPage>
  );
}

export default withProducerRoute(ClientLinkDetailScreen);
