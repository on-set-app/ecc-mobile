import { useFocusEffect, useRouter } from 'expo-router';
import { type ReactNode, useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  I18nManager,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Button,
  NotificationBell,
  ProjectStatusBadge,
  Stack,
  Surface,
  Text,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { listOwnProjects } from '@/src/lib/project-client';
import type { ProjectView } from '@/src/shared/dto/project';
import { Roles } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';

// =============================================================================
// Producer's projects dashboard. Talents who navigate to /(tabs)/projects
// directly land on a quiet "this is for producers" view — but the tab bar
// in _layout.tsx hides this tab from talent users so it shouldn't normally
// be reachable.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; projects: ProjectView[] };

export default function ProjectsTab() {
  const theme = useTheme();
  const router = useRouter();
  const session = useSession();

  // Three states matter here. During hydration we hold the screen quiet
  // (a spinner, not the NotProducer splash) so a deep link landing during
  // app start doesn't flash "for producers" before the session resolves.
  if (session.status === 'loading') {
    return (
      <ScreenShell>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      </ScreenShell>
    );
  }

  const isProducer = session.status === 'signed-in' && session.pair.user.role === Roles.PRODUCER;

  if (!isProducer) {
    return <NotProducerView />;
  }

  const onCreate = () => router.push('/projects/new' as never);

  return (
    <ScreenShell>
      <ProjectsList
        onCreate={onCreate}
        onOpen={(id) => router.push({ pathname: '/projects/[id]', params: { id } } as never)}
        accent={theme.accent}
      />
      {/* Sprint 6 polish: persistent accent FAB anchored to the trailing
          edge. Visible whether the projects list is empty or populated;
          discovers the primary action without competing with project
          titles. RTL-safe via I18nManager.isRTL switch on left/right. */}
      <NewProjectFab onPress={onCreate} />
    </ScreenShell>
  );
}

// ON-SET flat tab-screen chrome — plain theme.bg canvas + safe area.
// Replaces the glass-era GlassBackdrop gradient wash.
function ScreenShell({ children }: { children?: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>{children}</SafeAreaView>
    </View>
  );
}

function NewProjectFab({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  // Clear the bottom tab bar (≈49pt iOS / 56dp Android) on top of the
  // home-indicator inset.
  const TAB_BAR_HEIGHT = 56;
  const bottom = insets.bottom + TAB_BAR_HEIGHT + space[3];
  const horizontal = space[5];
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={t('projects.newCta')}
      style={({ pressed }) => ({
        position: 'absolute',
        bottom,
        // RTL-aware: parks on the trailing edge in both directions.
        ...(I18nManager.isRTL ? { left: horizontal } : { right: horizontal }),
        height: 56,
        paddingHorizontal: space[5],
        borderRadius: 28,
        backgroundColor: theme.accent,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[2],
        shadowColor: '#000',
        shadowOpacity: 0.25,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
        elevation: 8,
        transform: [{ scale: pressed ? 0.97 : 1 }],
      })}
    >
      <Text variant="label" tone="onAccent" weight="700">
        ＋  {t('projects.newCta')}
      </Text>
    </Pressable>
  );
}

function ProjectsList({
  onCreate,
  onOpen,
  accent,
}: {
  onCreate: () => void;
  onOpen: (id: string) => void;
  accent: string;
}) {
  const { t } = useTranslation();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const hasLoadedRef = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const projects = await listOwnProjects();
      setLoad({ status: 'ready', projects });
      hasLoadedRef.current = true;
    } catch (err) {
      if (!hasLoadedRef.current) {
        const message =
          err instanceof ApiError ? err.message : t('projects.errors.load');
        setLoad({ status: 'error', message });
      }
      // else: keep existing data (stale-while-revalidate)
    }
  }, [t]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  }, [refresh]);

  if (load.status === 'loading') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={accent} />
      </View>
    );
  }
  if (load.status === 'error') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[5] }}>
        <Stack gap={4} style={{ alignItems: 'center' }}>
          <Text variant="h3" tone="primary">
            {t('projects.errors.title')}
          </Text>
          <Text variant="body" tone="secondary" align="center">
            {load.message}
          </Text>
          <Button label={t('projects.errors.retry')} variant="primary" size="md" onPress={refresh} />
        </Stack>
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={{
        paddingHorizontal: space[5],
        paddingTop: space[3],
        paddingBottom: space[16],
      }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={accent} />
      }
    >
      <Stack gap={5}>
        {/* Single header row — display title with the NotificationBell on
            the same line, matching the explore/discover tab header
            structure. The old tiny eyebrow row above it was retired. The
            primary "new project" action lives in <NewProjectFab/> in the
            parent. */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: space[3],
          }}
        >
          <Text variant="display" tone="primary" style={{ flex: 1 }}>
            {t('projects.title')}
          </Text>
          <View style={{ paddingTop: space[2] }}>
            <NotificationBell />
          </View>
        </View>

        {load.projects.length === 0 ? (
          <EmptyState onCreate={onCreate} />
        ) : (
          <Stack gap={3}>
            {load.projects.map((p) => (
              <Pressable key={p.id} onPress={() => onOpen(p.id)}>
                <ProjectListItem project={p} />
              </Pressable>
            ))}
          </Stack>
        )}
      </Stack>
    </ScrollView>
  );
}

function ProjectListItem({ project }: { project: ProjectView }) {
  const { t } = useTranslation();
  const meta = [
    project.city ? `${project.city}, ${project.governorate}` : project.governorate,
    project.roles.length === 0
      ? t('projects.list.noRoles')
      : t('projects.list.roleCount', { count: project.roles.length }),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Surface padding={4} radiusKey="lg" variant="solid">
      <Stack gap={2}>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: space[3],
          }}
        >
          <Text variant="h3" tone="primary" weight="600" numberOfLines={1} style={{ flex: 1 }}>
            {project.title}
          </Text>
          <ProjectStatusBadge status={project.status} />
        </View>
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          {meta}
        </Text>
      </Stack>
    </Surface>
  );
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  const { t } = useTranslation();
  return (
    <Surface padding={5} radiusKey="lg" variant="solid">
      <Stack gap={3} style={{ alignItems: 'center' }}>
        <Text variant="h2" tone="primary" weight="700" align="center">
          {t('projects.empty.title')}
        </Text>
        <Text variant="body" tone="secondary" align="center">
          {t('projects.empty.subtitle')}
        </Text>
        <Button
          label={t('projects.newCta')}
          variant="primary"
          size="md"
          onPress={onCreate}
        />
      </Stack>
    </Surface>
  );
}

function NotProducerView() {
  const { t } = useTranslation();
  return (
    <ScreenShell>
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: space[6],
        }}
      >
        <Stack gap={3} style={{ alignItems: 'center', maxWidth: 360 }}>
          <Text variant="display" tone="primary" align="center">
            {t('projects.notProducer.title')}
          </Text>
          <Text variant="body" tone="secondary" align="center">
            {t('projects.notProducer.subtitle')}
          </Text>
        </Stack>
      </View>
    </ScreenShell>
  );
}
