import { forwardRef, useState } from 'react';
import {
  Platform,
  StyleSheet,
  Text as RNText,
  TextInput,
  type TextInputInstance,
  type TextInputProps,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import { cairoFontByWeight, radius, space, typography } from '../tokens';
import { useTheme } from '../theme';
import { Text } from './Text';

interface Props extends TextInputProps {
  label?: string;
  helper?: string;
  error?: string;
  prefix?: string;
  /**
   * Affects how the prefix is rendered.
   *  - 'label' (default): muted secondary tone, 8pt gap. Use for currency
   *    & quantity prefixes (e.g. "ج.م") that read as decoration around the
   *    user's value.
   *  - 'inline-content': primary tone, 4pt gap, LTR-locked. Use for country
   *    codes / string prefixes that the user reads as the first part of
   *    their input (e.g. "+20" on the phone screen).
   */
  prefixVariant?: 'label' | 'inline-content';
  disabled?: boolean;
}

export const Input = forwardRef<TextInputInstance, Props>(function Input(
  { label, helper, error, prefix, prefixVariant = 'label', disabled, style, onFocus, onBlur, ...rest },
  ref,
) {
  const { i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const [focused, setFocused] = useState(false);

  const borderColor = error ? theme.danger : focused ? theme.accent : theme.border;
  const borderWidth = focused || error ? 2 : StyleSheet.hairlineWidth;

  return (
    <View style={{ gap: space[2] }}>
      {label ? (
        <Text variant="label" tone="secondary">
          {label}
        </Text>
      ) : null}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          borderRadius: radius.md,
          borderColor,
          borderWidth,
          paddingHorizontal: space[4],
          height: 52,
          backgroundColor: theme.surface,
          opacity: disabled ? 0.5 : 1,
        }}
      >
        {prefix ? (
          // Render prefix as a raw RNText (not the design Text variant) so we
          // can set fontSize/fontWeight/lineHeight/paddingVertical to EXACTLY
          // match the TextInput. Variant inheritance was making the prefix
          // sit on a slightly different baseline + a different effective
          // weight than the user-typed digits, which read as a noticeable
          // misalignment on real devices.
          <RNText
            allowFontScaling={false}
            style={{
              marginEnd: prefixVariant === 'inline-content' ? space[1] : space[2],
              fontFamily: cairoFontByWeight['400'],
              fontSize: typography.scale.body.size,
              lineHeight: typography.scale.body.lineHeight,
              color:
                prefixVariant === 'inline-content'
                  ? theme.text.primary
                  : theme.text.secondary,
              paddingVertical: 0,
              ...(Platform.OS === 'android'
                ? ({ includeFontPadding: false } as object)
                : null),
              // Force LTR for country codes so "+20" is never visually
              // mirrored regardless of i18n direction. Currency keeps
              // natural directionality.
              writingDirection:
                prefixVariant === 'inline-content' ? 'ltr' : undefined,
            }}
          >
            {prefix}
          </RNText>
        ) : null}
        <TextInput
          ref={ref}
          {...rest}
          editable={!disabled}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          placeholderTextColor={theme.text.tertiary}
          allowFontScaling={false}
          style={[
            {
              flex: 1,
              fontFamily: cairoFontByWeight['400'],
              fontSize: typography.scale.body.size,
              lineHeight: typography.scale.body.lineHeight,
              color: theme.text.primary,
              paddingVertical: 0,
              ...(Platform.OS === 'android'
                ? ({ includeFontPadding: false } as object)
                : null),
            },
            style,
          ]}
        />
      </View>
      {error ? (
        <Text variant="caption" tone="danger">
          {error}
        </Text>
      ) : helper ? (
        <Text variant="caption" tone="tertiary">
          {helper}
        </Text>
      ) : null}
    </View>
  );
});
