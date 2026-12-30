import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { GlassGroup } from '@/components/ui/chrome-material';

import { ChevronDownGlyph } from '../icons/glyphs';
import { MIN_TOUCH_TARGET, space } from '../tokens';
import { useTheme } from '../theme';
import { ActionMenu } from './ActionMenu';
import type { ConfirmSheetAction } from './ConfirmSheetProvider';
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
//
// `titleMenu` makes the title a button with a down chevron that opens a menu
// of what the screen shows (the applicants board's role switcher), at least
// 44 pt tall: the system menu, grown from the title (ActionMenu). A button
// cannot also be a header, so a visually hidden header with the same title
// sits just before it: the screen reader's headings rotor still finds the
// screen's title, then the button reads as one.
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
  /** The title opens a menu (a down chevron follows it), grown from the title. */
  titleMenu?: { title?: string; actions: readonly ConfirmSheetAction[]; accessibilityHint: string };
  style?: StyleProp<ViewStyle>;
}

const TITLE_CHEVRON = 18;

const HIDDEN_HEADER = {
  position: 'absolute',
  top: 0,
  start: 0,
  width: 1,
  height: 1,
  overflow: 'hidden',
  color: 'transparent',
} as const;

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
  titleMenu,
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
      {titleMenu ? (
        <View style={{ flex: 1, alignItems: 'flex-start' }}>
          {/* Visually hidden, not hidden from assistive tech: a 1 pt clip
              with clear text (zero opacity can drop it from the tree). */}
          <Text accessibilityRole="header" numberOfLines={1} style={HIDDEN_HEADER}>
            {title}
          </Text>
          <ActionMenu title={titleMenu.title} actions={titleMenu.actions} style={{ maxWidth: '100%' }}>
            <View
              accessible
              accessibilityRole="button"
              accessibilityLabel={title}
              accessibilityHint={titleMenu.accessibilityHint}
              style={{
                minHeight: MIN_TOUCH_TARGET,
                maxWidth: '100%',
                flexDirection: 'row',
                alignItems: 'center',
                gap: space[1],
              }}
            >
              <Text
                variant={compact ? 'title3' : 'largeTitle'}
                uiDirection
                numberOfLines={2}
                style={{ flexShrink: 1, color: theme.text.primary }}
              >
                {title}
              </Text>
              <ChevronDownGlyph size={TITLE_CHEVRON} color={theme.text.primary} />
            </View>
          </ActionMenu>
        </View>
      ) : (
        <Text
          variant={compact ? 'title3' : 'largeTitle'}
          accessibilityRole="header"
          style={{ flex: 1, color: theme.text.primary }}
        >
          {title}
        </Text>
      )}
      {/* The round buttons are one glass group (the system's glass container on iOS). */}
      {actions ? <GlassGroup style={{ flexDirection: 'row', gap: space[1] }}>{actions}</GlassGroup> : null}
    </View>
  );
}
