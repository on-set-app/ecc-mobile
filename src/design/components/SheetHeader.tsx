import type { ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { MIN_TOUCH_TARGET, space } from '../tokens';
import { useTheme } from '../theme';
import { HeaderTextButton } from './HeaderTextButton';
import type { HeaderAction } from './NativeHeader';
import { Text } from './Text';

// =============================================================================
// SheetHeader — the bar of a screen presented as a modal sheet.
// -----------------------------------------------------------------------------
// Modal routes (presentation: 'modal' in app/_layout.tsx) draw their bar in
// content: Cancel leading, title centred, the verb trailing — the same row
// FormSheet draws. They must NOT use NativeHeader: switching the native
// header on from inside a modal screen froze those screens on iPhone
// (TestFlight 4.1 and 5.3: Edit profile spun forever, Add role froze), while
// the in-content bar is what these screens used before ON-SET 2 and worked
// on device. src/design/modal-routes.test.ts keeps it that way.
// =============================================================================

interface SheetHeaderProps {
  title: string;
  /** A small drawn glyph before the title (R-16's lock). Decorative: give it no label. */
  titleIcon?: ReactNode;
  leftAction?: HeaderAction;
  rightAction?: HeaderAction;
}

export function SheetHeader({ title, titleIcon, leftAction, rightAction }: SheetHeaderProps) {
  const { i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  return (
    <SafeAreaView edges={['top']} style={{ backgroundColor: theme.bg }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          minHeight: MIN_TOUCH_TARGET + space[1],
          paddingHorizontal: space[4],
          gap: space[2],
        }}
      >
        {/* Equal flex on both sides keeps the title centred. */}
        <View style={{ flex: 1, alignItems: 'flex-start' }}>
          {leftAction ? <HeaderTextButton {...leftAction} /> : null}
        </View>
        {titleIcon ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1], flexShrink: 1 }}>
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {titleIcon}
            </View>
            <Text
              variant="headline"
              align="center"
              numberOfLines={1}
              accessibilityRole="header"
              style={{ flexShrink: 1 }}
            >
              {title}
            </Text>
          </View>
        ) : (
          <Text variant="headline" align="center" numberOfLines={1} accessibilityRole="header">
            {title}
          </Text>
        )}
        <View style={{ flex: 1, alignItems: 'flex-end' }}>
          {rightAction ? <HeaderTextButton {...rightAction} /> : null}
        </View>
      </View>
    </SafeAreaView>
  );
}
