// =============================================================================
// ON-SET token system
// -----------------------------------------------------------------------------
// Brand thesis (from the ON-SET design doc): "Red is gone. One calm violet
// carries the interface and green is reserved for verification. Rounded
// corners, softly shadowed cards, icons, and large targets — every screen has
// a single clear goal."
//
// Flat, cool-neutral surfaces on a violet accent. Light is the default look;
// dark is a first-class attribute-swap of the same variables. Every color has
// explicit light/dark variants, AA-verified against the surfaces they pair
// with (see scripts/check-contrast.ts).
//
// Migration note (2026-08): this file replaced the "Cinematic Gold — Liquid
// Glass" system. Token NAMES were kept stable so consumers keep compiling;
// `glass`, `glassBorder`, `blur`, and `role` tints are deprecated aliases
// scheduled for removal once their call sites are swept.
// =============================================================================

const brand = {
  // Violet accent — CTAs, active tab, selected borders, own chat bubbles.
  violetLight: '#5A4BF2',
  // Lifted violet for dark mode. The doc's #7D71FF fails AA for white CTA
  // text (3.70:1); deepened to #695CF7 (4.69:1 white, 4.02:1 on bg).
  violetDark: '#695CF7',
  // Ink on accent fills: white in BOTH schemes (violet carries white; the
  // old gold carried dark ink — this flip is intentional and load-bearing).
  onAccent: '#FFFFFF',
} as const;

export const color = {
  // ==========================================================================
  // Surfaces
  // ==========================================================================
  bg: {
    // Cool near-white canvas.
    light: '#F5F6F9',
    // Cool near-black (blue-shifted, not pure black).
    dark: '#0F1116',
  },
  surface: {
    // Cards, inputs, sheets, keypad keys.
    light: '#FFFFFF',
    dark: '#181B23',
  },
  // Third neutral surface between bg and surface — segmented-control tracks,
  // meta chips, disabled buttons, icon tiles. Load-bearing in the ON-SET
  // component language; nothing may substitute accentSoft for it.
  chip: {
    light: '#F1F2F7',
    dark: '#20242E',
  },

  // ==========================================================================
  // DEPRECATED — Liquid Glass aliases
  // -----------------------------------------------------------------------
  // ON-SET is flat: glass resolves to opaque surface, glassBorder to border.
  // Kept only so Glass/GlassBar call sites render flat until swept away.
  // ==========================================================================
  glass: {
    light: '#FFFFFF',
    dark: '#181B23',
  },
  glassBorder: {
    light: '#E8EAF0',
    dark: '#252936',
  },

  // ==========================================================================
  // Text hierarchy
  // ==========================================================================
  text: {
    primary: { light: '#14161C', dark: '#F4F5F8' },
    secondary: { light: '#5B6172', dark: '#A2A8BA' },
    tertiary: { light: '#6C7285', dark: '#71778A' },
  },

  border: {
    // Opaque hairlines (the old system used alpha borders; ON-SET is opaque).
    light: '#E8EAF0',
    dark: '#252936',
  },

  // ==========================================================================
  // Brand accent
  // ==========================================================================
  accent: { light: brand.violetLight, dark: brand.violetDark },
  // Opaque violet tint — count badges, selected calendar day, soft banners.
  accentSoft: {
    light: '#EEECFF',
    dark: '#241F47',
  },
  // White on violet in both schemes (AA: 5.9:1 light, 4.8:1 dark).
  accentContrast: {
    light: brand.onAccent,
    dark: brand.onAccent,
  },

  // ==========================================================================
  // Status colors
  // -----------------------------------------------------------------------
  // ON-SET pattern: each status is a triplet — a strong color for icons/dots,
  // an opaque *Soft fill, and an *Ink text color that stays AA on its Soft.
  // Green is reserved for verification/confirmed. In dark mode ok and okInk
  // deliberately collapse to the same value (prototype parity).
  // ==========================================================================
  success: {
    // The doc's #12B076 fails AA-large on bg (2.59:1); deepened to #0D9A65
    // (3.33:1). Text on soft fills must use successInk, never this.
    light: '#0D9A65',
    dark: '#2BC78C',
  },
  successSoft: {
    light: '#E3F7EE',
    dark: '#12312A',
  },
  successInk: {
    light: '#0B7A52',
    dark: '#2BC78C',
  },
  warning: {
    // The amber "ink" doubles as the strong color — the prototype has no
    // separate strong amber.
    light: '#8F5400',
    dark: '#F0B45C',
  },
  warningSoft: {
    light: '#FFF3E6',
    dark: '#33260F',
  },
  warningInk: {
    light: '#8F5400',
    dark: '#F0B45C',
  },
  danger: {
    // Kept AA-safe for text (prototype's #E05252 is a dot color, not text).
    light: '#C53030',
    dark: '#F87171',
  },
  // Deadline / informational blue — calendar deadline events, active-booking
  // lifecycle. The only blue in the app; not theme-switched in the prototype.
  info: {
    light: '#4787E6',
    dark: '#4787E6',
  },

  // ==========================================================================
  // Casting-domain semantics
  // -----------------------------------------------------------------------
  // Remapped onto the ON-SET families: verification is green (the reserved
  // meaning of green), minor flags are amber advisories, seasonal highlights
  // ride the accent, booking states map to status families.
  // ==========================================================================

  // Talent/producer verification — success family (green = verification).
  verified: {
    light: '#0B7A52',
    dark: '#2BC78C',
  },

  // Under-18 flag — amber advisory (warning family).
  minor: {
    light: '#8F5400',
    dark: '#F0B45C',
  },

  // Seasonal-cycle highlight (Ramadan casting season) — accent family.
  seasonHighlight: {
    light: brand.violetLight,
    dark: brand.violetDark,
  },

  // Booking lifecycle states.
  booking: {
    pending: { light: '#8F5400', dark: '#F0B45C' },   // amber (warning family)
    active: { light: '#4787E6', dark: '#4787E6' },    // info blue
    completed: { light: '#0D9A65', dark: '#2BC78C' }, // success
    disputed: { light: '#C53030', dark: '#F87171' },  // danger
  },

  // Camera recording — shutter, REC pill. Scheme-independent by design and
  // the ONLY sanctioned red fill in the app ("red is gone" except recording).
  recording: '#EF4444',

  // ==========================================================================
  // On-media overlays
  // -----------------------------------------------------------------------
  // Scheme-INDEPENDENT: content over photos/video sits on the media's own
  // pixels. Scrims are cool-ink based to match the new neutrals.
  // ==========================================================================
  onMedia: {
    primary: '#FFFFFF',
    secondary: 'rgba(255, 255, 255, 0.85)',
    faint: 'rgba(255, 255, 255, 0.35)',
  },
  scrim: {
    soft: 'rgba(10, 12, 16, 0.30)',
    strong: 'rgba(10, 12, 16, 0.45)',
    // Recorder overlay pill (REC/Ready) — heavier so white ink stays legible
    // over any camera frame.
    overlay: 'rgba(10, 12, 16, 0.62)',
  },

  // ==========================================================================
  // Shadows (per-scheme)
  // -----------------------------------------------------------------------
  // ON-SET's ambient two-layer shadow, expressed as per-scheme colors the
  // existing components consume. Light: cool-ink at low opacity; dark: black
  // at high opacity so edges register on near-black.
  // ==========================================================================
  shadow: {
    sm: { light: 'rgba(20, 22, 28, 0.05)', dark: 'rgba(0, 0, 0, 0.35)' },
    md: { light: 'rgba(20, 22, 28, 0.08)', dark: 'rgba(0, 0, 0, 0.45)' },
    lg: { light: 'rgba(20, 22, 28, 0.12)', dark: 'rgba(0, 0, 0, 0.55)' },
  },

  // ==========================================================================
  // DEPRECATED — role-mode tinting
  // -----------------------------------------------------------------------
  // ON-SET has zero role differentiation; one violet carries both roles.
  // Neutralized to a faint accent wash to keep call sites compiling.
  // ==========================================================================
  role: {
    talent: {
      tint: { light: 'rgba(90, 75, 242, 0.03)', dark: 'rgba(105, 92, 247, 0.05)' },
    },
    producer: {
      tint: { light: 'rgba(90, 75, 242, 0.03)', dark: 'rgba(105, 92, 247, 0.05)' },
    },
  },
} as const;

// =============================================================================
// Typography
// -----------------------------------------------------------------------------
// ON-SET is small and dense: nothing inside the app exceeds ~28px. The old
// hero scale (64/48) is gone; variant NAMES survive with compressed values so
// screens keep compiling and re-rank automatically.
// =============================================================================
// Cairo is a Google Font that ships full Latin + Arabic glyphs in a single
// typeface. We use it for BOTH locales to guarantee identical letter spacing,
// line height, and weight rendering across EN and AR — eliminating font-
// mismatch baseline drift. (The ON-SET doc pairs Plus Jakarta Sans with Cairo
// keyed by direction; we deliberately keep Cairo-for-both — the app is
// Arabic-first and dual-font reintroduces the drift bug. Flagged in the
// redesign master plan §3.)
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
  // rendering; if lineHeight ≤ fontSize * ~1.18, those ascenders clip.
  //
  // Cairo-safe minimums (unchanged from the previous system):
  //   - Headings   ≥ 1.25 × fontSize
  //   - Body+below ≥ 1.40 × fontSize
  scale: {
    // Screen-level titles ("Create your account") — the largest in-app size.
    displayLg: { size: 28, lineHeight: 36, letterSpacing: -0.5, weight: '700' as const },
    // Secondary screen titles / OTP digits scale.
    display: { size: 24, lineHeight: 31, letterSpacing: -0.4, weight: '700' as const },
    // Section heads.
    h1: { size: 22, lineHeight: 28, letterSpacing: -0.3, weight: '600' as const },
    // Card titles.
    h2: { size: 17, lineHeight: 22, letterSpacing: -0.2, weight: '600' as const },
    // Sub-card titles / list-row titles.
    h3: { size: 15, lineHeight: 20, letterSpacing: -0.1, weight: '600' as const },
    body: { size: 14, lineHeight: 20, letterSpacing: 0.0, weight: '400' as const },
    bodySm: { size: 12.5, lineHeight: 18, letterSpacing: 0.0, weight: '400' as const },
    label: { size: 11.5, lineHeight: 17, letterSpacing: 0.2, weight: '500' as const },
    caption: { size: 10.5, lineHeight: 15, letterSpacing: 0.2, weight: '500' as const },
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

// ON-SET radius language: 999 pills everywhere, 8 checkboxes, 12 small
// surfaces, 16 inputs/dialogs/CTA-48, 20 list cards/sheet tops, 22 hero cards.
export const radius = { xs: 8, sm: 12, md: 16, lg: 20, xl: 22, pill: 999 } as const;

// DEPRECATED — ON-SET is flat; blur survives only on the camera-recorder
// overlay pill, which owns its own constant. Zeroed so remaining BlurView
// call sites render as plain views until swept.
export const blur = { sm: 0, md: 0, lg: 0 } as const;

export const motion = {
  // `instant` is for press-feedback (press-in scale/opacity) where anything
  // slower reads as lag rather than response.
  duration: { instant: 80, fast: 120, base: 200, slow: 320 },
  easing: {
    standard: [0.2, 0, 0, 1] as const,
    emphasized: [0.3, 0, 0, 1] as const,
  },
} as const;
