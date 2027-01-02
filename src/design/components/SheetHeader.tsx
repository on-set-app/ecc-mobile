import type { ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { space } from '../tokens';
import { useTheme } from '../theme';
import { HeaderTextButton } from './HeaderTextButton';
import { SheetBar } from './SheetBar';
import { SheetCloseButton } from './SheetCloseButton';
import { SheetConfirmButton } from './SheetConfirmButton';
import { Text } from './Text';

// =============================================================================
// SheetHeader — the bar of a screen presented as a modal sheet.
// -----------------------------------------------------------------------------
// Modal routes (presentation: 'modal' in app/_layout.tsx) draw their bar in
// content: the round close button leading, title centred, the verb
// trailing — the same row FormSheet draws. They must NOT use NativeHeader: switching the native
// header on from inside a modal screen froze those screens on iPhone
// (TestFlight 4.1 and 5.3: Edit profile spun forever, Add role froze), while
// the in-content bar is what these screens used before ON-SET 2 and worked
// on device. src/design/modal-routes.test.ts keeps it that way.
//
// The trailing verb, when `emphasized`, is the round gold check
// (SheetConfirmButton), as in FormSheet: its label is spoken by screen
// readers. The leading action (Cancel) is the round close button in the
// sheets' warm tint (SheetCloseButton), its label spoken too. A page that
// sends or ends something puts that action at its foot, not in the bar.
// =============================================================================

/** An action in a sheet's bar (Cancel leading, as the close button; the verb trailing). */
export interface HeaderAction {
  label: string;
  onPress: () => void;
  /** The confirming verb (Save, Done): drawn as the round gold check. */
  emphasized?: boolean;
  disabled?: boolean;
  /** Request in flight (a spinner in the check). */
  busy?: boolean;
  testID?: string;
}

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
      <SheetBar
        leading={
          leftAction ? (
            <SheetCloseButton label={leftAction.label} onPress={leftAction.onPress} disabled={leftAction.disabled} />
          ) : null
        }
        title={
          titleIcon ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1], maxWidth: '100%' }}>
              <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                {titleIcon}
              </View>
              <Text
                variant="sheetTitle"
                align="center"
                numberOfLines={1}
                accessibilityRole="header"
                style={{ flexShrink: 1 }}
              >
                {title}
              </Text>
            </View>
          ) : (
            <Text variant="sheetTitle" align="center" numberOfLines={1} accessibilityRole="header">
              {title}
            </Text>
          )
        }
        trailing={
          rightAction ? (
            rightAction.emphasized ? (
              <SheetConfirmButton
                label={rightAction.label}
                onPress={rightAction.onPress}
                disabled={rightAction.disabled}
                busy={rightAction.busy}
                testID={rightAction.testID}
              />
            ) : (
              <HeaderTextButton label={rightAction.label} onPress={rightAction.onPress} disabled={rightAction.disabled} />
            )
          ) : null
        }
      />
    </SafeAreaView>
  );
}
