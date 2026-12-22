import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Button, HeaderTextButton, Stack, Text } from '@/src/design/components';
import { DrillInIcon } from '@/src/design/components/DrillInIcon';
import { useTheme } from '@/src/design/theme';
import { latinFontFamily, radius, space } from '@/src/design/tokens';
import { activeMetaLine, displayUrl, linkDetailLine } from '@/src/lib/client-links';
import type { ClientLinkView } from '@/src/shared/dto/client-link';

// =============================================================================
// One active client link on R-18 (the pilot's ShareLinkCard): name and
// "role · N people" (tap → the link's people and picks), the URL in mono, the
// expiry and views in local time, the PIN when set, then Copy, Share and the
// danger text action "Turn off link". The header and each button are separate
// buttons: never a button inside a button.
// =============================================================================

/** The URL as data: Inter with tabular figures, always left to right, cut in the middle. */
export function LinkUrl({ url }: { url: string }) {
  return (
    <Text
      variant="footnote"
      tone="secondary"
      numberOfLines={1}
      ellipsizeMode="middle"
      tabular
      style={{ fontFamily: latinFontFamily('400'), writingDirection: 'ltr', textAlign: 'left' }}
    >
      {displayUrl(url)}
    </Text>
  );
}

interface LinkCardProps {
  link: ClientLinkView;
  busy: boolean;
  onOpen: () => void;
  onCopy: () => void;
  onShare: () => void;
  onTurnOff: () => void;
}

export function LinkCard({ link, busy, onOpen, onCopy, onShare, onTurnOff }: LinkCardProps) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const detail = linkDetailLine(link, t);
  return (
    <View style={{ backgroundColor: theme.surface, borderRadius: radius.lg, overflow: 'hidden' }}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={t('clientLinks.openA11y', { name: `${link.name}, ${detail}` })}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[3],
          paddingHorizontal: space[4],
          paddingTop: space[4],
          paddingBottom: space[2],
          backgroundColor: pressed ? theme.pressedFill : 'transparent',
        })}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="headline" numberOfLines={2} uiDirection>
            {link.name}
          </Text>
          <Text variant="footnote" tone="secondary" numberOfLines={1}>
            {detail}
          </Text>
        </View>
        <DrillInIcon size={18} />
      </Pressable>

      <Stack gap={1} style={{ paddingHorizontal: space[4] }}>
        <LinkUrl url={link.url} />
        <Text variant="footnote" tone="secondary">
          {activeMetaLine(link, lang, t)}
        </Text>
        {link.pin ? (
          <Text variant="footnote" tone="secondary">
            {t('clientLinks.pin', { pin: link.pin })}
          </Text>
        ) : null}
      </Stack>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: space[2],
          paddingHorizontal: space[4],
          paddingTop: space[3],
          paddingBottom: space[2],
        }}
      >
        <Button label={t('clientLinks.copy')} variant="secondary" size="sm" disabled={busy} onPress={onCopy} />
        <Button label={t('clientLinks.share')} variant="secondary" size="sm" disabled={busy} onPress={onShare} />
        <View style={{ flex: 1 }} />
        <HeaderTextButton label={t('clientLinks.turnOff')} tone="danger" disabled={busy} onPress={onTurnOff} />
      </View>
    </View>
  );
}
