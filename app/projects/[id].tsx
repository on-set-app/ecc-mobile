import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  View,
} from 'react-native';

import {
  Button,
  GlassBackdrop,
  ProjectStatusBadge,
  Stack,
  Surface,
  Text,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { getProject } from '@/src/lib/project-client';
import type { ProjectView } from '@/src/shared/dto/project';

// =============================================================================
// Project detail — Sprint 1 = read view + a contextual hint when DRAFT.
// Edit, role-add, submit affordances arrive in Sprints 2 + 3.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; project: ProjectView };

export default function ProjectDetailScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const hasLoadedRef = useRef(false);

  const refresh = useCallback(async () => {
    if (!id) return;
    try {
      const project = await getProject(id);
      setLoad({ status: 'ready', project });
      hasLoadedRef.current = true;
    } catch (err) {
      if (!hasLoadedRef.current) {
        const message =
          err instanceof ApiError ? err.message : t('projects.errors.load');
        setLoad({ status: 'error', message });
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
      <GlassBackdrop intensity="none">
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      </GlassBackdrop>
    );
  }
  if (load.status === 'error') {
    return (
      <GlassBackdrop intensity="none">
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: space[5],
          }}
        >
          <Stack gap={4} style={{ alignItems: 'center' }}>
            <Text variant="h3" tone="primary">
              {t('projects.errors.title')}
            </Text>
            <Text variant="body" tone="secondary" align="center">
              {load.message}
            </Text>
            <Button
              label={t('common.back')}
              variant="secondary"
              size="md"
              onPress={() => router.back()}
            />
          </Stack>
        </View>
      </GlassBackdrop>
    );
  }

  const { project } = load;
  const locationLabel = project.city
    ? `${project.city}, ${project.governorate}`
    : project.governorate;

  return (
    <GlassBackdrop>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: space[5],
          paddingTop: space[2],
          paddingBottom: space[3],
        }}
      >
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Text variant="label" tone="secondary">
            {t('common.back')}
          </Text>
        </Pressable>
        <ProjectStatusBadge status={project.status} />
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: space[5], paddingBottom: space[16] }}
      >
        <Stack gap={5}>
          <Stack gap={2}>
            <Text variant="display" tone="primary">
              {project.titleAr}
            </Text>
            {project.titleEn ? (
              <Text variant="body" tone="secondary">
                {project.titleEn}
              </Text>
            ) : null}
            <View style={{ height: space[1] }} />
            <Text variant="caption" tone="tertiary" weight="600" style={{ letterSpacing: 0.6 }}>
              {t(`projects.types.${project.type}`).toUpperCase()} · {locationLabel.toUpperCase()}
            </Text>
          </Stack>

          {project.status === 'REJECTED' && project.rejectionReason ? (
            <Surface padding={4} radiusKey="md">
              <Stack gap={2}>
                <Text variant="caption" tone="danger" weight="600" style={{ letterSpacing: 0.6 }}>
                  {t('projects.detail.rejectedLabel').toUpperCase()}
                </Text>
                <Text variant="body" tone="primary">
                  {project.rejectionReason}
                </Text>
              </Stack>
            </Surface>
          ) : null}

          <Surface padding={5} radiusKey="lg">
            <Text variant="body" tone="primary">
              {project.descriptionAr}
            </Text>
            {project.descriptionEn ? (
              <Text
                variant="body"
                tone="secondary"
                style={{ marginTop: space[3] }}
              >
                {project.descriptionEn}
              </Text>
            ) : null}
          </Surface>

          {project.shootStart || project.shootEnd ? (
            <Surface padding={4} radiusKey="md">
              <Stack gap={1}>
                <Text variant="caption" tone="tertiary" weight="600" style={{ letterSpacing: 0.6 }}>
                  {t('projects.detail.shootDatesLabel').toUpperCase()}
                </Text>
                <Text variant="body" tone="primary">
                  {project.shootStart
                    ? new Date(project.shootStart).toLocaleDateString()
                    : t('projects.detail.tbd')}
                  {' → '}
                  {project.shootEnd
                    ? new Date(project.shootEnd).toLocaleDateString()
                    : t('projects.detail.tbd')}
                </Text>
              </Stack>
            </Surface>
          ) : null}

          <Stack gap={3}>
            <Text variant="caption" tone="tertiary" weight="600" style={{ letterSpacing: 0.6 }}>
              {t('projects.detail.rolesLabel', { count: project.roles.length }).toUpperCase()}
            </Text>
            {project.roles.length === 0 ? (
              <Surface padding={4} radiusKey="md">
                <Stack gap={1}>
                  <Text variant="body" tone="primary" weight="600">
                    {t('projects.detail.noRolesTitle')}
                  </Text>
                  <Text variant="caption" tone="secondary">
                    {t('projects.detail.noRolesHint')}
                  </Text>
                </Stack>
              </Surface>
            ) : (
              <Stack gap={2}>
                {project.roles.map((r) => (
                  <Surface key={r.id} padding={4} radiusKey="md">
                    <Stack gap={1}>
                      <Text variant="h3" tone="primary" weight="600">
                        {r.titleAr}
                      </Text>
                      <Text variant="caption" tone="secondary">
                        {t(`wizard.categories.options.${r.category}`)}
                      </Text>
                    </Stack>
                  </Surface>
                ))}
              </Stack>
            )}
          </Stack>
        </Stack>
      </ScrollView>
    </GlassBackdrop>
  );
}
