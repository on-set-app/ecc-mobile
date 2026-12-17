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
// Layout: a wrapping row of the sentence's pieces, so each link is its own
// pressable at least 44 pt tall (a nested link in one Text is only as tall as
// the line). Word spacing is the row's columnGap, never spaces inside the
// strings. "and Privacy Policy." is one unbreakable group: Arabic «و» stays
// on the line of «سياسة الخصوصية», written against it as Arabic writes it,
// and the full stop rides on the link, hidden from VoiceOver. VoiceOver reads
// "By continuing, you agree to the", "Terms, link", "and", "Privacy Policy,
// link". The row follows the layout direction.
// =============================================================================

/** A word space between the sentence's pieces. */
const WORD_GAP = 4;
/** Extra width either side of a link's word, so a short word is easy to hit. */
const LINK_SIDE_SLOP = 8;
/** Languages whose "and" is written against the next word («و» + word), not spaced. */
const CONJUNCTION_ATTACHES: Record<'en' | 'ar', boolean> = { en: false, ar: true };

export function LegalLine() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme();
  const router = useRouter();
  const open = (tab: 'terms' | 'privacy') => {
    router.push({ pathname: AUTH_ROUTES.Legal, params: { tab, from: SIGNED_OUT_ENTRY_ROUTE } } as never);
  };
  const link = (tab: 'terms' | 'privacy', label: string, trailing?: string) => (
    <Pressable
      onPress={() => open(tab)}
      accessibilityRole="link"
      // The label alone: a trailing full stop is not read.
      accessibilityLabel={label}
      hitSlop={{ left: LINK_SIDE_SLOP, right: LINK_SIDE_SLOP }}
      style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' }}
    >
      <Text variant="footnote" weight="600" style={{ color: theme.text.primary }}>
        {label}
        {trailing ? (
          <Text variant="footnote" tone="secondary">
            {trailing}
          </Text>
        ) : null}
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
        columnGap: WORD_GAP,
      }}
    >
      <Text variant="footnote" tone="secondary">
        {t('auth.legal.lead')}
      </Text>
      {link('terms', t('auth.legal.terms'))}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          columnGap: CONJUNCTION_ATTACHES[lang] ? 0 : WORD_GAP,
        }}
      >
        <Text variant="footnote" tone="secondary">
          {t('auth.legal.and')}
        </Text>
        {link('privacy', t('auth.legal.privacy'), t('auth.legal.end'))}
      </View>
    </View>
  );
}
