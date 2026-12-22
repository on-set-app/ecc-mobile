import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import {
  DisclosureChevron,
  ProjectStatusBadge,
  ProjectTypeTile,
  Surface,
  Text,
  usePressFeedback,
} from '@/src/design/components';
import { radius, space } from '@/src/design/tokens';
import { isolate } from '@/src/lib/bidi';
import { locationLabel } from '@/src/lib/location-labels';
import { projectStatusKey } from '@/src/lib/project-lifecycle';
import { hasAnyCount, type CardCounters } from '@/src/lib/project-stats';
import { projectPermissionOf } from '@/src/lib/project-team';
import { formatProjectWhen } from '@/src/screens/projects/format-date';
import type { ProjectView } from '@/src/shared/dto/project';
import { useProjectTypeDisplay } from '@/src/store/project-types';

// =============================================================================
// ProjectRow — one project on the Projects tab (UI/UX step 4a): a card
// tapped as a whole. The project-type tile stands where a poster would
// (projects carry no media), then the title with an amber "N new" when
// unseen applicants wait, one meta line "Type · dates · place", the funnel
// as a sentence once the call has been out, the status tag where the shelf
// does not already say it (an archived draft always says Archived), and the
// drill-in chevron. A project the producer joined (UX phase B6) also says
// whose it is and their role on it. A card in a list: it never owns glass.
// =============================================================================

export interface ProjectRowProps {
  project: ProjectView;
  showStatus: boolean;
  /** Null while the stats load or when they failed: no counts line. */
  counters: CardCounters | null;
  onPress: () => void;
}

export function ProjectRow({ project, showStatus, counters, onPress }: ProjectRowProps) {
  const { t, i18n } = useTranslation();
  const describeType = useProjectTypeDisplay();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const press = usePressFeedback(radius.lg);

  const typeDisplay = describeType(project);
  const when = formatProjectWhen(project, lang, t);
  // Round 2 (decision 6): a draft may have neither dates nor a place yet;
  // say so rather than leave the line at the type alone.
  const place = locationLabel(project.city, project.governorate, lang);
  const meta = [
    typeDisplay.label,
    when,
    place || (project.status === 'DRAFT' ? t('projects.detail.noLocation') : null),
  ]
    .filter(Boolean)
    .join(' · ');

  // "24 applied · 5 shortlisted · 2 booked" once the call has been out;
  // a call nobody has answered yet says so. Drafts have no funnel.
  const hasFunnel = project.status === 'PUBLISHED' || project.status === 'CLOSED';
  const counts =
    counters && hasFunnel
      ? hasAnyCount(counters)
        ? [
            t('projects.counts.applied', { count: counters.applied }),
            t('projects.counts.shortlisted', { count: counters.shortlisted }),
            t('projects.counts.booked', { count: counters.booked }),
          ].join(' · ')
        : t('projects.dashboard.roleApplied', { count: 0 })
      : null;
  const fresh =
    counters && counters.newCount > 0
      ? t('projects.dashboard.roleNew', { count: counters.newCount })
      : null;
  const statusKey = projectStatusKey(project);
  const statusLabel = showStatus ? t(`projects.status.${statusKey}`) : null;
  // B6: a project the producer joined says whose it is and their role.
  const permission = projectPermissionOf(project);
  const shared =
    permission !== 'OWNER' && project.ownerName
      ? t('projects.sharedBy', {
          owner: isolate(project.ownerName),
          permission: t(`projectTeam.permission.${permission}`),
        })
      : null;

  return (
    <Animated.View style={press.style}>
      <Pressable
        onPress={onPress}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        accessibilityRole="button"
        accessibilityLabel={[project.title, statusLabel, fresh, meta, shared, counts].filter(Boolean).join(', ')}
      >
        {({ pressed }) => (
          <Surface
            pressed={pressed}
            padding={3}
            style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}
          >
            {/* Decorative: the meta line names the type. */}
            <ProjectTypeTile type={typeDisplay.tileType} size="lg" />
            <View style={{ flex: 1, gap: space[1] }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[2] }}>
                <Text variant="rowTitle" numberOfLines={2} uiDirection style={{ flex: 1 }}>
                  {project.title}
                </Text>
                {fresh ? (
                  <Text variant="footnote" weight="600" tone="accent" style={{ paddingTop: 2 }}>
                    {fresh}
                  </Text>
                ) : null}
              </View>
              <Text variant="subhead" tone="secondary" numberOfLines={2}>
                {meta}
              </Text>
              {shared ? (
                <Text variant="footnote" tone="secondary" numberOfLines={1}>
                  {shared}
                </Text>
              ) : null}
              {counts ? (
                <Text variant="footnote" tone="secondary" numberOfLines={2}>
                  {counts}
                </Text>
              ) : null}
              {showStatus ? (
                <View style={{ paddingTop: space[1] }}>
                  <ProjectStatusBadge status={statusKey} />
                </View>
              ) : null}
            </View>
            <DisclosureChevron />
            {press.layer}
          </Surface>
        )}
      </Pressable>
    </Animated.View>
  );
}
