import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { formatDayYear } from '@/src/lib/date-format';
import { TIMELINE_STEPS, type TimelineStep, type TimelineStepKey } from '@/src/lib/application-timeline';

// =============================================================================
// StatusTimeline — the vertical stage list of pilot T-11.
// -----------------------------------------------------------------------------
// Done: ink dot. Current: the amber dot (DESIGN: amber marks the current
// step) and an ink label. Upcoming: an outlined dot and a tertiary label, no
// date and no "expected" wording — they are simply not done yet.
// =============================================================================

const DOT = 12;
const RAIL = 2;
const ROW_MIN_HEIGHT = 44;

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
      case TIMELINE_STEPS.TAPE_REQUESTED:
        return t('myApplication.steps.tapeRequested');
      case TIMELINE_STEPS.TAPE_SENT:
        return t('myApplication.steps.tapeSent');
      case TIMELINE_STEPS.OFFER:
        return t('myApplication.steps.offer');
    }
  };
}

export function StatusTimeline({ steps }: { steps: readonly TimelineStep[] }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? ('en' as const) : ('ar' as const);
  const theme = useTheme(lang);
  const label = useStepLabel();

  return (
    <View accessibilityRole="list" accessibilityLabel={t('myApplication.timelineA11y')}>
      {steps.map((step, i) => {
        const upcoming = step.state === 'upcoming';
        const current = step.state === 'current';
        const date = step.at ? formatDayYear(step.at, lang) : null;
        const a11y = [label(step.key), date ?? (upcoming ? t('myApplication.upcomingA11y') : null)]
          .filter(Boolean)
          .join(', ');
        const nextUpcoming = steps[i + 1]?.state === 'upcoming';
        return (
          <View key={step.key} style={styles.row} accessible accessibilityLabel={a11y}>
            <View style={styles.markerColumn}>
              <View
                style={[
                  styles.dot,
                  upcoming
                    ? { borderWidth: RAIL, borderColor: theme.borderControl }
                    : { backgroundColor: current ? theme.accent : theme.text.primary },
                ]}
              />
              {i < steps.length - 1 ? (
                <View
                  style={[
                    styles.rail,
                    { backgroundColor: nextUpcoming ? theme.border : theme.text.primary },
                  ]}
                />
              ) : null}
            </View>
            <View style={styles.body}>
              <Text
                variant={current ? 'headline' : 'callout'}
                tone={upcoming ? 'tertiary' : 'primary'}
              >
                {label(step.key)}
              </Text>
              {date ? (
                <Text variant="footnote" tone="secondary">
                  {date}
                </Text>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space[3], minHeight: ROW_MIN_HEIGHT },
  markerColumn: { width: DOT, alignItems: 'center', paddingTop: 5 },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2 },
  rail: { width: RAIL, flex: 1, marginVertical: 2 },
  body: { flex: 1, paddingBottom: space[3], gap: 2 },
});
