import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Stack, Surface, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { orderRolesByAttention, roleAttentionParts } from '@/src/lib/project-stats';
import type { ProjectStats, RoleStats } from '@/src/shared/dto/project';

// =============================================================================
// ProjectDashboardCard — where a producer's casting actually stands.
// -----------------------------------------------------------------------------
// Three tiles that PARTITION the funnel (a shortlisted application is counted
// under Shortlisted, not under Applied), then one row per role saying what
// needs looking at.
//
// Roles with unseen applicants sort to the top. The rest keep creation order,
// because that is the order the producer built the project in and reshuffling
// it between refreshes makes the screen feel unstable.
//
// Renders nothing at all when the project has no roles. A grid of zeroes on a
// project that has not been staffed yet is noise pretending to be a dashboard.
// =============================================================================

export interface ProjectDashboardCardProps {
  stats: ProjectStats;
  /** Null while the aggregate is still in flight — tiles hold their space. */
  loading?: boolean;
  onOpenRole: (roleId: string) => void;
  onOpenAll: () => void;
}

export function ProjectDashboardCard({
  stats,
  loading = false,
  onOpenRole,
  onOpenAll,
}: ProjectDashboardCardProps) {
  const { t } = useTranslation();

  if (stats.roles.length === 0) return null;

  const ordered = orderRolesByAttention(stats.roles);

  return (
    <Surface padding={4} radiusKey="lg" variant="elevated">
      <Stack gap={4}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: space[3],
          }}
        >
          <Text variant="label" tone="tertiary">
            {t('projects.dashboard.title').toUpperCase()}
          </Text>
          <Pressable onPress={onOpenAll} hitSlop={8} accessibilityRole="button">
            <Text variant="caption" tone="accent" weight="600">
              {t('projects.dashboard.viewAll')}
            </Text>
          </Pressable>
        </View>

        <View style={{ flexDirection: 'row', gap: space[2] }}>
          <StatTile label={t('projects.dashboard.applied')} value={stats.submitted} loading={loading} />
          <StatTile
            label={t('projects.dashboard.shortlisted')}
            value={stats.shortlisted}
            loading={loading}
          />
          <StatTile label={t('projects.dashboard.booked')} value={stats.booked} loading={loading} />
        </View>

        <Stack gap={2}>
          {ordered.map((role) => (
            <RoleAttentionRow key={role.roleId} role={role} onPress={() => onOpenRole(role.roleId)} />
          ))}
        </Stack>
      </Stack>
    </Surface>
  );
}

function StatTile({
  label,
  value,
  loading,
}: {
  label: string;
  value: number;
  loading: boolean;
}) {
  const theme = useTheme();
  return (
    <View
      style={{
        flex: 1,
        paddingVertical: space[3],
        paddingHorizontal: space[2],
        borderRadius: radius.md,
        backgroundColor: theme.chip,
        alignItems: 'center',
        gap: 2,
      }}
    >
      {/* An em dash while loading, never a zero. A zero that turns into 12 a
          moment later is a number the producer already read and believed. */}
      <Text variant="h2" tone="primary" weight="700">
        {loading ? '—' : String(value)}
      </Text>
      <Text variant="caption" tone="secondary" align="center" numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function RoleAttentionRow({ role, onPress }: { role: RoleStats; onPress: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();

  // "3 new · 2 with tapes" — the facts that decide whether this role is worth
  // opening right now. Which ones those are is `roleAttentionParts`; this
  // only turns them into copy.
  const detail = roleAttentionParts(role)
    .map((part) => {
      switch (part.kind) {
        case 'new':
          return t('projects.dashboard.roleNew', { count: part.count });
        case 'tapes':
          return t('projects.dashboard.roleTapes', { count: part.count });
        case 'booked':
          return t('projects.dashboard.roleBooked', { count: part.count });
        case 'applied':
          return t('projects.dashboard.roleApplied', { count: part.count });
      }
    })
    .join(' · ');

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${role.title}. ${detail}`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        paddingVertical: space[2],
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text variant="body" tone="primary" numberOfLines={1} style={{ flex: 1 }}>
        {role.title}
      </Text>
      <Text
        variant="caption"
        tone={role.newCount > 0 ? 'primary' : 'tertiary'}
        weight={role.newCount > 0 ? '600' : '400'}
        numberOfLines={1}
      >
        {detail}
      </Text>
      {role.newCount > 0 ? (
        <View
          style={{
            width: 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: theme.accent,
          }}
        />
      ) : null}
    </Pressable>
  );
}
