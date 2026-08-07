import { useTranslation } from 'react-i18next';
import { Linking, Pressable, View } from 'react-native';

import { Stack, Surface, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import type { ExternalCreditView } from '@/src/shared/dto/talent';

// =============================================================================
// ExternalCreditsSection — self-added "External work" credits (ON-SET
// Phase 4 §1.8). Rendered under the platform-verified Work history with a
// disclaimer sub so producers can tell the two apart. Cards carry
// title / year / client / note; the url (https-only, validated server-side
// but re-guarded here) opens externally via Linking.
// =============================================================================

const HTTPS_PREFIX = 'https://';

export function ExternalCreditsSection({
  credits,
}: {
  readonly credits: ExternalCreditView[];
}) {
  const { t } = useTranslation();

  if (credits.length === 0) return null;

  return (
    <Stack gap={2} style={{ paddingHorizontal: space[5] }}>
      <Text variant="caption" tone="tertiary" weight="600" style={{ letterSpacing: 0.8 }}>
        {t('profile.external.title', { defaultValue: 'External work' }).toUpperCase()}
      </Text>
      <Text variant="caption" tone="tertiary">
        {t('profile.external.sub', {
          defaultValue:
            'Links you add yourself — the On-Set entries above are platform-verified',
        })}
      </Text>
      <Stack gap={3} style={{ paddingTop: space[1] }}>
        {credits.map((credit) => (
          <ExternalCreditCard key={credit.id} credit={credit} />
        ))}
      </Stack>
    </Stack>
  );
}

function ExternalCreditCard({ credit }: { readonly credit: ExternalCreditView }) {
  const { t } = useTranslation();
  const theme = useTheme();

  // https-only guard — anything else is dropped silently (server validates
  // on write; this is defense in depth on the render side).
  const url = credit.url !== null && credit.url.startsWith(HTTPS_PREFIX) ? credit.url : null;
  const host = url !== null ? hostOf(url) : null;

  return (
    <Surface padding={4} radiusKey="lg" variant="outlined">
      <Stack gap={1}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
          <Text variant="body" tone="primary" weight="700" style={{ flex: 1 }} numberOfLines={2}>
            {credit.title}
          </Text>
          {credit.year !== null ? (
            <Text variant="bodySm" tone="tertiary" weight="600" compact>
              {String(credit.year)}
            </Text>
          ) : null}
        </View>
        {credit.client !== null ? (
          <Text variant="bodySm" tone="secondary" numberOfLines={1}>
            {t('profile.external.client', { defaultValue: 'Client' })}: {credit.client}
          </Text>
        ) : null}
        {credit.note !== null ? (
          <Text variant="caption" tone="tertiary" numberOfLines={3}>
            {credit.note}
          </Text>
        ) : null}
        {url !== null ? (
          <Pressable
            onPress={() => void Linking.openURL(url).catch(() => undefined)}
            hitSlop={8}
            accessibilityRole="link"
            accessibilityLabel={host ?? url}
            style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1, alignSelf: 'flex-start' })}
          >
            <Text variant="caption" weight="600" style={{ color: theme.accent }} numberOfLines={1}>
              {host ?? url}
            </Text>
          </Pressable>
        ) : null}
      </Stack>
    </Surface>
  );
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}
