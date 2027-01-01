import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import {
  CountBadge,
  DisclosureChevron,
  ProjectStatusBadge,
  ProjectTypeTile,
  Surface,
  Text,
  usePressFeedback,
} from '@/src/design/components';
import { radius, space } from '@/src/design/tokens';
import { spokenCount } from '@/src/lib/badges';
import { isolate } from '@/src/lib/bidi';
import { locationLabel } from '@/src/lib/location-labels';
import { projectStatusKey } from '@/src/lib/project-lifecycle';
import { projectPermissionOf } from '@/src/lib/project-team';
import { formatProjectWhen } from '@/src/screens/projects/format-date';
import type { ProjectView } from '@/src/shared/dto/project';
import { useProjectTypeDisplay } from '@/src/store/project-types';

// =============================================================================
// ProjectRow — one project on the Projects tab: a card tapped as a whole.
// The project-type tile stands where a poster would (projects carry no media
// yet), then the title, one meta line "Type · dates · place", the status
// chip (always: Live, Draft, In review, Finished, Archived…) and the
// drill-in chevron. One count: the project's new applicants (its stats'
// newCount, the same number the Projects tab's badge adds up), as the gold
// pill before the chevron; everything else that needs the producer is in
// Needs you, and the project page has the applicants. A project the producer joined (UX
// phase B6) also says whose it is and their role on it. A card in a list: it
// never owns glass.
// =============================================================================

export interface ProjectRowProps {
  project: ProjectView;
  onPress: () => void;
  /** Applicants the producer has not seen yet; nothing shows for 0 or null. */
  newCount?: number | null;
}

export function ProjectRow({ project, onPress, newCount }: ProjectRowProps) {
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

  const statusKey = projectStatusKey(project);
  const statusLabel = t(`projects.status.${statusKey}`);
  // B6: a project the producer joined says whose it is and their role.
  const permission = projectPermissionOf(project);
  const shared =
    permission !== 'OWNER' && project.ownerName
      ? t('projects.sharedBy', {
          owner: isolate(project.ownerName),
          permission: t(`projectTeam.permission.${permission}`),
        })
      : null;

  const newApplicants = spokenCount(newCount);
  const newLabel = newApplicants === null ? null : t('badges.newApplicantsA11y', { count: newApplicants });

  return (
    <Animated.View style={press.style}>
      <Pressable
        onPress={onPress}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        accessibilityRole="button"
        accessibilityLabel={[project.title, statusLabel, meta, shared, newLabel].filter(Boolean).join(', ')}
        // The e2e flows find a project's card by it ("Needs you" rows can name a project too).
        testID="project-card"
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
              <Text variant="rowTitle" numberOfLines={2} uiDirection>
                {project.title}
              </Text>
              <Text variant="subhead" tone="secondary" numberOfLines={2}>
                {meta}
              </Text>
              {shared ? (
                <Text variant="footnote" tone="secondary" numberOfLines={1}>
                  {shared}
                </Text>
              ) : null}
              <View style={{ paddingTop: space[1] }}>
                <ProjectStatusBadge status={statusKey} />
              </View>
            </View>
            <CountBadge count={newApplicants} testID="project-new-count" />
            <DisclosureChevron />
            {press.layer}
          </Surface>
        )}
      </Pressable>
    </Animated.View>
  );
}
