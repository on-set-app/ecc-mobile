import { useTranslation } from 'react-i18next';

import type { IconSymbolName } from '@/components/ui/icon-symbol';
import { ListGroup, ListRow } from '@/src/design/components';
import { formatDayYear } from '@/src/lib/date-format';
import {
  TIMELINE_STAGES,
  type TimelineStage,
  type TimelineStageKey,
} from '@/src/lib/application-timeline';

// =============================================================================
// StatusTimeline — the application's three stages as the design draws them:
// one card of icon rows, "Application received" (check), "Review by
// production team" (clock) and "Offer or booking" (calendar), each with
// where it stands as its second line. A stage not reached yet reads muted.
// The outcome row opens the offer or the booking when there is one. The
// model is src/lib/application-timeline.ts (timelineStages).
// =============================================================================

const STAGE_ICONS: Record<TimelineStageKey, IconSymbolName> = {
  [TIMELINE_STAGES.RECEIVED]: 'checkmark.circle',
  [TIMELINE_STAGES.REVIEW]: 'clock',
  [TIMELINE_STAGES.OUTCOME]: 'calendar',
};

export function StatusTimeline({
  stages,
  onOpenOutcome,
}: {
  stages: readonly TimelineStage[];
  /** Opens the offer or the booking; absent when there is none. */
  onOpenOutcome?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? ('en' as const) : ('ar' as const);
  const day = (iso: string | null) => (iso ? formatDayYear(iso, lang) : null);

  const lineFor = (stage: TimelineStage): string => {
    switch (stage.key) {
      case 'received':
        return [t('myApplication.stages.receivedLine'), day(stage.at)].filter(Boolean).join(' · ');
      case 'review':
        return stage.detail === 'shortlisted'
          ? t('applications.status.SHORTLISTED')
          : stage.detail === 'seen'
            ? [t('myApplication.stages.seenLine'), day(stage.at)].filter(Boolean).join(' · ')
            : t('myApplication.stages.reviewLine');
      case 'outcome':
        return t(`myApplication.stages.outcomes.${stage.detail}`);
    }
  };

  return (
    <ListGroup>
      {stages.map((stage) => {
        const title = t(`myApplication.stages.${stage.key}`);
        const line = lineFor(stage);
        const opens = stage.key === TIMELINE_STAGES.OUTCOME && onOpenOutcome !== undefined;
        return (
          <ListRow
            key={stage.key}
            icon={STAGE_ICONS[stage.key]}
            title={title}
            subtitle={line}
            // Not reached yet: muted, like any step still to come.
            disabled={stage.state === 'upcoming' && !opens}
            onPress={opens ? onOpenOutcome : undefined}
            accessibilityLabel={[title, stage.state === 'current' ? t('myApplication.currentA11y') : null, line]
              .filter(Boolean)
              .join(', ')}
          />
        );
      })}
    </ListGroup>
  );
}
