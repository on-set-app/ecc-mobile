import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Input, Stack, Text } from '@/src/design/components';
import { SocialIcon } from '@/src/design/icons/social-icons';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { normalizeSocialInput } from '@/src/lib/social-links';
import { SOCIAL_EDITABLE_PLATFORMS } from '@/src/shared/dto/talent';
import { SocialPlatformValues, type SocialPlatform } from '@/src/shared/enums';

// =============================================================================
// SocialLinksEditor — one row per platform: brand icon + free-form input.
// Accepts @handle / handle / pasted URL; the parent form holds the raw
// strings and normalizes them via normalizeSocialInput at save time. This
// component only renders rows + inline per-row validation feedback.
// =============================================================================

export type SocialRawMap = Record<SocialPlatform, string>;

export function emptySocialRaw(): SocialRawMap {
  return Object.fromEntries(SocialPlatformValues.map((p) => [p, ''])) as SocialRawMap;
}

/** Raw non-empty entries that don't normalize → the platforms in error. */
export function invalidSocialPlatforms(raw: SocialRawMap): SocialPlatform[] {
  return SocialPlatformValues.filter((platform) => {
    const value = raw[platform].trim();
    return value.length > 0 && normalizeSocialInput(platform, value) === null;
  });
}

// Placeholder text per platform — handle-shaped for handle platforms,
// URL-shaped for the paste-only ones.
const PLACEHOLDER_BY_PLATFORM: Readonly<Record<SocialPlatform, string>> = {
  INSTAGRAM: '@username',
  TIKTOK: '@username',
  YOUTUBE: '@channel',
  FACEBOOK: 'username',
  X: '@username',
  IMDB: 'https://imdb.com/name/…',
  LINKEDIN: 'https://linkedin.com/…',
  WEBSITE: 'https://…',
};

interface Props {
  readonly value: SocialRawMap;
  readonly onChange: (next: SocialRawMap) => void;
  /** The rows offered (round 4 set 3: producers have no WEBSITE row). Every editable one by default. */
  readonly platforms?: readonly SocialPlatform[];
  /** The line above the rows; talent's "hidden until booking" note by default. */
  readonly note?: string;
}

export function SocialLinksEditor({ value, onChange, platforms = SOCIAL_EDITABLE_PLATFORMS, note }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();

  return (
    <Stack gap={3}>
      {/* Same rule as contact details in the bio (QA 2026-11-02): producers
          only see these once a booking is accepted. */}
      <Text variant="footnote" tone="secondary">
        {note ?? t('profile.social.hiddenUntilBooking')}
      </Text>
      {platforms.map((platform) => {
        const raw = value[platform] ?? '';
        const invalid =
          raw.trim().length > 0 && normalizeSocialInput(platform, raw) === null;
        return (
          <View
            key={platform}
            style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}
          >
            {/* A quiet platform mark beside its field, no disc around it. */}
            <View style={{ width: 24, alignItems: 'center' }}>
              <SocialIcon platform={platform} size={20} color={theme.text.secondary} />
            </View>
            <View style={{ flex: 1 }}>
              <Input
                label={t(`profile.social.platform.${platform}`, { defaultValue: platform })}
                value={raw}
                onChangeText={(v) => onChange({ ...value, [platform]: v })}
                placeholder={PLACEHOLDER_BY_PLATFORM[platform]}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                error={
                  invalid
                    ? t('profile.social.invalid', {
                        defaultValue: 'Enter a handle or a valid link for this platform.',
                      })
                    : undefined
                }
              />
            </View>
          </View>
        );
      })}
    </Stack>
  );
}
