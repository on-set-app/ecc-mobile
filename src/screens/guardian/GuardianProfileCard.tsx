import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Button, Stack, Surface, Tag, Text } from '@/src/design/components';
import { isolate } from '@/src/lib/bidi';
import { guardianConsentView } from '@/src/lib/guardian-minors';
import { VERIFY_IDENTITY_ROUTE } from '@/src/lib/verification-routes';
import type { TalentPublicView } from '@/src/shared/dto/talent';

// =============================================================================
// GuardianProfileCard (B7) — on the guardian's own view of a guardian-managed
// child's profile: who manages it, that nobody contacts the child directly,
// and the consent status said calmly. Consent follows the guardian's own ID
// verification, so until it is approved the card opens that flow. Shown
// only while the guardian switch is on (TalentProfileView decides).
// =============================================================================

interface Props {
  readonly profile: Pick<TalentPublicView, 'guardianName' | 'guardianConsentStatus'>;
}

export function GuardianProfileCard({ profile }: Props) {
  const { t } = useTranslation();
  const router = useRouter();
  const consent = guardianConsentView(profile.guardianConsentStatus);
  const guardianName = profile.guardianName?.trim();
  return (
    <Surface>
      <Stack gap={3}>
        <Stack gap={1}>
          <Text variant="headline" accessibilityRole="header">
            {t('guardian.setup.title')}
          </Text>
          {guardianName ? (
            <Text variant="callout" tone="secondary">
              {t('guardian.owner.managedBy', { name: isolate(guardianName) })}
            </Text>
          ) : null}
          <Text variant="footnote" tone="secondary">
            {t('guardian.owner.note')}
          </Text>
        </Stack>
        {consent ? (
          <Stack gap={2}>
            <Tag
              label={t(consent.titleKey)}
              tone={consent.verify ? 'neutral' : 'success'}
              alignSelf="flex-start"
            />
            <Text variant="callout">{t(consent.bodyKey)}</Text>
            {consent.verify ? (
              <Button
                label={t('guardian.consent.verifyCta')}
                variant="outline"
                onPress={() => router.push(VERIFY_IDENTITY_ROUTE as never)}
              />
            ) : null}
          </Stack>
        ) : null}
      </Stack>
    </Surface>
  );
}
