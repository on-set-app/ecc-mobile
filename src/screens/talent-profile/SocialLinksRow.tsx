import { useTranslation } from 'react-i18next';
import { Linking, Pressable, View } from 'react-native';

import { SocialIcon } from '@/src/design/icons/social-icons';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import type { SocialLink } from '@/src/shared/dto/talent';

// =============================================================================
// SocialLinksRow — compact row of circular glass buttons, one per linked
// platform, in the talent's stored order (Linktree icon-row idiom). Taps
// open externally; nothing renders when the talent linked nothing.
// =============================================================================

const BUTTON_SIZE = 44;

export function SocialLinksRow({ links }: { links: SocialLink[] }) {
  const { t } = useTranslation();
  const theme = useTheme();

  if (links.length === 0) return null;

  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: space[3],
        justifyContent: 'center',
        paddingHorizontal: space[5],
      }}
    >
      {links.map((link) => (
        <Pressable
          key={link.platform}
          onPress={() => {
            void Linking.openURL(link.url).catch(() => undefined);
          }}
          accessibilityRole="link"
          accessibilityLabel={t('profile.social.openA11y', {
            defaultValue: 'Open {{platform}} profile',
            platform: t(`profile.social.platform.${link.platform}`, {
              defaultValue: link.platform,
            }),
          })}
          style={({ pressed }) => ({
            width: BUTTON_SIZE,
            height: BUTTON_SIZE,
            borderRadius: BUTTON_SIZE / 2,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.surface,
            borderWidth: 1,
            borderColor: theme.glassBorder,
            transform: [{ scale: pressed ? 0.92 : 1 }],
          })}
        >
          <SocialIcon platform={link.platform} size={19} color={theme.accent} />
        </Pressable>
      ))}
    </View>
  );
}
