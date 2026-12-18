import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';

import { Button, NativeHeader, Stack, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { getProject } from '@/src/lib/project-client';
import { opensOnBoard } from '@/src/lib/project-board';
import { withProducerRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { ProjectBoard } from '@/src/screens/projects/board/ProjectBoard';
import { ProjectOverview } from '@/src/screens/projects/ProjectOverview';
import type { ProjectView } from '@/src/shared/dto/project';

// =============================================================================
// /projects/[id] — a project (simplification step 4).
// -----------------------------------------------------------------------------
// A live or closed project with roles opens on its applicants board (New ·
// Shortlist · Offers · Booked, src/screens/projects/board). Anything else
// (a draft, a project in review or needing changes, one without roles)
// opens on the project overview, as before. The project is read once here
// to choose; each view then keeps itself fresh on focus.
//
// Params: `roleId` (the role to open on; empty = all roles) and `segment`
// (new | shortlist | offers | booked | no), set by the Needs you rows and by
// the old /projects/[id]/applications route, which redirects here.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; project: ProjectView };

function ProjectScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    getProject(id)
      .then((project) => {
        if (!cancelled) setLoad({ status: 'ready', project });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message = err instanceof ApiError ? err.message : t('projects.errors.load');
        setLoad({ status: 'error', message });
      });
    return () => {
      cancelled = true;
    };
  }, [id, t, attempt]);

  if (load.status === 'ready') {
    return opensOnBoard(load.project) ? (
      <ProjectBoard initialProject={load.project} />
    ) : (
      <ProjectOverview initialProject={load.project} />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <NativeHeader title="" />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[6] }}>
        {load.status === 'loading' ? (
          <ActivityIndicator color={theme.text.secondary} />
        ) : (
          <Stack gap={3} style={{ alignItems: 'center' }}>
            <Text variant="title3" align="center">
              {t('projects.errors.title')}
            </Text>
            <Text variant="callout" tone="secondary" align="center">
              {load.message}
            </Text>
            <Button
              label={t('projects.errors.retry')}
              variant="secondary"
              size="md"
              onPress={() => {
                setLoad({ status: 'loading' });
                setAttempt((n) => n + 1);
              }}
            />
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

export default withProducerRoute(ProjectScreen);
