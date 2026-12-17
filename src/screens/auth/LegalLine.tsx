import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET } from '@/src/design/tokens';
import { AUTH_ROUTES, SIGNED_OUT_ENTRY_ROUTE } from '@/src/lib/auth-routes';

// =============================================================================
// "By continuing, you agree to the Terms and Privacy Policy." (2026-12-17) —
// under the join screen's buttons. Continuing is the consent; its versions
// travel with the sign-up (LEGAL_DOC_VERSIONS). Terms and Privacy open the
// legal sheet. Links are ink semibold, never amber text, as in the old
// consent box; the line is at least 44 pt tall.
// =============================================================================

export function LegalLine() {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const open = (tab: 'terms' | 'privacy') => {
    router.push({ pathname: AUTH_ROUTES.Legal, params: { tab, from: SIGNED_OUT_ENTRY_ROUTE } } as never);
  };
  const linkStyle = { color: theme.text.primary } as const;
  return (
    <View style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' }}>
      <Text variant="footnote" tone="secondary" align="center">
        {t('auth.legal.lead')}
        <Text
          variant="footnote"
          weight="600"
          style={linkStyle}
          onPress={() => open('terms')}
          accessibilityRole="link"
        >
          {t('auth.legal.terms')}
        </Text>
        {t('auth.legal.and')}
        <Text
          variant="footnote"
          weight="600"
          style={linkStyle}
          onPress={() => open('privacy')}
          accessibilityRole="link"
        >
          {t('auth.legal.privacy')}
        </Text>
        {t('auth.legal.end')}
      </Text>
    </View>
  );
}
