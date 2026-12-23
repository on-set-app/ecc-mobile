import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, ProgressBar, Surface, Text } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import type { TalentPublicView } from '@/src/shared/dto/talent';

// =============================================================================
// ProfileCompletionCard — the owner's one "Complete your profile" card, under
// the tabs: the completeness percentage in gold, its bar, and "Manage
// profile →", which opens Edit profile (its card lists what is missing). A profile
// at 100% has nothing left to complete: no card.
// =============================================================================

const BAR_HEIGHT = 5;
const COMPLETE = 100;

/** Whether the card shows: the profile is not complete yet. */
export function showsCompletionCard(profile: Pick<TalentPublicView, 'completeness'>): boolean {
  return profile.completeness < COMPLETE;
}

export function ProfileCompletionCard({
  profile,
  onManage,
}: {
  readonly profile: TalentPublicView;
  /** Opens Edit profile. */
  readonly onManage: () => void;
}) {
  const { t } = useTranslation();
  if (!showsCompletionCard(profile)) return null;
  const title = t('profile.completeTitle');
  return (
    <Surface padding={4} style={{ gap: space[3] }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space[3] }}>
        <Text variant="headline" accessibilityRole="header" style={{ flex: 1 }}>
          {title}
        </Text>
        <Text variant="headline" tone="accent" tabular>
          {t('profile.completePercent', { n: profile.completeness })}
        </Text>
      </View>
      <ProgressBar value={profile.completeness} max={COMPLETE} height={BAR_HEIGHT} accessibilityLabel={title} />
      <View style={{ alignItems: 'flex-start', marginStart: -space[3] }}>
        <Button
          label={t('profile.manageProfile')}
          variant="ghost"
          size="sm"
          accessibilityHint={t('profile.manageProfileHint')}
          onPress={onManage}
        />
      </View>
    </Surface>
  );
}
