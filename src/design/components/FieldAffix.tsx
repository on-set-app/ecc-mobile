import { Platform, Text as RNText, View } from 'react-native';

import { INPUT_MAX_FONT_SCALE } from '../input-text';
import { fontFamilyFor, radius, space, typography } from '../tokens';
import type { Theme } from '../theme';

// =============================================================================
// The fixed box at the start of a field: "+20" before a phone number, the
// currency ("EGP" / "ج.م") before an amount. One piece for both.
// -----------------------------------------------------------------------------
// It sits inside the field's outline, on the chip fill, apart from what is
// typed: it is not part of the text, so typing, deleting or pasting can never
// mix into it, and the field holds only the value it validates. It takes no
// touches and no focus; the field reads it to screen readers in its own name
// (Input's accessibilityLabel), so it is hidden from them here.
// =============================================================================

export interface FieldAffixProps {
  text: string;
  theme: Theme;
  locale: 'en' | 'ar';
  /** The field is locked (its own fill is the chip): the box takes the surface. */
  locked?: boolean;
  /** Keep the text left to right (a country code) whatever the language. */
  ltr?: boolean;
}

export function FieldAffix({ text, theme, locale, locked, ltr }: FieldAffixProps) {
  return (
    <View
      pointerEvents="none"
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      testID="field-affix"
      style={{
        alignSelf: 'center',
        justifyContent: 'center',
        minHeight: 32,
        paddingHorizontal: space[2],
        marginEnd: space[3],
        borderRadius: radius.sm,
        backgroundColor: locked ? theme.surface : theme.chip,
      }}
    >
      <RNText
        maxFontSizeMultiplier={INPUT_MAX_FONT_SCALE}
        style={{
          fontFamily: fontFamilyFor(locale),
          fontSize: typography.scale.callout.size,
          fontWeight: '600',
          color: theme.text.secondary,
          paddingVertical: 0,
          ...(Platform.OS === 'android' ? ({ includeFontPadding: false } as object) : null),
          ...(ltr ? { writingDirection: 'ltr' as const } : null),
        }}
      >
        {text}
      </RNText>
    </View>
  );
}
