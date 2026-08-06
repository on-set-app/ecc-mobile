import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Stack, Surface, Tag, Text } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import type { TapeSlateSnapshot } from '@/src/shared/dto/tape-request';

// =============================================================================
// SlateCard — the auto-slate rendered above a tape (ON-SET Phase 5).
// -----------------------------------------------------------------------------
// Replaces the industry habit of opening a self-tape by reciting your own
// name, height and agent to camera. The card is built and frozen server-side
// at submit, so this component only renders — it must never derive or
// "helpfully" fill a field the server left null, because a null here means
// the talent's privacy settings withheld it.
// =============================================================================

interface Props {
  readonly slate: TapeSlateSnapshot;
  /** Preview mode is shown to the talent before sending. */
  readonly preview?: boolean;
}

export function SlateCard({ slate, preview = false }: Props) {
  const { t } = useTranslation();

  // Only facts the server actually provided. A missing height is a talent
  // who hasn't entered one; a missing city is a privacy setting. Neither is
  // an invitation to guess.
  const facts = [
    slate.heightCm !== null ? t('tapes.slate.height', { cm: slate.heightCm }) : null,
    slate.age !== null ? t('tapes.slate.age', { age: slate.age }) : null,
    slate.city,
  ].filter((v): v is string => Boolean(v));

  return (
    <Surface style={{ padding: space[3], gap: space[2] }}>
      <Stack gap={1}>
        {preview ? (
          <Text variant="label" tone="tertiary">
            {t('tapes.slate.previewLabel')}
          </Text>
        ) : null}
        <Text variant="h3">{slate.name}</Text>
      </Stack>

      {facts.length > 0 ? (
        <Text variant="bodySm" tone="tertiary">
          {facts.join(' · ')}
        </Text>
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[1] }}>
        <Tag
          label={t('tapes.slate.verified', { count: slate.verifiedCount })}
          tone={slate.verifiedCount >= 3 ? 'success' : 'neutral'}
          size="sm"
        />
        {slate.creditsCount > 0 ? (
          <Tag
            label={t('tapes.slate.credits', { count: slate.creditsCount })}
            tone="neutral"
            size="sm"
          />
        ) : null}
      </View>
    </Surface>
  );
}
