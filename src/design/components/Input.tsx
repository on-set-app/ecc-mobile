import { forwardRef, useState } from 'react';
import {
  StyleSheet,
  TextInput,
  type TextInputProps,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import { radius, space, typography } from '../tokens';
import { useTheme } from '../theme';
import { Text } from './Text';

interface Props extends TextInputProps {
  label?: string;
  helper?: string;
  error?: string;
  prefix?: string;
  disabled?: boolean;
}

export const Input = forwardRef<TextInput, Props>(function Input(
  { label, helper, error, prefix, disabled, style, onFocus, onBlur, ...rest },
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
          <Text variant="body" tone="secondary" style={{ marginEnd: space[2] }}>
            {prefix}
          </Text>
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
          style={[
            {
              flex: 1,
              fontSize: typography.scale.body.size,
              lineHeight: typography.scale.body.lineHeight,
              color: theme.text.primary,
              paddingVertical: 0,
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
