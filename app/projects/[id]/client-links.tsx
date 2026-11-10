import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  ListGroup,
  ListRow,
  NativeHeader,
  Stack,
  Tag,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { API_ERROR_AUDIENCES, apiErrorCopy } from '@/src/lib/api-error-copy';
import { listClientLinks } from '@/src/lib/client-link-client';
import { getSeenPicks } from '@/src/lib/client-link-seen';
import {
  activeLinkCount,
  inactiveAction,
  inactiveSubtitle,
  partitionLinks,
  submittedLabel,
  unseenPickLinks,
  type SeenMap,
} from '@/src/lib/client-links';
import { withProducerRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { LinkGlyph, StarGlyph } from '@/src/screens/client-links/glyphs';
import { LinkCard } from '@/src/screens/client-links/LinkCard';
import { useClientLinkActions } from '@/src/screens/client-links/useClientLinkActions';
import {
  CLIENT_LINK_MAX_ACTIVE_PER_PROJECT,
  type ClientLinkView,
} from '@/src/shared/dto/client-link';

// =============================================================================
// R-18 Client links (producer) — pushed from the project screen.
// -----------------------------------------------------------------------------
// The project's shareable shortlists:
//   1. Picks banner — when a client sent picks the producer has not opened
//      on this device yet ("seen" lives in AsyncStorage). Opens that link.
//   2. Active — one card per link: Copy, Share, Turn off (toast with Undo,
//      which turns it back on; the link stops working the moment it is off).
//   3. Expired or turned off — tap for Turn on / Extend 7 days, or the link.
//   4. Empty state per pilot when there are none.
// The one committing action, "Create link", sits in the bottom bar and opens
// the R-18-new sheet. Refetches on focus (after the sheet) and on pull.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; links: ClientLinkView[] };

function ClientLinksScreen() {
  const { id: projectId } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();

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

  const onInactivePress = (link: ClientLinkView) => {
    const action = inactiveAction(link);
    confirmSheet.show({
      presentation: 'menu',
      title: link.name,
      cancelLabel: t('common.cancel'),
      actions: [
        action === 'extend'
          ? { label: t('clientLinks.extend'), variant: 'secondary', onPress: () => void actions.extend(link) }
          : { label: t('clientLinks.turnOn'), variant: 'secondary', onPress: () => void actions.turnOn(link) },
        { label: t('clientLinks.openDetail'), variant: 'secondary', onPress: () => openLink(link) },
      ],
    });
  };

  if (load.status !== 'ready') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <NativeHeader title={t('clientLinks.title')} />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[6] }}>
          {load.status === 'loading' ? (
            <ActivityIndicator color={theme.text.secondary} />
          ) : (
            <Stack gap={3} style={{ alignItems: 'center' }}>
              <Text variant="callout" tone="secondary" align="center">
                {load.message}
              </Text>
              <Button label={t('common.retry')} variant="secondary" size="md" onPress={() => void fetchLinks()} />
              <Button
                label={t('common.back')}
                variant="ghost"
                size="md"
                onPress={() => safeBack(router, (projectId ? `/projects/${projectId}` : '/(tabs)/projects') as never)}
              />
            </Stack>
          )}
        </View>
      </View>
    );
  }

  const empty = links.length === 0;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <NativeHeader title={t('clientLinks.title')} />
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
        {unseen.length > 0 ? (
          <PicksBanner
            body={
              unseen.length === 1
                ? t('clientLinks.picks.bannerBody', {
                    name: unseen[0].name,
                    when: submittedLabel(unseen[0].latestSubmissionAt ?? '', lang, t),
                  })
                : t('clientLinks.picks.bannerMany', { count: unseen.length })
            }
            onOpen={() => openLink(unseen[0])}
          />
        ) : null}

        {active.length > 0 ? (
          <Stack gap={3}>
            <Text variant="headline" accessibilityRole="header">
              {t('clientLinks.activeHeader')}
            </Text>
            {active.map((link) => (
              <LinkCard
                key={link.id}
                link={link}
                busy={actions.isBusy(link.id)}
                onOpen={() => openLink(link)}
                onCopy={() => void actions.copy(link)}
                onShare={() => void actions.share(link)}
                onTurnOff={() => void actions.turnOff(link)}
              />
            ))}
          </Stack>
        ) : null}

        {empty ? (
          <Stack gap={3} style={{ alignItems: 'center', paddingTop: space[10], paddingHorizontal: space[4] }}>
            <LinkGlyph size={28} color={theme.text.secondary} />
            <Text variant="title3" align="center">
              {t('clientLinks.emptyTitle')}
            </Text>
            <Text variant="callout" tone="secondary" align="center">
              {t('clientLinks.emptyBody')}
            </Text>
          </Stack>
        ) : null}

        {inactive.length > 0 ? (
          <ListGroup header={t('clientLinks.inactiveHeader')}>
            {inactive.map((link) => (
              <ListRow
                key={link.id}
                title={link.name}
                subtitle={inactiveSubtitle(link, lang, t)}
                leading={<LinkGlyph color={theme.text.secondary} />}
                trailing={
                  <Tag
                    label={
                      inactiveAction(link) === 'extend'
                        ? t('clientLinks.tagExpired')
                        : t('clientLinks.tagOff')
                    }
                  />
                }
                disabled={actions.isBusy(link.id)}
                onPress={() => onInactivePress(link)}
              />
            ))}
          </ListGroup>
        ) : null}
      </ScrollView>

      <SafeAreaView
        edges={['bottom']}
        style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[3] }}
      >
        <Button
          label={t('clientLinks.create')}
          variant="primary"
          size="lg"
          fullWidth
          onPress={onCreate}
        />
      </SafeAreaView>
    </View>
  );
}

/** The one box on the screen: the producer acts on it. */
function PicksBanner({ body, onOpen }: { body: string; onOpen: () => void }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  return (
    <View style={{ backgroundColor: theme.accentSoft, borderRadius: radius.lg, padding: space[4] }}>
      <Stack gap={3}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[3] }}>
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ paddingTop: 2 }}>
            <StarGlyph color={theme.accentText} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="headline">{t('clientLinks.picks.bannerTitle')}</Text>
            <Text variant="subhead" tone="secondary">
              {body}
            </Text>
          </View>
        </View>
        <View style={{ alignSelf: 'flex-start' }}>
          <Button label={t('clientLinks.picks.bannerAction')} variant="secondary" size="sm" onPress={onOpen} />
        </View>
      </Stack>
    </View>
  );
}

export default withProducerRoute(ClientLinksScreen);
