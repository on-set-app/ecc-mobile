// =============================================================================
// ON-SET 2 "Call Sheet" token system
// -----------------------------------------------------------------------------
// Source of truth: the ON-SET design system (tokens.json, generated from
// onset-ds2/src/tokens.mjs) and ecc-mobile/DESIGN.md. Paper and ink grounds so
// skin tones in headshots read true, one Slate Amber accent taken from the
// logo's hyphen, ink for selection, green only for verified and confirmed,
// tally red only for recording and unread badges.
//
// Migration (2026-11, v1 → v2): v1 was violet + white-on-accent + Cairo. Token
// NAMES were kept so every consumer keeps compiling; values are v2 and the new
// roles v2 needs were added. Two rules changed meaning and are load-bearing:
//   1. Amber is a FILL. Text and icons on an amber fill are ink
//      (`accentContrast`). Amber used as TEXT must be `accentText`, which holds
//      4.5:1 on bg, surface, chip and accentSoft; raw `accent` as text fails.
//   2. Light-mode cards are flat. Separation comes from the white surface on
//      the paper canvas; shadows are for floating chrome only.
// Every pair a usage note promises is checked by scripts/check-contrast.ts.
// =============================================================================

// Values that other tokens alias. Declared once so an alias follows a change
// to its source (the project-type groups below reuse chip, text.primary,
// info and infoSoft rather than copying their hexes).
const CHIP = { light: '#EEEDEA', dark: '#232326' } as const;
const TEXT_PRIMARY = { light: '#121212', dark: '#F2F1EE' } as const;
const INFO = { light: '#2357B8', dark: '#86B2F4' } as const;
const INFO_SOFT = { light: '#E7EEFB', dark: '#16243C' } as const;

export const color = {
  // ==========================================================================
  // Grounds
  // ==========================================================================
  /** Page canvas behind every screen: paper in light, booth charcoal in dark. */
  bg: { light: '#F6F5F3', dark: '#0C0C0D' },
  /** Cards, inputs, sheets and list groups, set on `bg`. */
  surface: { light: '#FFFFFF', dark: '#18181A' },
  /** Third neutral: segment tracks, chips at rest, icon tiles, disabled buttons, skeletons. */
  chip: CHIP,
  /** Pressed state of full-width rows on `surface`. */
  pressedFill: { light: '#ECEBE7', dark: '#26262A' },
  /** Selected thumb of a segmented control on its chip track (iOS lifts it lighter in dark). */
  segmentThumb: { light: '#FFFFFF', dark: '#4A4A4F' },

  // ==========================================================================
  // Text
  // ==========================================================================
  text: {
    primary: TEXT_PRIMARY,
    secondary: { light: '#5A5650', dark: '#A9A6A0' },
    tertiary: { light: '#66625B', dark: '#8F8C86' },
  },

  /** Decorative hairlines between rows. Too faint to mark a control. */
  border: { light: '#E4E2DE', dark: '#2B2B2F' },
  /** Outlines that identify a control (text fields, unselected checkboxes). 3:1 on every ground. */
  borderControl: { light: '#8A867F', dark: '#7A7873' },
  /** Keyboard / Switch Control focus outline. */
  focusRing: { light: '#8A5600', dark: '#F0B23E' },

  // ==========================================================================
  // The one accent
  // ==========================================================================
  /** Slate Amber. Fill of the one primary button, selected segment, current step, Booked moment. */
  accent: { light: '#E8A33D', dark: '#F0B23E' },
  accentPressed: { light: '#D18E28', dark: '#D99C2B' },
  /** Text and icons on an `accent` fill. Always ink: white on amber fails. */
  accentContrast: { light: '#121212', dark: '#121212' },
  /** Tinted fill for selected chips, count badges, tinted buttons. Carries `accentText`. */
  accentSoft: { light: '#FBEFD9', dark: '#33270F' },
  /** Amber as text: links, selected labels, the Shortlisted word. */
  accentText: { light: '#8A5600', dark: '#F0B23E' },

  // ==========================================================================
  // Semantic
  // ==========================================================================
  /** Green marks for verified and booked only. For text use `successInk`. */
  success: { light: '#12845A', dark: '#34C38A' },
  successSoft: { light: '#E2F5EC', dark: '#10302A' },
  successInk: { light: '#0D6E4B', dark: '#34C38A' },
  /** Waiting-on-someone marks. Always paired with a word. */
  warning: { light: '#8A5300', dark: '#E9B35B' },
  warningSoft: { light: '#FCF0DE', dark: '#33260F' },
  warningInk: { light: '#7A4900', dark: '#E9B35B' },
  /** Destructive actions and errors. */
  danger: { light: '#C2362F', dark: '#F2706A' },
  /** Text on a `danger` fill (dark ink in dark mode because the fill lightens). */
  dangerContrast: { light: '#FFFFFF', dark: '#1A0605' },
  dangerSoft: { light: '#FBE9E7', dark: '#381A19' },
  /**
   * The only blue: links inside running text. Not a status colour (DESIGN.md
   * noise budget allows three status tones: neutral, accent text, green).
   */
  info: INFO,
  infoSoft: INFO_SOFT,
  /** The verified tick beside a name. Green means checked by ON-SET. */
  verified: { light: '#0D6E4B', dark: '#34C38A' },
  /** @deprecated v2 removed the minor flag colour; kept as warning ink for old call sites. */
  minor: { light: '#7A4900', dark: '#E9B35B' },
  /** @deprecated v1 seasonal highlight; rides accent text in v2. */
  seasonHighlight: { light: '#8A5600', dark: '#F0B23E' },

  // ==========================================================================
  // Project types (round 4). Roles and projects carry no photo or video, so a
  // project shows its type group as a muted tint with the icon in a darker
  // tone of the same hue (ProjectTypeTile). Four groups cover the eight
  // project types (src/design/project-type.ts). Mirrors the design system's
  // `type-drama-*`, `type-advertising-*`, `type-online-*` and
  // `type-music-live-*` (`-tint` / `-icon`). Drama and Advertising alias
  // existing tokens; teal and plum exist only here. The design system also
  // defines high-contrast values for teal and plum; the app has no
  // high-contrast theme, so only light and dark are mirrored. Amber stays
  // for actions only. The type's name is always shown or spoken with it.
  // ==========================================================================
  projectType: {
    drama: { tint: CHIP, icon: TEXT_PRIMARY },
    advertising: { tint: INFO_SOFT, icon: INFO },
    online: {
      tint: { light: '#E3F1F3', dark: '#10292D' },
      icon: { light: '#1E6670', dark: '#6CC4CF' },
    },
    musicLive: {
      tint: { light: '#F3EAF2', dark: '#2E1A2C' },
      icon: { light: '#7A3B72', dark: '#D69CCB' },
    },
  },

  // Booking lifecycle (calendar dots and timeline marks).
  booking: {
    pending: { light: '#7A4900', dark: '#E9B35B' },
    active: { light: '#121212', dark: '#F2F1EE' },
    completed: { light: '#0D6E4B', dark: '#34C38A' },
    disputed: { light: '#C2362F', dark: '#F2706A' },
    cancelled: { light: '#5A5650', dark: '#A9A6A0' },
  },

  // ==========================================================================
  // Slate and media: the same in every theme
  // ==========================================================================
  /** The tally light: REC dot, record button, unread badges. */
  tally: '#E5484D',
  /** @deprecated use `tally`. */
  recording: '#E5484D',
  slateInk: '#121212',
  slatePaper: '#F6F5F3',
  onMedia: {
    primary: '#FFFFFF',
    secondary: 'rgba(255, 255, 255, 0.86)',
    faint: 'rgba(255, 255, 255, 0.38)',
  },
  scrim: {
    /** Dim behind a sheet or dialog (light value; dark uses scrimSheet.dark). */
    soft: 'rgba(12, 12, 13, 0.32)',
    strong: 'rgba(12, 12, 13, 0.45)',
    /** Bottom stop under text on a photo, and pills over a camera frame. */
    overlay: 'rgba(12, 12, 13, 0.60)',
  },
  scrimSheet: { light: 'rgba(12, 12, 13, 0.32)', dark: 'rgba(0, 0, 0, 0.5)' },

  // ==========================================================================
  // Floating glass (chrome only). iOS 27 lets people set glass from clear to
  // tinted, so a label on glass never leans on the glass: a translucent veil
  // of the solid twin sits between the glass and the label, enough for AA
  // over a pure black or white photo with the glass fully clear (checked
  // that way by scripts/check-contrast.ts).
  // ==========================================================================
  /** Veil under ink labels and icons on neutral glass (round buttons, overlays, the bar). */
  chromeVeil: { light: 'rgba(255, 255, 255, 0.6)', dark: 'rgba(24, 24, 26, 0.7)' },
  /** Veil under the ink label of the amber-tinted primary. */
  chromeVeilAccent: { light: 'rgba(232, 163, 61, 0.8)', dark: 'rgba(240, 178, 62, 0.8)' },

  // ==========================================================================
  // Shadows: floating chrome only (tab bar, toast, floating buttons, sheets).
  // ==========================================================================
  shadow: {
    sm: { light: 'rgba(18, 18, 18, 0.06)', dark: 'rgba(0, 0, 0, 0.40)' },
    md: { light: 'rgba(18, 18, 18, 0.08)', dark: 'rgba(0, 0, 0, 0.50)' },
    lg: { light: 'rgba(18, 18, 18, 0.14)', dark: 'rgba(0, 0, 0, 0.60)' },
  },
} as const;

// =============================================================================
// Typography
// -----------------------------------------------------------------------------
// IBM Plex in both scripts at the iOS text-style sizes (Plex has the same
// x-height as SF, measured). Arabic uses the SAME sizes with taller lines:
// Plex Sans Arabic letters stand ~30% taller than Latin lowercase at equal
// size, so a size bump reads oversized.
//
// Families by role and locale:
//   sans     — Plex Sans (en) / Plex Sans Arabic (ar, which also carries Latin)
//   display  — Plex Sans Condensed (en) / Plex Sans Arabic Bold (ar); one line per screen
//   mono     — Plex Mono; slate data only (scene, take, timecode, reference). Never Arabic words.
// =============================================================================

export type FontWeight = '400' | '500' | '600' | '700';
export type FontRole = 'sans' | 'display' | 'mono';
export type FontLocale = 'en' | 'ar';

const FONT_ASSETS: Record<FontLocale, Record<FontRole, Record<FontWeight, string>>> = {
  en: {
    sans: {
      '400': 'IBMPlexSans_400Regular',
      '500': 'IBMPlexSans_500Medium',
      '600': 'IBMPlexSans_600SemiBold',
      '700': 'IBMPlexSans_700Bold',
    },
    display: {
      // Display is set heavy; lighter requests resolve to the lightest loaded face.
      '400': 'IBMPlexSansCondensed_600SemiBold',
      '500': 'IBMPlexSansCondensed_600SemiBold',
      '600': 'IBMPlexSansCondensed_600SemiBold',
      '700': 'IBMPlexSansCondensed_700Bold',
    },
    mono: {
      // Only Medium and SemiBold are loaded (app/_layout.tsx).
      '400': 'IBMPlexMono_500Medium',
      '500': 'IBMPlexMono_500Medium',
      '600': 'IBMPlexMono_600SemiBold',
      '700': 'IBMPlexMono_600SemiBold',
    },
  },
  ar: {
    sans: {
      '400': 'IBMPlexSansArabic_400Regular',
      '500': 'IBMPlexSansArabic_500Medium',
      '600': 'IBMPlexSansArabic_600SemiBold',
      '700': 'IBMPlexSansArabic_700Bold',
    },
    display: {
      '400': 'IBMPlexSansArabic_400Regular',
      '500': 'IBMPlexSansArabic_500Medium',
      '600': 'IBMPlexSansArabic_600SemiBold',
      '700': 'IBMPlexSansArabic_700Bold',
    },
    // Slate data is Latin and digits; mono stays Plex Mono in both locales.
    mono: {
      // Only Medium and SemiBold are loaded (app/_layout.tsx).
      '400': 'IBMPlexMono_500Medium',
      '500': 'IBMPlexMono_500Medium',
      '600': 'IBMPlexMono_600SemiBold',
      '700': 'IBMPlexMono_600SemiBold',
    },
  },
};

/**
 * The exact font asset for a role, weight and locale. Each weight is its own
 * asset, so callers set `fontFamily` only (never `fontWeight`, which makes iOS
 * synthesise bold on an already-bold face).
 */
export function fontFamilyFor(
  locale: FontLocale,
  weight: FontWeight = '400',
  role: FontRole = 'sans',
): string {
  return FONT_ASSETS[locale][role][weight];
}

interface TypeStyle {
  size: number;
  lineHeight: number;
  /** Arabic line height at the same size (taller for dots and marks). */
  arLineHeight: number;
  letterSpacing: number;
  weight: FontWeight;
  role: FontRole;
}

const style = (
  size: number,
  lineHeight: number,
  arLineHeight: number,
  weight: FontWeight,
  role: FontRole = 'sans',
  letterSpacing = 0,
): TypeStyle => ({ size, lineHeight, arLineHeight, letterSpacing, weight, role });

// The v2 ramp (iOS text styles). Use these names in new and migrated code.
const ramp = {
  /** Hero moments only (role hero, booked, onboarding). One per screen. */
  hero: style(44, 48, 56, '700', 'display'),
  /** Tab-root titles. iOS Large Title. */
  largeTitle: style(34, 40, 48, '700', 'sans', 0.2),
  /** Screen titles inside flows. iOS Title 1. */
  title1: style(28, 34, 40, '700'),
  /** Sheet titles and section heads. iOS Title 2. */
  title2: style(22, 28, 34, '700'),
  /** Card titles: roles, projects, people. iOS Title 3. */
  title3: style(20, 26, 30, '600'),
  /** Nav bar titles, card titles. iOS Headline. */
  headline: style(17, 22, 26, '600'),
  /** List row titles (Plex Medium reads like SF Semibold). */
  rowTitle: style(17, 22, 26, '500'),
  /** Reading text: role briefs, sides, bios, messages. iOS Body. */
  body: style(17, 26, 28, '400'),
  /** Running UI text and text people type. iOS Callout. */
  callout: style(16, 22, 26, '400'),
  /** Buttons, tabs, chips, segment labels, text buttons. iOS Subheadline semibold. */
  label: style(15, 20, 22, '600'),
  /** Secondary row text. iOS Subheadline. */
  subhead: style(15, 20, 24, '400'),
  /** Metadata, field hints, timestamps. iOS Footnote. */
  footnote: style(13, 18, 22, '400'),
  /** Fees, counts and dates that line up (tabular figures). */
  figure: style(15, 20, 24, '500'),
  /** Badges, tags and tab labels only, never sentences. iOS Caption 1. */
  caption: style(12, 16, 18, '500'),
  /** Slate data: scene, take, timecode, booking reference. Uppercase Latin. */
  slate: style(13, 16, 18, '500', 'mono', 0.5),
} as const;

// v1 names, kept so screens compile while they are migrated. Each maps to the
// nearest v2 style; new code must not use them.
const legacy = {
  /** @deprecated use `title1`. */
  displayLg: ramp.title1,
  /** @deprecated use `title2`. */
  display: ramp.title2,
  /** @deprecated use `title2`. */
  h1: ramp.title2,
  /** @deprecated use `headline`. */
  h2: ramp.headline,
  /** @deprecated use `rowTitle` (or `headline` for a card title). */
  h3: ramp.rowTitle,
  /** @deprecated use `subhead` (secondary text) or `footnote` (metadata). */
  bodySm: ramp.subhead,
} as const;

export const typography = {
  scale: { ...ramp, ...legacy },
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
  14: 56,
  16: 64,
} as const;

// Concentric corners (inner = outer − padding): fields and media 12, buttons
// 14, cards and list groups 16, sheets 24, pills for chips, segments, avatars.
export const radius = {
  /** Checkboxes, tiny thumbnails. */
  xs: 6,
  /** Tags and the slate card. */
  sm: 8,
  /** Text fields, media inside a card, list thumbnails. */
  md: 12,
  /** In-content buttons. */
  button: 14,
  /** Cards and list groups. */
  lg: 16,
  /** Sheets and dialogs drawn by the app. */
  xl: 24,
  /** The talent profile's hero photo pager (ProfileOverview board). */
  hero: 28,
  pill: 999,
} as const;

/** Control sizes (visual height; hit area always reaches MIN_TOUCH_TARGET). */
export const size = {
  /** Small buttons, chips, segments. */
  controlSm: 36,
  /** Buttons, text fields, select, search. */
  control: 50,
  /** The one large action at the bottom of a flow. */
  controlLg: 52,
  /** Minimum one-line list row. */
  row: 52,
  icon: 20,
  iconLg: 24,
  /** Hairline width on native (0.5 pt rendered as the device hairline). */
  hairline: 1,
  /** Outline of solid floating chrome under Increase Contrast: a full point, not a hairline. */
  outlineStrong: 1,
} as const;

export const motion = {
  // `instant` is for press feedback, where anything slower reads as lag.
  duration: { instant: 80, fast: 150, base: 220, slow: 360, skeletonDelay: 300 },
  easing: {
    standard: [0.2, 0, 0, 1] as const,
    emphasized: [0.16, 1, 0.3, 1] as const,
  },
} as const;

/**
 * The lift of floating chrome drawn solid: the tab bar capsule, the toast, and
 * the round buttons, floating action bar and photo overlays when they are not
 * on glass. Colour `shadow.md` (theme); never on content.
 */
export const shadowFloat = {
  radius: 16,
  offset: { width: 0, height: 4 },
  /** Android elevation: casts from the view's own fill and outline. */
  elevation: 4,
} as const;

/**
 * Minimum hit area of anything tappable: 48 clears HIG 44 pt and Material
 * 48 dp with one number. A smaller visual gets its own box padded up to this,
 * never `hitSlop` alone, which react-native-web ignores.
 */
export const MIN_TOUCH_TARGET = 48;
