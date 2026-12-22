import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Stack, Tag, Text } from '@/src/design/components';
import { StateIllustration } from '@/src/design/illustrations/StateIllustration';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { formatDay } from '@/src/lib/date-format';
import { detailFactCells, shootFact } from '@/src/lib/detail-layout';
import { getOpenRole, listOpenRoles } from '@/src/lib/discovery-client';
import { locationLabel } from '@/src/lib/location-labels';
import { formatEgp, payDisplayOf } from '@/src/lib/pay-display';
import { loadProjectRoles, sharedProjectPay } from '@/src/lib/project-page';
import {
  PROJECT_FROM_ROLE,
  queueApplyIntent,
  ROLE_INTENT_APPLY,
} from '@/src/lib/role-apply-gate';
import { withTalentRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { getProducerPublicProfile } from '@/src/lib/profile-client';
import { FactsRow, SectionCard } from '@/src/screens/detail/DetailCards';
import { DetailTopBar, useDetailTopInset } from '@/src/screens/detail/DetailTopBar';
import { ProducerTrustRow } from '@/src/screens/detail/ProducerTrustRow';
import { ProjectRoleList } from '@/src/screens/search/ProjectRoleList';
import type { ProducerPublicProfile } from '@/src/shared/dto/credits';
import type { DiscoverRoleView } from '@/src/shared/dto/discovery';
import { useProjectTypeDisplay } from '@/src/store/project-types';

// =============================================================================
// Talent project page, round 4 (design reference "Project page B, picked, no
// media").
// -----------------------------------------------------------------------------
// UI pass (RoleDetail board shape): round Back floating on top, then one
// solid lead card: the project type tag, the title, who's casting (logo or
// initials, name, check, trust line) and the facts row (Pay when the whole
// project pays the same, Shoot dates, Where) with the apply-by date. Then
// the project's roles each with Apply, and the note that the address comes
// only with a booking. No floating bar: there is no single main action (each
// role has its own Apply). No media strip: projects have no photo or video.
//
// Opened from a role (`id` is the ROLE the talent came from): there is no
// talent-side project read, so the role carries the project and the other
// roles come from the feed (src/lib/project-page.ts, best-effort). The count
// and the project-wide pay wait until that lookup has settled with a whole
// answer. Apply
// opens that role's page with the apply step started, so the fit check and
// the note sheet stay in one place.
// =============================================================================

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
  const topInset = useDetailTopInset();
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

  if (load.status === 'loading') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <DetailTopBar onBack={goBack} />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      </View>
    );
  }

  if (load.status === 'error') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <DetailTopBar onBack={goBack} />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[5] }}>
          <Stack gap={4} style={{ alignItems: 'center' }}>
            <StateIllustration kind="quiet-on-set" />
            <Text variant="title3" align="center">
              {t('roles.errors.title')}
            </Text>
            <Text variant="callout" tone="secondary" align="center">
              {load.message}
            </Text>
            <Button
              label={t('common.retry')}
              variant="secondary"
              size="md"
              onPress={() => {
                setLoad({ status: 'loading' });
                void refresh();
              }}
            />
            <Button
              label={t('common.back')}
              variant="ghost"
              size="md"
              onPress={goBack}
            />
          </Stack>
        </View>
      </View>
    );
  }

  const { seed, roles, siblings } = load;
  const project = seed.project;
  const typeDisplay = describeType(project);
  const shoot = shootFact(project, lang);
  const placeText = locationLabel(project.city, project.governorate, lang);

  // Pay belongs to roles: the card states it only when the whole project
  // is known and every role pays the same, never the seed's pay as a guess.
  const pay = siblings === 'known' ? sharedProjectPay(roles) : null;
  const payText =
    pay?.kind === 'shared'
      ? (() => {
          const display = payDisplayOf(pay.payStatus, pay.payAmountEgp);
          return display.kind === 'amount'
            ? formatEgp(display.amountEgp, lang)
            : t(`projects.role.payStatus.${display.status}`);
        })()
      : null;
  const facts = detailFactCells({ pay: payText, shoot, place: placeText }, t);
  const closes = project.applyDeadline
    ? t('search.deadline.applyBy', { date: formatDay(project.applyDeadline, lang) })
    : null;

  const openProducer = () =>
    router.push({
      pathname: '/profiles/producer/[id]',
      params: { id: project.producer.id },
    } as never);
  const openRole = (roleId: string, apply: boolean) => {
    // The role the talent came from is one step back: return to it (with the
    // apply intent queued) instead of stacking a second copy of it.
    if (roleId === seed.id && from === PROJECT_FROM_ROLE && router.canGoBack()) {
      if (apply) queueApplyIntent(roleId);
      router.back();
      return;
    }
    router.push({
      pathname: '/roles/[id]',
      params: apply ? { id: roleId, intent: ROLE_INTENT_APPLY } : { id: roleId },
    } as never);
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <DetailTopBar onBack={goBack} />
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: topInset,
          paddingBottom: space[8] + safeBottom,
          gap: space[5],
        }}
      >
        <SectionCard gap={4}>
          <Tag label={typeDisplay.label} alignSelf="flex-start" />
          <Text variant="title1" accessibilityRole="header" uiDirection>
            {project.title}
          </Text>
          <ProducerTrustRow
            name={project.producer.companyName}
            verified={project.producer.verified}
            profile={producer}
            onPress={openProducer}
          />
          <FactsRow cells={facts} />
          {closes ? (
            <Text variant="subhead" tone="secondary" tabular>
              {closes}
            </Text>
          ) : null}
        </SectionCard>

        <ProjectRoleList
          roles={roles}
          lang={lang}
          count={siblings === 'known' ? roles.length : null}
          onOpen={openRole}
        />

        <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[1] }}>
          {t('roles.project.footnote')}
        </Text>
      </ScrollView>
    </View>
  );
}

export default withTalentRoute(ProjectPageScreen);
