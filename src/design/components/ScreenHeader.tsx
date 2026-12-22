import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { space } from '../tokens';
import { useTheme } from '../theme';
import { HeaderTextButton } from './HeaderTextButton';
import { RoundButton } from './RoundButton';
import { Text } from './Text';

// =============================================================================
// ScreenHeader — the header drawn in the page (DESIGN.md, Shared parts).
// -----------------------------------------------------------------------------
// A tab root: the large title leading, its round glass buttons trailing
// (bell, saved, filters, settings). A pushed screen (`onBack`): the round
// Back button leading, then the compact title, then its round buttons. The
// title wraps at large Dynamic Type sizes instead of shrinking; the buttons
// keep their 48 pt hit boxes. Back reads first for screen readers.
//
//   <ScreenHeader title={t('tabs.today')} actions={<RoundButton …/>} />
//   <ScreenHeader title={t('settings.title')} onBack={() => router.back()} />
// =============================================================================

const BACK_GLYPH = 22;

export interface ScreenHeaderProps {
  title: string;
  /** Shows the round Back button and the compact title. */
  onBack?: () => void;
  /**
   * What `onBack` reads as: the round Back button (default), or the word
   * Cancel, for step 1 of a multi-step flow (DESIGN.md, Modal grammar).
   */
  backKind?: 'back' | 'cancel';
  /** Round buttons at the trailing end (RoundButton). */
  actions?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function BackGlyph({ color }: { color: string }) {
  return (
    <Svg width={BACK_GLYPH} height={BACK_GLYPH} viewBox="0 0 24 24" fill="none">
      <Path d="M15 5 8 12l7 7" stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function ScreenHeader({
  title,
  onBack,
  backKind = 'back',
  actions,
  style,
}: ScreenHeaderProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const compact = Boolean(onBack);
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[2] + 2,
          minHeight: 46,
          marginBottom: compact ? space[1] : space[2],
        },
        style,
      ]}
    >
      {onBack && backKind === 'cancel' ? (
        <HeaderTextButton label={t('common.cancel')} onPress={onBack} />
      ) : onBack ? (
        <RoundButton accessibilityLabel={t('common.back')} onPress={onBack} mirrored>
          {({ color }) => <BackGlyph color={color} />}
        </RoundButton>
      ) : null}
      <Text
        variant={compact ? 'title3' : 'largeTitle'}
        accessibilityRole="header"
        style={{ flex: 1, color: theme.text.primary }}
      >
        {title}
      </Text>
      {actions ? <View style={{ flexDirection: 'row', gap: space[1] }}>{actions}</View> : null}
    </View>
  );
}
