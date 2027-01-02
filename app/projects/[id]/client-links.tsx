import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, View } from 'react-native';

import {
  ActionMenu,
  EmptyState,
  ListGroup,
  ListRow,
  Notice,
  Section,
  useToast,
  type ConfirmSheetAction,
  useScrollUnderNavBar,
} from '@/src/design/components';
import { PlusGlyph } from '@/src/design/icons/glyphs';
import { MoreIcon } from '@/src/design/icons/MoreIcon';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { API_ERROR_AUDIENCES, apiErrorCopy } from '@/src/lib/api-error-copy';
import { listClientLinks } from '@/src/lib/client-link-client';
import { getSeenPicks } from '@/src/lib/client-link-seen';
import {
  activeLinkCount,
  activeMetaLine,
  inactiveAction,
  inactiveSubtitle,
  linkDetailLine,
  partitionLinks,
  submittedLabel,
  unseenPickLinks,
  type SeenMap,
} from '@/src/lib/client-links';
import { withProducerRoute } from '@/src/lib/route-guard';
import { BarGlyphButton } from '@/src/screens/projects/BarGlyphButton';
import { ProjectPage, ProjectPageState } from '@/src/screens/projects/ProjectPage';
import { useClientLinkActions } from '@/src/screens/client-links/useClientLinkActions';
import {
  CLIENT_LINK_MAX_ACTIVE_PER_PROJECT,
  type ClientLinkView,
} from '@/src/shared/dto/client-link';

// =============================================================================
// R-18 Client links (producer) — pushed from the project screen.
// -----------------------------------------------------------------------------
// The project's shareable shortlists, built from the design's parts (the
// design draws no client links): the ProjectPage frame, a round "+" (Create
// link, which opens the R-18-new form), and flush rows (link icon, name,
// "role · N people", "Expires … · N views"):
//   1. New picks — one row when a client sent picks the producer has not
//      opened on this device yet ("seen" lives in AsyncStorage).
//   2. Active — a tap opens the link; its "…" has Copy, Share and Turn off
//      (toast with Undo; the link stops working the moment it is off).
//   3. Expired or turned off — tap for Turn on / Extend 7 days, or the link.
//   4. An EmptyState with "Create link" when there are none.
// A closing Notice: contact details are always hidden. Refetches on focus
// (after the form) and on pull.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; links: ClientLinkView[] };

function ClientLinksScreen() {
  const underNavBar = useScrollUnderNavBar();
  const { id: projectId } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const toast = useToast();

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [seen, setSeen] = useState<SeenMap>({});
  const [refreshing, setRefreshing] = useState(false);
  const loadedRef = useRef(false);
  // A GET that started before a newer GET, or before a PATCH landed, would
  // put back the old state (a link just turned off showing as active): drop it.
  const fetchSeqRef = useRef(0);
  const mutationSeqRef = useRef(0);

  const fetchLinks = useCallback(async () => {
    if (!projectId) return;
    const request = ++fetchSeqRef.current;
    const mutationsAtStart = mutationSeqRef.current;
    const stale = () =>
      request !== fetchSeqRef.current || mutationsAtStart !== mutationSeqRef.current;
    try {
      const [result, seenMap] = await Promise.all([listClientLinks(projectId), getSeenPicks()]);
      if (stale()) return;
      setSeen(seenMap);
      setLoad({ status: 'ready', links: result.items });
      loadedRef.current = true;
    } catch (err) {
      if (stale()) return;
      const message = apiErrorCopy(err, t, {
        fallbackKey: 'clientLinks.errors.load',
        audience: API_ERROR_AUDIENCES.PRODUCER,
      });
      // A failed refresh keeps the list on screen; only a first load fails the screen.
      if (loadedRef.current) toast.showError(message);
      else setLoad({ status: 'error', message });
    }
  }, [projectId, t, toast]);

  useFocusEffect(
    useCallback(() => {
      void fetchLinks();
    }, [fetchLinks]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchLinks();
    setRefreshing(false);
  };

  const replaceLink = useCallback((updated: ClientLinkView) => {
    mutationSeqRef.current += 1;
    setLoad((prev) =>
      prev.status === 'ready'
        ? { status: 'ready', links: prev.links.map((l) => (l.id === updated.id ? updated : l)) }
        : prev,
    );
  }, []);
  const actions = useClientLinkActions(replaceLink);

  const links = useMemo(() => (load.status === 'ready' ? load.links : []), [load]);
  const { active, inactive } = partitionLinks(links);
  const unseen = unseenPickLinks(links, seen);

  const openLink = (link: ClientLinkView) =>
    router.push({ pathname: '/client-links/[id]', params: { id: link.id } } as never);

  const onCreate = () => {
    if (!projectId) return;
    if (activeLinkCount(links) >= CLIENT_LINK_MAX_ACTIVE_PER_PROJECT) {
      toast.showError(t('clientLinks.limitReached'));
      return;
    }
    router.push({ pathname: '/projects/[id]/client-links/new', params: { id: projectId } } as never);
  };

  // A link that is off: tapping it opens its menu, grown from the row.
  const inactiveMenuActions = (link: ClientLinkView): ConfirmSheetAction[] => [
    inactiveAction(link) === 'extend'
      ? { label: t('clientLinks.extend'), variant: 'secondary', onPress: () => void actions.extend(link) }
      : { label: t('clientLinks.turnOn'), variant: 'secondary', onPress: () => void actions.turnOn(link) },
    { label: t('clientLinks.openDetail'), variant: 'secondary', onPress: () => openLink(link) },
  ];

  const backHref: Href = projectId ? `/projects/${projectId}` : '/(tabs)/projects';
  const title = t('clientLinks.title');

  if (load.status !== 'ready') {
    return (
      <ProjectPage title={title} backFallback={backHref}>
        {load.status === 'loading' ? (
          <ProjectPageState error={null} errorTitle={title} />
        ) : (
          <View style={{ paddingHorizontal: space[4], paddingTop: space[2] }}>
            <EmptyState message={load.message} action={{ label: t('common.retry'), onPress: () => void fetchLinks() }} />
          </View>
        )}
      </ProjectPage>
    );
  }

  const empty = links.length === 0;
  // An active link's own actions, from its "…" (the menu grows from it): Copy, Share, Turn off.
  const activeMenuActions = (link: ClientLinkView): ConfirmSheetAction[] => [
    { label: t('clientLinks.copy'), variant: 'secondary', onPress: () => void actions.copy(link) },
    { label: t('clientLinks.share'), variant: 'secondary', onPress: () => void actions.share(link) },
    { label: t('clientLinks.turnOff'), variant: 'destructive', onPress: () => void actions.turnOff(link) },
  ];

  return (
    <ProjectPage
      title={title}
      backFallback={backHref}
      underNavBar
      items={[
        !empty && {
          type: 'button',
          label: t('clientLinks.create'),
          sf: 'plus',
          glyph: (color) => <PlusGlyph size={20} color={color} />,
          onPress: onCreate,
        },
      ]}
    >
      <ScrollView
        {...underNavBar}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />}
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: space[12],
          gap: space[6],
        }}
      >
        {/* Picks the producer has not opened on this device: one row that
            opens the (first) link with them. */}
        {unseen.length > 0 ? (
          <ListGroup>
            <ListRow
              icon="star"
              title={t('clientLinks.picks.bannerTitle')}
              subtitle={
                unseen.length === 1
                  ? t('clientLinks.picks.bannerBody', {
                      name: unseen[0].name,
                      when: submittedLabel(unseen[0].latestSubmissionAt ?? '', lang, t),
                    })
                  : t('clientLinks.picks.bannerMany', { count: unseen.length })
              }
              onPress={() => openLink(unseen[0])}
            />
          </ListGroup>
        ) : null}

        {empty ? (
          <EmptyState message={t('clientLinks.emptyBody')} action={{ label: t('clientLinks.create'), onPress: onCreate }} />
        ) : null}

        {active.length > 0 ? (
          <Section title={t('clientLinks.activeHeader')}>
            <ListGroup>
              {active.map((link) => {
                const subtitle = `${linkDetailLine(link, t)}\n${activeMetaLine(link, lang, t)}`;
                return (
                  <ListRow
                    key={link.id}
                    icon="link"
                    title={link.name}
                    subtitle={subtitle}
                    disabled={actions.isBusy(link.id)}
                    onPress={() => openLink(link)}
                    accessibilityLabel={t('clientLinks.openA11y', { name: `${link.name}, ${subtitle}` })}
                    trailingAction={
                      actions.isBusy(link.id) ? (
                        <BarGlyphButton accessibilityLabel={`${t('clientLinks.moreA11y')}: ${link.name}`} disabled>
                          <MoreIcon size={20} color={theme.text.secondary} />
                        </BarGlyphButton>
                      ) : (
                        <ActionMenu title={link.name} actions={activeMenuActions(link)}>
                          <BarGlyphButton accessibilityLabel={`${t('clientLinks.moreA11y')}: ${link.name}`}>
                            <MoreIcon size={20} color={theme.text.secondary} />
                          </BarGlyphButton>
                        </ActionMenu>
                      )
                    }
                  />
                );
              })}
            </ListGroup>
          </Section>
        ) : null}

        {inactive.length > 0 ? (
          <Section title={t('clientLinks.inactiveHeader')}>
            <ListGroup>
              {inactive.map((link) => {
                const row = (
                  <ListRow
                    key={link.id}
                    icon="link"
                    title={link.name}
                    subtitle={`${linkDetailLine(link, t)}\n${inactiveSubtitle(link, lang, t)}`}
                    disabled={actions.isBusy(link.id)}
                    menuTrigger
                  />
                );
                return actions.isBusy(link.id) ? (
                  row
                ) : (
                  <ActionMenu key={link.id} title={link.name} actions={inactiveMenuActions(link)}>
                    {row}
                  </ActionMenu>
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

export default withProducerRoute(ClientLinksScreen);
