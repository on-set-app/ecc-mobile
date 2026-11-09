import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';

import { Stack, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';

// =============================================================================
// VerifyBanner (Q2.2 / P-17) — publishing needs a verified producer account,
// so the Projects tab and the Review step say so before Submit refuses.
// -----------------------------------------------------------------------------
// ON-SET 2: a box only because the producer can act on it. Flat surface, a
// headline, one sentence, and a plain text action (never underlined). The
// pending state has nothing to tap, so it is a footnote-weight sentence with
// no box (DESIGN.md: boxes only when the user can act).
// =============================================================================

export function VerifyBanner({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${t('projects.verifyBanner.title')}. ${t('projects.verifyBanner.cta')}`}
      style={({ pressed }) => ({
        backgroundColor: pressed ? theme.pressedFill : theme.surface,
        borderRadius: radius.lg,
        padding: space[4],
      })}
    >
      <Stack gap={1}>
        <Text variant="headline">{t('projects.verifyBanner.title')}</Text>
        <Text variant="subhead" tone="secondary">
          {t('projects.verifyBanner.body')}
        </Text>
        <Text variant="label" tone="accent" style={{ paddingTop: space[2] }}>
          {t('projects.verifyBanner.cta')}
        </Text>
      </Stack>
    </Pressable>
  );
}

/** A submitted verification waiting for an admin: state only, no action. */
export function VerifyPendingNote() {
  const { t } = useTranslation();
  return (
    <Stack gap={1}>
      <Text variant="headline">{t('projects.verifyBanner.pendingTitle')}</Text>
      <Text variant="subhead" tone="secondary">
        {t('projects.verifyBanner.pendingBody')}
      </Text>
    </Stack>
  );
}
