import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  EmptyState,
  Hero,
  Notice,
  ScreenHeader,
  Section,
  Stack,
  Tag,
  Text,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { formatDay } from '@/src/lib/date-format';
import { shootFact } from '@/src/lib/detail-layout';
import { getOpenRole, listOpenRoles } from '@/src/lib/discovery-client';
import { cityLabel } from '@/src/lib/location-labels';
import { loadProjectRoles } from '@/src/lib/project-page';
import { PROJECT_FROM_ROLE } from '@/src/lib/role-apply-gate';
import { withTalentRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { getProducerPublicProfile } from '@/src/lib/profile-client';
import { DetailShell } from '@/src/screens/detail/DetailShell';
import { ProducerTrustRow } from '@/src/screens/detail/ProducerTrustRow';
import { ProjectRoleList } from '@/src/screens/search/ProjectRoleList';
import type { ProducerPublicProfile } from '@/src/shared/dto/credits';
import type { DiscoverRoleView } from '@/src/shared/dto/discovery';
import { useProjectTypeDisplay } from '@/src/store/project-types';

// =============================================================================
// Talent project page: every open role on one project. No design of its
// own; built in the shape of the design's project page: Back and "Project
// details", the cover banner, the type chip, the title as the large title,
// "type · dates · city" and the apply-by line; then "Roles" (one card of
// icon rows; a tap opens the role, where the talent applies), "Project
// owner" and the amber note that the address comes only with a booking.
//
// Opened from a role (`id` is the ROLE the talent came from): there is no
// talent-side project read, so the role carries the project and the other
// roles come from the feed (src/lib/project-page.ts, best-effort). The count
// waits until that lookup has settled with a whole answer.
// =============================================================================

/** The cover banner's height (the design's 210 pt). */
const BANNER_HEIGHT = 210;

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
      status: 'ready';
      seed: DiscoverRoleView;
      roles: DiscoverRoleView[];
      /**
       * The sibling lookup's answer: 'pending' until it settles, 'known' when
       * it read the whole project, 'partial' on a failure, a title too short
       * to search, or a page cap. Only 'known' shows a count and shared pay.
       */
      siblings: 'pending' | 'known' | 'partial';
    };

function ProjectPageScreen() {
  const { t, i18n } = useTranslation();
  const describeType = useProjectTypeDisplay();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [producer, setProducer] = useState<ProducerPublicProfile | null>(null);
  const hasLoadedRef = useRef(false);
  const { bottom: safeBottom } = useSafeAreaInsets();

  const refresh = useCallback(async () => {
    if (!id) {
      setLoad({ status: 'error', message: t('roles.errors.body') });
      return;
    }
    try {
      const seed = await getOpenRole(id);
      // Paint the project with its first role at once; the siblings follow.
      setLoad((prev) =>
        prev.status === 'ready' && prev.seed.id === seed.id
          ? { ...prev, seed }
          : { status: 'ready', seed, roles: [seed], siblings: 'pending' },
      );
      hasLoadedRef.current = true;
      void getProducerPublicProfile(seed.project.producer.id)
        .then(setProducer)
        .catch(() => setProducer(null));
      void loadProjectRoles(seed, listOpenRoles)
        .then((found) =>
          setLoad({
            status: 'ready',
            seed,
            roles: found.roles,
            siblings: found.exhaustive ? 'known' : 'partial',
          }),
        )
        .catch(() =>
          setLoad((prev) =>
            prev.status === 'ready' ? { ...prev, siblings: 'partial' } : prev,
          ),
        );
    } catch (err) {
      if (!hasLoadedRef.current) {
        setLoad({
          status: 'error',
          message: apiErrorCopy(err, t, { fallbackKey: 'roles.errors.body' }),
        });
      }
    }
  }, [id, t]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const goBack = () => safeBack(router, '/(tabs)/explore');
  const header = <ScreenHeader title={t('roles.project.title')} onBack={goBack} />;

  if (load.status !== 'ready') {
    return (
      <DetailShell>
        <ScrollView contentContainerStyle={{ paddingHorizontal: space[4], paddingTop: space[2], gap: space[6] }}>
          {header}
          {load.status === 'loading' ? (
            <View style={{ paddingVertical: space[8], alignItems: 'center' }}>
              <ActivityIndicator color={theme.text.secondary} accessibilityLabel={t('common.loading')} />
            </View>
          ) : (
            <EmptyState
              message={load.message}
              action={{
                label: t('common.retry'),
                onPress: () => {
                  setLoad({ status: 'loading' });
                  void refresh();
                },
              }}
            />
          )}
        </ScrollView>
      </DetailShell>
    );
  }

  const { seed, roles, siblings } = load;
  const project = seed.project;
  const shoot = shootFact(project, lang);
  const city = project.city?.trim();
  // "Commercial · 12–14 Jan · Giza": type, dates, city.
  const metaLine = [describeType(project).label, shoot?.span ?? null, city ? cityLabel(city, lang) : null]
    .filter(Boolean)
    .join(' · ');
  const closes = project.applyDeadline
    ? t('search.deadline.applyBy', { date: formatDay(project.applyDeadline, lang) })
    : null;

  const openProducer = () =>
    router.push({
      pathname: '/profiles/producer/[id]',
      params: { id: project.producer.id },
    } as never);
  const openRole = (roleId: string) => {
    // The role the talent came from is one step back: return to it instead
    // of stacking a second copy of it.
    if (roleId === seed.id && from === PROJECT_FROM_ROLE && router.canGoBack()) {
      router.back();
      return;
    }
    router.push({ pathname: '/roles/[id]', params: { id: roleId } } as never);
  };

  return (
    <DetailShell>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: space[8] + safeBottom,
          gap: space[6],
        }}
      >
        {header}

        {/* The banner, the type chip, the title and the one line of facts. */}
        <Stack gap={3}>
          {project.coverUrl ? (
            <Hero source={{ uri: project.coverUrl }} accessibilityLabel={project.title} height={BANNER_HEIGHT} />
          ) : null}
          <Tag label={describeType(project).label} tone="accent" alignSelf="flex-start" />
          <Text variant="largeTitle" accessibilityRole="header" uiDirection>
            {project.title}
          </Text>
          {metaLine ? (
            <Text variant="callout" tone="secondary" uiDirection>
              {metaLine}
            </Text>
          ) : null}
          {closes ? (
            <Text variant="subhead" tone="secondary" tabular>
              {closes}
            </Text>
          ) : null}
        </Stack>

        <Section
          title={
            siblings === 'known'
              ? t('roles.project.rolesTitle', { count: roles.length })
              : t('roles.project.rolesTitleNoCount')
          }
        >
          <ProjectRoleList roles={roles} lang={lang} onOpen={openRole} />
        </Section>

        <Section title={t('roles.detail.owner')}>
          <ProducerTrustRow
            name={project.producer.companyName}
            verified={project.producer.verified}
            profile={producer}
            onPress={openProducer}
          />
        </Section>

        <Notice message={t('roles.project.footnote')} />
      </ScrollView>
    </DetailShell>
  );
}

export default withTalentRoute(ProjectPageScreen);
