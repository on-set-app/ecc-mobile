import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, View } from 'react-native';

import {
  Button,
  NativeHeader,
  ProducerLine,
  ProjectTypeTile,
  Stack,
  Text,
} from '@/src/design/components';
import { StateIllustration } from '@/src/design/illustrations/StateIllustration';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { isolate } from '@/src/lib/bidi';
import { formatDay } from '@/src/lib/date-format';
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
import { ProjectRoleList } from '@/src/screens/search/ProjectRoleList';
import { formatShootDates } from '@/src/screens/schedule/day-date';
import type { DiscoverRoleView } from '@/src/shared/dto/discovery';
import { useProjectTypeDisplay } from '@/src/store/project-types';

// =============================================================================
// Talent project page, round 4 (design canvas "Project page B, picked, no
// media").
// -----------------------------------------------------------------------------
// A compact header instead of a poster: the project-type tile, the title, the
// producer's logo (when they uploaded one), name and check. Then the facts on
// two lines (type · city · shoot dates; pay · closes), the project's roles
// each with Apply, and the note that the address comes only with a booking.
// No media strip: projects have no photo or video.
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
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const hasLoadedRef = useRef(false);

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
        .then((profile) => setLogoUrl(profile.logoUrl))
        .catch(() => setLogoUrl(null));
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

  if (load.status === 'loading') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <NativeHeader title="" />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      </View>
    );
  }

  if (load.status === 'error') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <NativeHeader title="" />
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
              onPress={() => safeBack(router, '/(tabs)/explore')}
            />
          </Stack>
        </View>
      </View>
    );
  }

  const { seed, roles, siblings } = load;
  const project = seed.project;
  const typeDisplay = describeType(project);
  const typeText = typeDisplay.label;
  const shootText = formatShootDates(project, lang, (count) =>
    t('roles.shootDaysCount', { count }),
  );
  const facts = [typeText, locationLabel(project.city, project.governorate, lang), shootText]
    .filter((part): part is string => Boolean(part))
    .map(isolate)
    .join(' · ');

  // Pay belongs to roles: the header states it only when the whole project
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
  const closes = project.applyDeadline
    ? t('search.deadline.applyBy', { date: formatDay(project.applyDeadline, lang) })
    : null;
  const terms = [payText, closes].filter(Boolean).join(' · ');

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
      <NativeHeader title="" />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: space[8],
          gap: space[4],
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[4] }}>
          <ProjectTypeTile type={typeDisplay.tileType} size="xl" />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="title1" accessibilityRole="header" uiDirection numberOfLines={3}>
              {project.title}
            </Text>
            <ProducerLine
              name={project.producer.companyName}
              verified={project.producer.verified}
              logoUrl={logoUrl}
              size="md"
              tone="primary"
              onPress={openProducer}
            />
          </View>
        </View>

        <View>
          {facts ? (
            <Text variant="subhead" weight="500" tabular uiDirection>
              {facts}
            </Text>
          ) : null}
          {terms ? (
            <Text variant="subhead" tone="secondary" tabular uiDirection>
              {terms}
            </Text>
          ) : null}
        </View>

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
