import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';

import { ListGroup, ListRow } from '@/src/design/components';
import { SocialIcon } from '@/src/design/icons/social-icons';
import { useTheme } from '@/src/design/theme';
import { socialUrlToHandle } from '@/src/lib/social-links';
import type { SocialLink } from '@/src/shared/dto/talent';

// =============================================================================
// SocialLinksRow — linked platforms as inset list rows (platform leading,
// handle trailing), in the talent's stored order. Taps open externally;
// nothing renders when the talent linked nothing.
// =============================================================================

export function SocialLinksRow({
  links,
  showHeader = true,
}: {
  links: SocialLink[];
  /** Off when the screen draws its own section title above the rows. */
  showHeader?: boolean;
}) {
  const { t } = useTranslation();
  const theme = useTheme();

  if (links.length === 0) return null;

  return (
    <ListGroup header={showHeader ? t('profile.sections.links') : undefined}>
      {links.map((link) => {
        const platform = t(`profile.social.platform.${link.platform}`, {
          defaultValue: link.platform,
        });
        return (
          <ListRow
            key={link.platform}
            leading={<SocialIcon platform={link.platform} size={20} color={theme.text.secondary} />}
            title={platform}
            value={socialUrlToHandle(link)}
            accessibilityLabel={t('profile.social.openA11y', { platform })}
            onPress={() => {
              void Linking.openURL(link.url).catch(() => undefined);
            }}
          />
        );
      })}
    </ListGroup>
  );
}
