import { useTranslation } from 'react-i18next';
import { Dimensions, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';

import { GlassBackdrop, Stack, Text } from '@/src/design/components';
import { OnboardingArt } from '@/src/design/illustrations/OnboardingArt';
import { space } from '@/src/design/tokens';

// Discovery feed placeholder. The real /explore tab will land in Phase 2
// (projects + roles + applications) — for now this renders a deliberate
// "coming soon" hero so the tab feels intentional, not abandoned.
const { width: SCREEN_W } = Dimensions.get('window');

export default function ExploreScreen() {
  const { t } = useTranslation();
  const stillProgress = useSharedValue(0);
  const artSize = Math.min(SCREEN_W * 0.7, 280);

  return (
    <GlassBackdrop intensity="warm">
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: space[6],
          gap: space[6],
        }}
      >
        <OnboardingArt kind="match" progress={stillProgress} slideIndex={0} size={artSize} />
        <Stack gap={3} style={{ alignItems: 'center', maxWidth: 360 }}>
          <Text variant="display" tone="primary" align="center">
            {t('explore.heroTitle')}
          </Text>
          <Text variant="body" tone="secondary" align="center">
            {t('explore.heroSubtitle')}
          </Text>
        </Stack>
      </View>
    </GlassBackdrop>
  );
}
