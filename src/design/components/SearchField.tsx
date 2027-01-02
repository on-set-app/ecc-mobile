import { Platform, Pressable, TextInput, type TextInputProps, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { MaterialSurface, useCapsuleRadius } from '@/components/ui/chrome-material';
import { IconSymbol } from '@/components/ui/icon-symbol';

import { inputTextAlign } from '../../i18n/direction';
import { INPUT_MAX_FONT_SCALE, inputTextLayout } from '../input-text';
import { useLayoutDirection } from '../../i18n/layout-direction-context';
import { fontFamilyFor, MIN_TOUCH_TARGET, space, typography } from '../tokens';
import { useTheme } from '../theme';

// =============================================================================
// SearchField — the search field (DESIGN.md, Shared parts).
// -----------------------------------------------------------------------------
// The `searchField` tone: a glass capsule on the page (its veil near opaque, for
// the placeholder), its opaque twin inside a card or a sheet. A leading
// magnifying glass and a clear button once there is text. The caller owns
// the value and any debounce.
// =============================================================================

const FIELD_HEIGHT = 48;
const ICON_SIZE = 18;

export interface SearchFieldProps
  extends Omit<TextInputProps, 'value' | 'onChangeText' | 'style'> {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  /** Spoken label for the clear button. */
  clearLabel: string;
}

export function SearchField({
  value,
  onChangeText,
  placeholder,
  clearLabel,
  ...rest
}: SearchFieldProps) {
  const { i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const direction = useLayoutDirection();
  // A true capsule at any text size: half its laid-out height.
  const capsule = useCapsuleRadius(FIELD_HEIGHT);

  return (
    <MaterialSurface
      tone="searchField"
      cornerRadius={capsule.cornerRadius}
      onLayout={capsule.onLayout}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: FIELD_HEIGHT,
        paddingStart: space[3],
        gap: space[2] + 2,
      }}
    >
      <IconSymbol name="magnifyingglass" size={ICON_SIZE} color={theme.text.primary} />
      <TextInput
        {...rest}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.text.secondary}
        accessibilityLabel={rest.accessibilityLabel ?? placeholder}
        returnKeyType="search"
        autoCorrect={false}
        autoCapitalize="none"
        clearButtonMode="never"
        enterKeyHint="search"
        maxFontSizeMultiplier={INPUT_MAX_FONT_SCALE}
        style={{
          flex: 1,
          // One line, no line height: the input fills the field and the
          // platform centres the text in it (src/design/input-text.ts).
          ...inputTextLayout(false, lang),
          // Let the input shrink below its intrinsic width (a web <input>
          // otherwise pushes the clear button out of the field).
          minWidth: 0,
          minHeight: FIELD_HEIGHT,
          fontFamily: fontFamilyFor(lang),
          fontSize: typography.scale.callout.size,
          color: theme.text.primary,
          paddingVertical: 0,
          // A TextInput aligns physically on every platform (and unset it
          // follows the device language on iOS): pin it to the start side.
          textAlign: inputTextAlign(direction),
          ...(Platform.OS === 'android' ? ({ includeFontPadding: false } as object) : null),
          ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
        }}
      />
      {value.length > 0 ? (
        <Pressable
          onPress={() => onChangeText('')}
          accessibilityRole="button"
          accessibilityLabel={clearLabel}
          style={{
            minWidth: MIN_TOUCH_TARGET,
            minHeight: FIELD_HEIGHT,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <IconSymbol name="xmark.circle.fill" size={ICON_SIZE} color={theme.text.tertiary} />
        </Pressable>
      ) : (
        <View style={{ width: space[3] }} />
      )}
    </MaterialSurface>
  );
}
