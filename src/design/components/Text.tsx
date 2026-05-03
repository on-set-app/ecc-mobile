import { Text as RNText, type TextProps, type TextStyle } from 'react-native';
import { useTranslation } from 'react-i18next';

import { typography, type TypeVariant } from '../tokens';
import { useTheme } from '../theme';

type Tone = 'primary' | 'secondary' | 'tertiary' | 'accent' | 'danger' | 'onAccent';

interface Props extends TextProps {
  variant?: TypeVariant;
  tone?: Tone;
  weight?: '400' | '500' | '600' | '700';
  align?: TextStyle['textAlign'];
}

export function Text({
  variant = 'body',
  tone = 'primary',
  weight,
  align,
  style,
  ...rest
}: Props) {
  const { i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const spec = typography.scale[variant];

  const colorByTone: Record<Tone, string> = {
    primary: theme.text.primary,
    secondary: theme.text.secondary,
    tertiary: theme.text.tertiary,
    accent: theme.accent,
    danger: theme.danger,
    onAccent: theme.accentContrast,
  };

  return (
    <RNText
      {...rest}
      style={[
        {
          color: colorByTone[tone],
          fontSize: spec.size,
          lineHeight: spec.lineHeight,
          letterSpacing: spec.letterSpacing,
          fontWeight: weight ?? spec.weight,
          textAlign: align,
        },
        style,
      ]}
    />
  );
}
