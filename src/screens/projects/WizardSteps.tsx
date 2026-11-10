import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import {
  PROJECT_WIZARD_STEPS_TOTAL,
  type ProjectWizardStep,
} from '@/src/shared/constants/wizard';

// =============================================================================
// WizardSteps — where the producer is in the 4-step project composer (R-03,
// R-04, R-06, R-09 in the ON-SET 2 pilot).
// -----------------------------------------------------------------------------
// Four thin bars with the step names under them. Done and current steps are
// ink (ink does the selecting); the rest are hairline grey. Replaces the old
// "Step 2 of 4" caption plus a separate progress bar, which said the same
// thing twice. VoiceOver reads it once as "Step 2 of 4, Dates & place".
// =============================================================================

const BAR_HEIGHT = 3;
const STEP_KEYS = ['basics', 'dates', 'roles', 'review'] as const;

export function WizardSteps({ current }: { current: ProjectWizardStep }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const labels = STEP_KEYS.map((k) => t(`projects.steps.${k}`));

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`${t('projects.new.stepLabel', {
        current,
        total: PROJECT_WIZARD_STEPS_TOTAL,
      })}, ${labels[current - 1]}`}
      style={{ flexDirection: 'row', gap: space[1] }}
    >
      {labels.map((label, i) => {
        const step = i + 1;
        const reached = step <= current;
        return (
          <View key={label} style={{ flex: 1, gap: space[2] }}>
            <View
              style={{
                height: BAR_HEIGHT,
                borderRadius: radius.pill,
                backgroundColor: reached ? theme.text.primary : theme.border,
              }}
            />
            <Text
              variant="footnote"
              tone={step === current ? 'primary' : 'secondary'}
              weight={step === current ? '600' : undefined}
              numberOfLines={1}
            >
              {label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}
