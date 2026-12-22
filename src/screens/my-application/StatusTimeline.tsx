import { useTranslation } from 'react-i18next';

import type { IconSymbolName } from '@/components/ui/icon-symbol';
import { ListGroup, ListRow } from '@/src/design/components';
import { formatDayYear } from '@/src/lib/date-format';
import {
  TIMELINE_STEPS,
  type TimelineStep,
  type TimelineStepKey,
  type TimelineStepState,
} from '@/src/lib/application-timeline';

// =============================================================================
// StatusTimeline — the application's stages as one card of icon rows: a
// check for a done step, a clock for the current one, a calendar for what
// is still to come (muted, undated, "Not yet": no "expected" wording, they
// are simply not done yet). The model is src/lib/application-timeline.ts.
// =============================================================================

const STEP_ICONS: Record<TimelineStepState, IconSymbolName> = {
  done: 'checkmark.circle',
  current: 'clock',
  upcoming: 'calendar',
};

export function useStepLabel(): (key: TimelineStepKey) => string {
  const { t } = useTranslation();
  return (key) => {
    switch (key) {
      case TIMELINE_STEPS.SENT:
        return t('applications.status.SUBMITTED');
      case TIMELINE_STEPS.SEEN:
        return t('myApplication.steps.seen');
      case TIMELINE_STEPS.SHORTLISTED:
        return t('applications.status.SHORTLISTED');
      case TIMELINE_STEPS.BOOKED:
        return t('applications.status.BOOKED');
      case TIMELINE_STEPS.NOT_THIS_TIME:
        return t('applications.status.REJECTED');
      case TIMELINE_STEPS.WITHDRAWN:
        return t('applications.status.WITHDRAWN');
      case TIMELINE_STEPS.OFFER:
        return t('myApplication.steps.offer');
    }
  };
}

export function StatusTimeline({ steps }: { steps: readonly TimelineStep[] }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? ('en' as const) : ('ar' as const);
  const label = useStepLabel();

  return (
    <ListGroup>
      {steps.map((step) => {
        const upcoming = step.state === 'upcoming';
        const date = step.at ? formatDayYear(step.at, lang) : null;
        const subtitle = date ?? (upcoming ? t('myApplication.notYet') : undefined);
        return (
          <ListRow
            key={step.key}
            icon={STEP_ICONS[step.state]}
            title={label(step.key)}
            subtitle={subtitle}
            // Upcoming steps read muted: they are simply not done yet.
            disabled={upcoming}
            accessibilityLabel={[
              label(step.key),
              step.state === 'current' ? t('myApplication.currentA11y') : null,
              subtitle,
            ]
              .filter(Boolean)
              .join(', ')}
          />
        );
      })}
    </ListGroup>
  );
}
