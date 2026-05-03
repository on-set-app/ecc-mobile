export const color = {
  bg: {
    light: '#FAFAF7',
    dark: '#0A0A0B',
  },
  surface: {
    light: '#FFFFFF',
    dark: '#141416',
  },
  glass: {
    light: 'rgba(255,255,255,0.72)',
    dark: 'rgba(22,22,26,0.64)',
  },
  glassBorder: {
    light: 'rgba(10,10,12,0.06)',
    dark: 'rgba(255,255,255,0.08)',
  },
  text: {
    primary: { light: '#0A0A0B', dark: '#FAFAF7' },
    secondary: { light: '#5A5C63', dark: '#9AA0A8' },
    tertiary: { light: '#8B8E96', dark: '#6B6E76' },
  },
  border: {
    light: 'rgba(10,10,12,0.08)',
    dark: 'rgba(255,255,255,0.10)',
  },
  accent: '#1D4ED8',
  accentSoft: 'rgba(29,78,216,0.08)',
  accentContrast: '#FFFFFF',
  success: '#0F766E',
  warning: '#B45309',
  danger: '#B91C1C',
  shadow: {
    sm: 'rgba(15,17,22,0.04)',
    md: 'rgba(15,17,22,0.08)',
    lg: 'rgba(15,17,22,0.12)',
  },
} as const;

export const typography = {
  ar: { family: 'Cairo', weights: { regular: '400', medium: '500', semibold: '600', bold: '700' } },
  en: { family: 'InterTight', weights: { regular: '400', medium: '500', semibold: '600', bold: '700' } },
  scale: {
    display: { size: 40, lineHeight: 44, letterSpacing: -1.0, weight: '600' as const },
    h1: { size: 28, lineHeight: 34, letterSpacing: -0.6, weight: '600' as const },
    h2: { size: 22, lineHeight: 28, letterSpacing: -0.4, weight: '600' as const },
    h3: { size: 18, lineHeight: 24, letterSpacing: -0.2, weight: '600' as const },
    body: { size: 16, lineHeight: 24, letterSpacing: 0.0, weight: '400' as const },
    bodySm: { size: 14, lineHeight: 20, letterSpacing: 0.0, weight: '400' as const },
    label: { size: 13, lineHeight: 18, letterSpacing: 0.2, weight: '500' as const },
    caption: { size: 12, lineHeight: 16, letterSpacing: 0.2, weight: '500' as const },
  },
} as const;

export type TypeVariant = keyof typeof typography.scale;

export const space = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
} as const;

export const radius = { xs: 6, sm: 10, md: 14, lg: 18, xl: 24, pill: 999 } as const;

export const blur = { sm: 14, md: 22, lg: 32 } as const;

export const motion = {
  duration: { fast: 120, base: 200, slow: 320 },
  easing: {
    standard: [0.2, 0, 0, 1] as const,
    emphasized: [0.3, 0, 0, 1] as const,
  },
} as const;
