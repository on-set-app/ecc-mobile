// =============================================================================
// Cinematic Gold — Liquid Glass token system
// -----------------------------------------------------------------------------
// Brand thesis: Pharaonic brass + Hollywood film association on warm neutrals.
// Every color has explicit light/dark variants so dark mode is a first-class
// surface, not an inverted afterthought. All colors verified for AA contrast
// against the surfaces they pair with (see scripts/check-contrast.ts).
// =============================================================================

const brand = {
  // Saturated brass for light mode. Used as primary CTA, focus rings, active
  // tab indicators. AA-safe with deep-ink (#1A1208) text.
  goldLight: '#B8862C',
  // Luminous gold for dark mode — higher luminance + saturation so it sings
  // against near-black surfaces without losing AA against deep-ink text.
  goldDark: '#D4A552',
  // Deep warm ink — the only ink color used on accent fills in either scheme.
  // AA against gold in both modes; warm-tinted so it harmonizes with the brand.
  inkOnAccent: '#1A1208',
} as const;

export const color = {
  // ==========================================================================
  // Surfaces
  // ==========================================================================
  bg: {
    // Warm cream off-white — slightly warmer than the previous #FAFAF7 to
    // pair with the gold accent without fighting it.
    light: '#FAF7F0',
    // Warm near-black (not pure black) so gold gradients read as luminous.
    dark: '#0B0907',
  },
  surface: {
    light: '#FFFCF6',
    dark: '#161310',
  },

  // ==========================================================================
  // Liquid Glass material
  // -----------------------------------------------------------------------
  // Opacity dropped from 0.72/0.64 → 0.55/0.50 to let blur layering register.
  // Tinted toward warm cream / warm ink so glass surfaces pick up the brand.
  // ==========================================================================
  glass: {
    light: 'rgba(255, 248, 232, 0.55)',
    dark: 'rgba(40, 32, 22, 0.50)',
  },
  glassBorder: {
    light: 'rgba(26, 18, 8, 0.06)',
    dark: 'rgba(255, 248, 232, 0.10)',
  },

  // ==========================================================================
  // Text hierarchy
  // ==========================================================================
  text: {
    // Deep warm ink ↔ warm cream — both AA against bg in their scheme.
    primary: { light: '#1A1208', dark: '#FAF7F0' },
    // Warm-shifted neutrals (not gray-blue) to harmonize with gold.
    secondary: { light: '#5C5247', dark: '#9B9389' },
    tertiary: { light: '#8A8377', dark: '#6E685D' },
  },

  border: {
    light: 'rgba(26, 18, 8, 0.08)',
    dark: 'rgba(255, 248, 232, 0.10)',
  },

  // ==========================================================================
  // Brand accent (per-scheme luminance balance)
  // ==========================================================================
  accent: { light: brand.goldLight, dark: brand.goldDark },
  // 10–14% halo for chip backgrounds, focus rings, hover states.
  accentSoft: {
    light: 'rgba(184, 134, 44, 0.10)',
    dark: 'rgba(212, 165, 82, 0.14)',
  },
  // Text/icon color on accent-filled surfaces — deep ink in both schemes.
  // AA against goldLight (5.8:1) and AAA against goldDark (8.5:1).
  accentContrast: {
    light: brand.inkOnAccent,
    dark: brand.inkOnAccent,
  },

  // ==========================================================================
  // Status colors (per-scheme)
  // -----------------------------------------------------------------------
  // Each value AA against bg in its scheme. Danger shifted toward redder hue
  // (#C53030 vs old #B91C1C) to separate clearly from gold accent.
  // ==========================================================================
  success: {
    light: '#0F766E',
    dark: '#3DD9CB',
  },
  warning: {
    light: '#B45309',
    dark: '#FB923C',
  },
  danger: {
    light: '#C53030',
    dark: '#F87171',
  },

  // ==========================================================================
  // Casting-domain semantics
  // -----------------------------------------------------------------------
  // Reserved tokens for the moats called out in the strategy doc. Wired now
  // so screen code can reference them directly when the features ship,
  // instead of reinventing per-screen.
  // ==========================================================================

  // Producer trust badge — emerald, distinct from generic success teal.
  verified: {
    light: '#2D7A4F',
    dark: '#5DBC85',
  },

  // Under-18 talent flag — burnt sienna, softer than warning amber so it
  // reads as "advisory" not "error".
  minor: {
    light: '#7C2D12',
    dark: '#FB923C',
  },

  // Ramadan musalsalat / seasonal-cycle highlight — crescent-purple,
  // distinct from any other domain color.
  seasonHighlight: {
    light: '#6B2D5C',
    dark: '#C084FC',
  },

  // Booking lifecycle states — each phase visually distinguishable.
  booking: {
    pending: { light: '#A16207', dark: '#FBBF24' },     // amber
    active: { light: '#1F4E89', dark: '#5B8DC9' },      // lapis (distinct from accent)
    completed: { light: '#0F766E', dark: '#3DD9CB' },   // teal (matches success)
    disputed: { light: '#C53030', dark: '#F87171' },    // red (matches danger)
  },

  // ==========================================================================
  // On-media overlays
  // -----------------------------------------------------------------------
  // Scheme-INDEPENDENT by design: content rendered on top of photos/video
  // sits on the media's own pixels, not the app background, so these do NOT
  // flip with the color scheme. Media overlays always pair a dark scrim
  // with light ink regardless of light/dark mode.
  // ==========================================================================
  onMedia: {
    // Full-strength text/icons over a scrimmed photo.
    primary: '#FFFFFF',
    // Secondary ink over media — counts, captions.
    secondary: 'rgba(255, 255, 255, 0.85)',
    // Faint structural elements over media — empty rating stars, dividers.
    faint: 'rgba(255, 255, 255, 0.35)',
  },
  // Black overlay family for darkening media beneath onMedia ink. Warm-ink
  // based (#1A1208) so scrims harmonize with the brand's warm neutrals.
  // Scheme-independent for the same reason as onMedia.
  scrim: {
    soft: 'rgba(26, 18, 8, 0.30)',
    strong: 'rgba(26, 18, 8, 0.45)',
  },

  // ==========================================================================
  // Shadows (per-scheme)
  // -----------------------------------------------------------------------
  // Light mode: warm-ink low-opacity. Dark mode: pure black higher-opacity
  // (since shadows must define edges against a near-black background).
  // The previous single-value shadow rendered invisible in dark mode.
  // ==========================================================================
  shadow: {
    sm: { light: 'rgba(26, 18, 8, 0.04)', dark: 'rgba(0, 0, 0, 0.40)' },
    md: { light: 'rgba(26, 18, 8, 0.08)', dark: 'rgba(0, 0, 0, 0.50)' },
    lg: { light: 'rgba(26, 18, 8, 0.12)', dark: 'rgba(0, 0, 0, 0.60)' },
  },

  // ==========================================================================
  // Role-mode tinting (reserved)
  // -----------------------------------------------------------------------
  // Subtle 4–6% wash applied to role-themed surfaces (tab bar accent,
  // role-specific cards). Keeps a single brand accent (gold) while letting
  // talent vs producer surfaces feel subtly distinct.
  // ==========================================================================
  role: {
    talent: {
      tint: { light: 'rgba(184, 134, 44, 0.04)', dark: 'rgba(212, 165, 82, 0.06)' },
    },
    producer: {
      // Cool teal-petrol — complementary to gold without competing.
      tint: { light: 'rgba(42, 95, 95, 0.04)', dark: 'rgba(95, 175, 175, 0.06)' },
    },
  },
} as const;

// =============================================================================
// Typography
// -----------------------------------------------------------------------------
// Genuine size contrast between hero ↔ body. Display (48) and DisplayLg (64)
// are reserved for the single hero moment per screen. h1 (32) for screen
// titles. Everything below stays modest so the hero earns attention.
// =============================================================================
// Cairo is a Google Font that ships full Latin + Arabic glyphs in a single
// typeface. We use it for both locales to guarantee identical letter spacing,
// line height, and weight rendering across EN and AR — eliminating the
// font-mismatch baseline drift that hit us on the phone screen.
//
// On iOS each weight is a separate asset (Cairo_400Regular, Cairo_500Medium,
// Cairo_600SemiBold, Cairo_700Bold). On Android the system can resolve weights
// from a single family name + numeric `fontWeight`, but we use the explicit
// asset name for cross-platform parity.
export const cairoFontByWeight = {
  '400': 'Cairo_400Regular',
  '500': 'Cairo_500Medium',
  '600': 'Cairo_600SemiBold',
  '700': 'Cairo_700Bold',
} as const;
export type CairoWeight = keyof typeof cairoFontByWeight;

export const typography = {
  ar: { family: 'Cairo', weights: { regular: '400', medium: '500', semibold: '600', bold: '700' } },
  en: { family: 'Cairo', weights: { regular: '400', medium: '500', semibold: '600', bold: '700' } },
  // Cairo has notably tall ascenders + extended Arabic glyphs (نقاط above
  // letters like ت / ث / ن). RN's text-box uses lineHeight to bound
  // rendering; if lineHeight ≤ fontSize * ~1.18, those ascenders clip at
  // the top in BOTH languages (the user reported "Mario Sobny" cut at the
  // top, and the same applies to AR ascenders).
  //
  // Cairo-safe minimums:
  //   - Headings   ≥ 1.25 × fontSize
  //   - Body+below ≥ 1.40 × fontSize
  // We also pad headings slightly more so dense Arabic compositions don't
  // visually collide with the next line.
  scale: {
    // Hero — for emotional or identity-forming moments only (role splash, profile name).
    displayLg: { size: 64, lineHeight: 80, letterSpacing: -2.0, weight: '700' as const },
    // Confident screen-level header — onboarding slides, primary CTAs context.
    display: { size: 48, lineHeight: 60, letterSpacing: -1.4, weight: '700' as const },
    // Section heads when needed — kept slightly smaller than display to preserve hierarchy.
    h1: { size: 32, lineHeight: 42, letterSpacing: -0.8, weight: '600' as const },
    h2: { size: 22, lineHeight: 30, letterSpacing: -0.4, weight: '600' as const },
    h3: { size: 18, lineHeight: 26, letterSpacing: -0.2, weight: '600' as const },
    body: { size: 16, lineHeight: 24, letterSpacing: 0.0, weight: '400' as const },
    bodySm: { size: 14, lineHeight: 22, letterSpacing: 0.0, weight: '400' as const },
    label: { size: 13, lineHeight: 20, letterSpacing: 0.2, weight: '500' as const },
    caption: { size: 12, lineHeight: 18, letterSpacing: 0.2, weight: '500' as const },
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
  // `instant` is for press-feedback (press-in scale/opacity) where anything
  // slower reads as lag rather than response.
  duration: { instant: 80, fast: 120, base: 200, slow: 320 },
  easing: {
    standard: [0.2, 0, 0, 1] as const,
    emphasized: [0.3, 0, 0, 1] as const,
  },
} as const;
