import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET } from '@/src/design/tokens';
import { AUTH_ROUTES, SIGNED_OUT_ENTRY_ROUTE } from '@/src/lib/auth-routes';

// =============================================================================
// "By continuing, you agree to the Terms and Privacy Policy." (2026-12-17) —
// under the join screen's buttons. Continuing is the consent; its versions
// travel with the sign-up (LEGAL_DOC_VERSIONS). Terms and Privacy open the
// legal sheet. Links are ink semibold, never amber text, as in the old
// consent box.
// The sentence is laid out as a wrapping row of its pieces, so each link is
// its own pressable, at least 44 pt tall (a nested link in one Text is only
// as tall as the line). The row follows the layout direction.
// =============================================================================

/** Extra width either side of a link's word, so a short word is easy to hit. */
const LINK_SIDE_SLOP = 8;

export function LegalLine() {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const open = (tab: 'terms' | 'privacy') => {
    router.push({ pathname: AUTH_ROUTES.Legal, params: { tab, from: SIGNED_OUT_ENTRY_ROUTE } } as never);
  };
  const link = (tab: 'terms' | 'privacy', label: string) => (
    <Pressable
      onPress={() => open(tab)}
      accessibilityRole="link"
      accessibilityLabel={label}
      hitSlop={{ left: LINK_SIDE_SLOP, right: LINK_SIDE_SLOP }}
      style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' }}
    >
      <Text variant="footnote" weight="600" style={{ color: theme.text.primary }}>
        {label}
      </Text>
    </Pressable>
  );
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <Text variant="footnote" tone="secondary">
        {t('auth.legal.lead')}
      </Text>
      {link('terms', t('auth.legal.terms'))}
      <Text variant="footnote" tone="secondary">
        {t('auth.legal.and')}
      </Text>
      {link('privacy', t('auth.legal.privacy'))}
      <Text variant="footnote" tone="secondary">
        {t('auth.legal.end')}
      </Text>
    </View>
  );
}
