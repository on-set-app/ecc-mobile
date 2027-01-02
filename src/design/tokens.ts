// =============================================================================
// ON-SET token system — the glass phase (2026-12).
// -----------------------------------------------------------------------------
// One set of tokens for the whole app, taken from the approved design: warm
// ivory grounds, ink text, one amber (a gradient fill on the primary button,
// a deep amber ink for text), the system's Liquid Glass on the chrome over
// the content (round buttons, the tab bar, the floating dock, sheets, the
// controls over a photo) with a solid fallback, and opaque content. DESIGN.md
// is the short, binding version.
//
// The token NAMES of the previous system were kept and given the new values,
// so there is one system, not two: `accent` is the gold fill, `accentText`
// the deep amber ink, `accentSoft` the amber selection fill. Rules:
//   1. Amber is a FILL. Text on it is `accentContrast` (dark ink). Amber as
//      text is `accentText`, never the raw fill.
//   2. Glass is for the chrome that floats over the content (round buttons,
//      the tab bar, the floating dock, sheets, the controls over a photo),
//      never for the content itself: cards, tiles, chips, fields and in-page
//      buttons are plain tones, always opaque. Every glass tone has a solid
//      twin (`glass.<tone>.solid`) for Reduce Transparency, Increase
//      Contrast, Android, older iOS and web, and a thin veil laid on the
//      glass that keeps its inks at a minimum contrast over a pure black or
//      a pure white backdrop even with the glass set to clear (iOS 26/27).
//      scripts/check-contrast.ts checks it that way.
// =============================================================================

export interface Duo {
  readonly light: string;
  readonly dark: string;
}

// Values that other tokens alias. Declared once so an alias follows a change
// to its source.
const BG: Duo = { light: '#F6F5F3', dark: '#151412' };
const SURFACE: Duo = { light: '#FFFFFF', dark: '#252422' };
const CHIP: Duo = { light: '#EEEDEA', dark: '#393631' };
const TEXT_PRIMARY: Duo = { light: '#151515', dark: '#F8F4ED' };
const TEXT_SECONDARY: Duo = { light: '#68635D', dark: '#C8C3BB' };
const LINE: Duo = { light: '#E5E2DC', dark: '#494640' };
const GOLD = '#DEA651';
const GOLD_INK: Duo = { light: '#875000', dark: '#FFCD82' };
const AMBER_SOFT: Duo = { light: '#F0E6D5', dark: '#4A3A1F' };
const GREEN: Duo = { light: '#126C50', dark: '#82E0B5' };
const GREEN_SOFT: Duo = { light: '#E6F2E9', dark: '#1D3A2E' };
const DANGER: Duo = { light: '#A12121', dark: '#FFBBB4' };
const INFO: Duo = { light: '#2357B8', dark: '#86B2F4' };
const INFO_SOFT: Duo = { light: '#E7EEFB', dark: '#16243C' };
const DARK_RIM = 'rgba(255, 255, 255, 0.13)';
const CONTROL_EDGE: Duo = { light: '#E0DBD1', dark: DARK_RIM };
const CHIP_EDGE: Duo = { light: 'rgba(255, 255, 255, 0.8)', dark: DARK_RIM };

/**
 * A plain tone: an opaque fill and its rim, in every material. The content
 * layer (cards, tiles, chips, fields, in-page buttons) is drawn in these.
 */
export interface PlainTone {
  /** The opaque fill. */
  readonly solid: Duo;
  /** The rim. */
  readonly edge: Duo;
}

/**
 * A glass tone, for chrome that floats over the content: the system's
 * regular Liquid Glass with a thin veil over it, and the solid twin where
 * glass is not drawn.
 */
export interface GlassToneSpec extends PlainTone {
  /**
   * The veil laid over the glass: [start, end], as rgba(), drawn as a
   * gradient from the top-start corner to the bottom-end one. Only as
   * opaque as the tone's inks need to hold their minimum contrast over a
   * pure black and a pure white backdrop with the glass fully clear.
   */
  readonly veil: readonly [Duo, Duo];
  /** A colour the glass itself is tinted with (the gold primary). */
  readonly tint?: Duo;
}

const material = {
  // ---------------------------------------------------------------------------
  // Plain tones: the content layer. Opaque everywhere, never glass.
  // ---------------------------------------------------------------------------
  /** Cards and tiles. */
  card: { solid: SURFACE, edge: { light: '#FFFFFF', dark: DARK_RIM } },
  /** Search, text fields and the segmented track. */
  control: { solid: SURFACE, edge: CONTROL_EDGE },
  /** Chips at rest. */
  chip: { solid: CHIP, edge: CHIP_EDGE },
  /** Selected chips and amber tags. Carries `accentText`. */
  chipAccent: { solid: AMBER_SOFT, edge: CHIP_EDGE },
  /** Green chips (Live, Verified). Carries `successInk`. */
  chipSuccess: { solid: GREEN_SOFT, edge: CHIP_EDGE },
  /** Secondary and outline buttons in the page, and the segment thumb. */
  button: { solid: { light: '#FFFFFF', dark: '#363532' }, edge: { light: '#DCD8D0', dark: '#595651' } },

  // ---------------------------------------------------------------------------
  // Glass tones: chrome over the content.
  // ---------------------------------------------------------------------------
  /** Round buttons (header, detail top bar, photo arrows) and the dock's round secondaries. Icons only. */
  roundButton: {
    solid: { light: '#FFFFFF', dark: '#363532' },
    edge: { light: '#DCD8D0', dark: '#595651' },
    veil: [
      { light: 'rgba(255, 255, 255, 0.41)', dark: 'rgba(54, 53, 50, 0.58)' },
      { light: 'rgba(250, 248, 244, 0.41)', dark: 'rgba(48, 47, 44, 0.56)' },
    ],
  },
  /** The tab bar and the floating dock. Tab labels on glass are `text.primary`. */
  bar: {
    solid: SURFACE,
    edge: { light: 'rgba(255, 255, 255, 0.88)', dark: DARK_RIM },
    veil: [
      { light: 'rgba(255, 255, 255, 0.51)', dark: 'rgba(53, 52, 49, 0.72)' },
      { light: 'rgba(250, 248, 244, 0.52)', dark: 'rgba(34, 33, 31, 0.66)' },
    ],
  },
  /**
   * Sheets. They carry secondary text, amber links and form fields, so their
   * veil stays close to opaque: the glass shows at the rim and the edges.
   */
  sheet: {
    solid: BG,
    edge: { light: '#FFFFFF', dark: DARK_RIM },
    veil: [
      { light: 'rgba(252, 250, 245, 0.91)', dark: 'rgba(53, 52, 49, 0.88)' },
      { light: 'rgba(244, 240, 233, 0.94)', dark: 'rgba(34, 33, 31, 0.88)' },
    ],
  },
  /**
   * A label or labelled button laid over a photo (OverlayChip, OverlayPill).
   * Text over any photo, so its veil stays near opaque.
   */
  overlay: {
    solid: { light: '#FFFFFF', dark: '#363532' },
    edge: { light: '#DCD8D0', dark: '#595651' },
    veil: [
      { light: 'rgba(255, 255, 255, 0.92)', dark: 'rgba(54, 53, 50, 0.94)' },
      { light: 'rgba(250, 248, 244, 0.9)', dark: 'rgba(48, 47, 44, 0.94)' },
    ],
  },
  // On a photo (Welcome). The same in every theme and carrying the light
  // `onMedia` inks; the material draws their glass dark in both themes.
  /** The frosted panel over a photo. Carries `onMedia.primary` and `onMedia.body`. */
  mediaPanel: {
    solid: { light: '#2C221C', dark: '#2C221C' },
    edge: { light: 'rgba(255, 255, 255, 0.33)', dark: 'rgba(255, 255, 255, 0.33)' },
    veil: [
      { light: 'rgba(74, 56, 48, 0.8)', dark: 'rgba(74, 56, 48, 0.8)' },
      { light: 'rgba(32, 24, 16, 0.74)', dark: 'rgba(32, 24, 16, 0.74)' },
    ],
  },
  /** A secondary button inside the media panel: clear glass with a light rim. */
  mediaButton: {
    solid: { light: '#3B302A', dark: '#3B302A' },
    edge: { light: 'rgba(255, 255, 255, 0.3)', dark: 'rgba(255, 255, 255, 0.3)' },
    veil: [
      { light: 'rgba(255, 255, 255, 0.12)', dark: 'rgba(255, 255, 255, 0.12)' },
      { light: 'rgba(255, 255, 255, 0)', dark: 'rgba(255, 255, 255, 0)' },
    ],
  },
  /** A small pill standing on the photo itself (Skip): smoked, so its label holds on any photo. */
  mediaPill: {
    solid: { light: '#2C221C', dark: '#2C221C' },
    edge: { light: 'rgba(255, 255, 255, 0.33)', dark: 'rgba(255, 255, 255, 0.33)' },
    veil: [
      { light: 'rgba(28, 22, 18, 0.62)', dark: 'rgba(28, 22, 18, 0.62)' },
      { light: 'rgba(28, 22, 18, 0.62)', dark: 'rgba(28, 22, 18, 0.62)' },
    ],
  },

  // ---------------------------------------------------------------------------
  // Tapped parts on the page. The gold primary and the toast are glass
  // wherever they sit (the veil alone on another glass surface); the page
  // controls (PAGE_CONTROL_TONES) are glass on the page itself and their
  // solid twin inside a card or a sheet (src/lib/material.ts). Each solid
  // twin is the plain fill the part had before.
  // ---------------------------------------------------------------------------
  /** The gold primary: gold-tinted glass with the dark `accentContrast` label.
   *  It can float over a photo (the dock), so its veil is held over pure black
   *  and white: 0.68 is the least that keeps the label at AA there. */
  goldButton: {
    solid: { light: '#E6A741', dark: '#E6A741' },
    edge: { light: 'rgba(255, 236, 196, 0.7)', dark: 'rgba(255, 236, 196, 0.55)' },
    tint: { light: 'rgba(230, 167, 65, 0.55)', dark: 'rgba(230, 167, 65, 0.55)' },
    veil: [
      { light: 'rgba(244, 196, 111, 0.68)', dark: 'rgba(244, 196, 111, 0.68)' },
      { light: 'rgba(239, 184, 91, 0.68)', dark: 'rgba(239, 184, 91, 0.68)' },
    ],
  },
  /** Secondary and outline buttons on the page: clear glass, ink label. */
  pageButton: {
    solid: { light: '#FFFFFF', dark: '#363532' },
    edge: { light: 'rgba(255, 255, 255, 0.8)', dark: 'rgba(255, 255, 255, 0.16)' },
    veil: [
      { light: 'rgba(255, 255, 255, 0.52)', dark: 'rgba(54, 53, 50, 0.73)' },
      { light: 'rgba(250, 248, 244, 0.52)', dark: 'rgba(48, 47, 44, 0.73)' },
    ],
  },
  /** A chip on the page at rest: a small glass capsule, ink label. */
  pageChip: {
    solid: CHIP,
    edge: CHIP_EDGE,
    veil: [
      { light: 'rgba(255, 255, 255, 0.52)', dark: 'rgba(57, 54, 49, 0.73)' },
      { light: 'rgba(250, 248, 244, 0.52)', dark: 'rgba(52, 50, 46, 0.73)' },
    ],
  },
  /** A chip on the page, on: glass tinted gold, the amber `accentText` label.
   *  A page control: its veil is held over the page it sits on (see below). */
  pageChipOn: {
    solid: AMBER_SOFT,
    edge: CHIP_EDGE,
    tint: { light: 'rgba(222, 166, 81, 0.35)', dark: 'rgba(222, 166, 81, 0.3)' },
    veil: [
      { light: 'rgba(255, 255, 255, 0.52)', dark: 'rgba(54, 53, 50, 0.73)' },
      { light: 'rgba(250, 248, 244, 0.52)', dark: 'rgba(48, 47, 44, 0.73)' },
    ],
  },
  /** The search field on the page: a glass capsule, as clear as a chip. A page
   *  control: its veil is held over the page it sits on (see below). */
  searchField: {
    solid: SURFACE,
    edge: CONTROL_EDGE,
    veil: [
      { light: 'rgba(255, 255, 255, 0.52)', dark: 'rgba(54, 53, 50, 0.73)' },
      { light: 'rgba(250, 248, 244, 0.52)', dark: 'rgba(48, 47, 44, 0.73)' },
    ],
  },
  /**
   * The chat composer: a glass capsule floating over the conversation, which
   * scrolls beneath it. It carries the typed text, the muted placeholder and
   * the quoted reply (secondary ink, an amber reply mark), over bubbles of
   * any colour, so its veil is held over pure black and white.
   */
  composer: {
    solid: SURFACE,
    edge: { light: 'rgba(255, 255, 255, 0.88)', dark: DARK_RIM },
    veil: [
      { light: 'rgba(255, 255, 255, 0.92)', dark: 'rgba(53, 52, 49, 0.88)' },
      { light: 'rgba(250, 248, 244, 0.92)', dark: 'rgba(48, 47, 44, 0.88)' },
    ],
  },
  /** A message with Undo: a glass capsule above the tab bar or the bottom bar. */
  toast: {
    solid: { light: '#FFFFFF', dark: '#363532' },
    edge: { light: '#DCD8D0', dark: '#595651' },
    veil: [
      { light: 'rgba(255, 255, 255, 0.58)', dark: 'rgba(54, 53, 50, 0.76)' },
      { light: 'rgba(250, 248, 244, 0.58)', dark: 'rgba(48, 47, 44, 0.76)' },
    ],
  },
} as const satisfies Record<string, PlainTone | GlassToneSpec>;

/** The tones drawn as glass where glass is allowed: chrome over the content. */
export const GLASS_TONES = [
  'roundButton',
  'bar',
  'sheet',
  'overlay',
  'mediaPanel',
  'mediaButton',
  'mediaPill',
  'goldButton',
  'pageButton',
  'pageChip',
  'pageChipOn',
  'searchField',
  'toast',
  'composer',
] as const;
export type GlassMaterialTone = (typeof GLASS_TONES)[number];

/** Whether a tone is glass (chrome), rather than a plain content tone. */
export function isGlassTone(tone: string): tone is GlassMaterialTone {
  return (GLASS_TONES as readonly string[]).includes(tone);
}

/**
 * The page controls: glass tones that are glass only where they sit on the
 * page or float, and their solid twin inside a card or a sheet (content).
 * Everything else that is glass stays glass wherever it sits.
 */
export const PAGE_CONTROL_TONES = ['pageButton', 'pageChip', 'pageChipOn', 'searchField'] as const;
export type PageControlTone = (typeof PAGE_CONTROL_TONES)[number];

/** Whether a glass tone is a page control (see PAGE_CONTROL_TONES). */
export function isPageControlTone(tone: string): tone is PageControlTone {
  return (PAGE_CONTROL_TONES as readonly string[]).includes(tone);
}

/** The glass tones drawn on a photo: fixed in both themes, light ink, dark glass. */
export const MEDIA_GLASS_TONES = ['mediaPanel', 'mediaButton', 'mediaPill'] as const;
export type MediaGlassTone = (typeof MEDIA_GLASS_TONES)[number];

/** Whether a glass tone sits on a photo (see MEDIA_GLASS_TONES). */
export function isMediaGlassTone(tone: string): tone is MediaGlassTone {
  return (MEDIA_GLASS_TONES as readonly string[]).includes(tone);
}

export const color = {
  // ==========================================================================
  // Grounds
  // ==========================================================================
  /** Page canvas behind every screen: warm ivory in light, warm charcoal in dark. */
  bg: BG,
  /** Opaque cards, inputs and list groups (the `card` material tone's fill). */
  surface: SURFACE,
  /** Third neutral: segment tracks, chips at rest, skeletons, disabled buttons. */
  chip: CHIP,
  /** Pressed state of rows and tiles. */
  pressedFill: { light: '#F0E8DB', dark: '#34322E' },
  /** Selected thumb of a segmented control on its track. */
  segmentThumb: { light: '#FFFFFF', dark: '#55524C' },
  /** The icon box at the start of a row: a warm tint carrying `accentText`. */
  iconBox: { light: '#F1EEE8', dark: '#393631' },

  // ==========================================================================
  // Text. The design draws one muted ink; `tertiary` is the same value, so a
  // placeholder or a disabled label never drops below AA.
  // ==========================================================================
  text: {
    primary: TEXT_PRIMARY,
    secondary: TEXT_SECONDARY,
    tertiary: TEXT_SECONDARY,
  },

  /** Hairlines between rows. */
  border: LINE,
  /** Outlines that identify a control (checkboxes, outlines under Increase Contrast). 3:1 on every ground. */
  borderControl: { light: '#8A867F', dark: '#8C8881' },
  /** Keyboard / Switch Control focus outline. */
  focusRing: GOLD_INK,

  // ==========================================================================
  // Amber
  // ==========================================================================
  /** The gold fill: the primary button's flat twin, progress, a selected switch. */
  accent: { light: GOLD, dark: GOLD },
  accentPressed: { light: '#C98F3C', dark: '#C98F3C' },
  /** The primary button's gradient, top to bottom, and its rim. */
  accentGradient: {
    start: { light: '#F4C46F', dark: '#F4C46F' },
    end: { light: '#E6A741', dark: '#E6A741' },
    edge: { light: '#D49736', dark: '#D49736' },
  },
  /** Text and icons on an amber fill. Always dark ink: white on amber fails. */
  accentContrast: { light: '#241A0B', dark: '#241A0B' },
  /** Selected chips, tinted buttons. Carries `accentText`. */
  accentSoft: AMBER_SOFT,
  /** Amber as text: links, text buttons, selected labels. */
  accentText: GOLD_INK,

  // ==========================================================================
  // Semantic
  // ==========================================================================
  /** Green marks for verified, live and booked. */
  success: GREEN,
  successSoft: GREEN_SOFT,
  successInk: GREEN,
  /** Waiting-on-someone marks. Always paired with a word. */
  warning: { light: '#8A5300', dark: '#E9B35B' },
  warningSoft: { light: '#FCF0DE', dark: '#33260F' },
  warningInk: { light: '#7A4900', dark: '#E9B35B' },
  /** Destructive actions and errors; the label of the soft danger button. */
  danger: DANGER,
  /** Text on a `danger` fill. */
  dangerContrast: { light: '#FFFFFF', dark: '#1A0605' },
  /** The danger button's fill. */
  dangerSoft: { light: '#FFEDEB', dark: '#492421' },
  /** Links inside running text only. Not a status colour. */
  info: INFO,
  infoSoft: INFO_SOFT,
  /** The verified tick beside a name. */
  verified: GREEN,

  // ==========================================================================
  // Project types: a muted tint with the icon in a darker tone of the same
  // hue (ProjectTypeTile). The type's name is always shown or spoken with it.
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
    active: TEXT_PRIMARY,
    completed: GREEN,
    disputed: DANGER,
    cancelled: TEXT_SECONDARY,
  },

  // ==========================================================================
  // Media: the same in every theme
  // ==========================================================================
  /** The tally light: the REC dot and an error toast's dot. Unread marks are gold (`unread`). */
  tally: '#E5484D',
  /** Unread marks (the inbox count pill, a notification's dot, the bell's dot): the gold pill with dark ink. */
  unread: '#EDB352',
  unreadInk: '#221700',
  /** The viewer's own chat bubbles: amber with dark ink, the same in both themes. */
  bubbleMine: '#F7DA9E',
  bubbleMineInk: '#30210C',
  /** A quoted reply inside a bubble: a faint grey wash that reads on either bubble. */
  bubbleQuote: 'rgba(136, 136, 136, 0.14)',
  slateInk: '#151515',
  slatePaper: '#F6F5F3',
  onMedia: {
    primary: '#FFFFFF',
    secondary: 'rgba(255, 255, 255, 0.86)',
    faint: 'rgba(255, 255, 255, 0.38)',
    /** Reading text on the media panel: a warm white. */
    body: 'rgba(243, 236, 224, 0.92)',
  },
  scrim: {
    soft: 'rgba(22, 21, 20, 0.32)',
    strong: 'rgba(22, 21, 20, 0.45)',
    /** Bottom stop under text on a photo, and pills over a camera frame. */
    overlay: 'rgba(22, 21, 20, 0.60)',
  },
  /** Dim behind a sheet or dialog. */
  scrimSheet: { light: 'rgba(22, 21, 20, 0.4)', dark: 'rgba(0, 0, 0, 0.5)' },

  // ==========================================================================
  // Materials. Each tone is one kind of surface; components name the tone
  // and never pick a fill themselves (components/ui/chrome-material.tsx).
  // Plain tones are opaque everywhere; glass tones are Liquid Glass with a
  // thin veil on iOS 26+ and their solid twin everywhere else.
  // ==========================================================================
  material,

  /**
   * The tab bar's sliding highlight. It rides on the bar, so its label is
   * contrast-checked over the bar's veil and its solid twin.
   */
  lens: {
    start: { light: 'rgba(255, 240, 214, 0.8)', dark: 'rgba(236, 200, 143, 1)' },
    end: { light: 'rgba(233, 195, 141, 0.53)', dark: 'rgba(236, 200, 143, 1)' },
    edge: { light: 'rgba(255, 255, 255, 0.9)', dark: 'rgba(255, 255, 255, 0.2)' },
    /** Solid twin: the amber selection fill (light) and the gold lens (dark). */
    solid: { light: '#F0E6D5', dark: '#ECC88F' },
    /** The selected tab's label and icon. */
    ink: { light: '#211D16', dark: '#241B12' },
  },

  /** The ripple that spreads from a touch on glass and on the amber primary. */
  ripple: { light: 'rgba(255, 255, 255, 0.4)', dark: 'rgba(255, 255, 255, 0.14)' },

  /**
   * The success moment (SuccessScreen): the ivory glass circle and its
   * check, the body ink, and the texture behind them.
   */
  successMoment: {
    /** The circle's radial fill, from the lit top-start to the rim; the same in both schemes. */
    circle: {
      light: 'rgba(255, 254, 249, 0.87)',
      middle: 'rgba(230, 210, 168, 0.49)',
      rim: 'rgba(216, 190, 167, 0.5)',
    },
    /** The circle's solid twin (Reduce Transparency, Increase Contrast). */
    circleSolid: { light: '#EFE3CC', dark: '#D9C7A6' },
    circleEdge: '#FFFFFF',
    /** The two halo rings around the circle, inner then outer. */
    halo: ['rgba(255, 255, 255, 0.27)', 'rgba(255, 255, 255, 0.145)'],
    /** The warm drop under the circle. */
    shadow: 'rgba(164, 122, 60, 0.25)',
    /** The drawn check: warm brown, or near-black on the ivory circle in dark. */
    check: { light: '#865825', dark: '#241B12' },
    /** The line under the title. */
    body: { light: '#655B4B', dark: '#FFFFFF' },
    /**
     * The lightest and darkest points of the texture behind the screen, over
     * every frame and the still (ivory in light; amber at 0.45 over the
     * canvas in dark). scripts/check-contrast.ts checks the text on both.
     */
    texture: {
      lightest: { light: '#FCF8ED', dark: '#5C5446' },
      darkest: { light: '#E5D3BB', dark: '#121110' },
    },
  },

  /** Shadow colours, from faint (cards) to strong (bars and sheets). */
  shadow: {
    sm: { light: 'rgba(70, 59, 37, 0.06)', dark: 'rgba(0, 0, 0, 0.30)' },
    md: { light: 'rgba(37, 29, 20, 0.10)', dark: 'rgba(0, 0, 0, 0.45)' },
    lg: { light: 'rgba(33, 27, 35, 0.16)', dark: 'rgba(0, 0, 0, 0.55)' },
  },
} as const;

/** Any material tone, plain or glass. */
export type MaterialTone = keyof typeof material;

// =============================================================================
// Typography
// -----------------------------------------------------------------------------
// Inter for Latin script and digits, IBM Plex Sans Arabic for Arabic, on iOS
// and Android alike. In Arabic, a Latin word or a number inside a sentence is
// set in Inter by the Text component (src/lib/script-runs.ts splits the
// runs), so digits look the same in both languages.
//
// Line heights. Inter's line box (hhea) is 1.21 em; the design sets headings
// tighter, which Inter's caps and descenders survive. Plex Sans Arabic's line
// box is 1.5 em (ascender 1.085, descender 0.415) and its stacked marks reach
// 1.73 em, so every Arabic line height is at least 1.5 × size and reading
// text gets more; src/design/type-ramp.test.ts holds the rule.
// =============================================================================

export type FontWeight = '400' | '500' | '600' | '700';
export type FontLocale = 'en' | 'ar';

const LATIN_FACES: Record<FontWeight, string> = {
  '400': 'Inter_400Regular',
  '500': 'Inter_500Medium',
  '600': 'Inter_600SemiBold',
  '700': 'Inter_700Bold',
};

const ARABIC_FACES: Record<FontWeight, string> = {
  '400': 'IBMPlexSansArabic_400Regular',
  '500': 'IBMPlexSansArabic_500Medium',
  '600': 'IBMPlexSansArabic_600SemiBold',
  '700': 'IBMPlexSansArabic_700Bold',
};

/** Plex Sans Arabic's line box in em (hhea ascender + descender). */
export const ARABIC_LINE_BOX_EM = 1.5;

/** The Inter face for a weight: Latin script and digits, in both languages. */
export function latinFontFamily(weight: FontWeight = '400'): string {
  return LATIN_FACES[weight];
}

/**
 * The face for a locale and weight: Inter in English, Plex Sans Arabic in
 * Arabic. Each weight is its own asset, so callers set `fontFamily` only
 * (never `fontWeight`, which makes iOS synthesise bold on a bold face).
 */
export function fontFamilyFor(locale: FontLocale, weight: FontWeight = '400'): string {
  return locale === 'en' ? LATIN_FACES[weight] : ARABIC_FACES[weight];
}

export interface TypeStyle {
  readonly size: number;
  readonly lineHeight: number;
  /** Arabic line height at the same size (taller for dots and marks). */
  readonly arLineHeight: number;
  /** Latin tracking. Arabic is never tracked: it breaks the joins. */
  readonly letterSpacing: number;
  readonly weight: FontWeight;
}

const style = (
  size: number,
  lineHeight: number,
  arLineHeight: number,
  weight: FontWeight,
  letterSpacing = 0,
): TypeStyle => ({ size, lineHeight, arLineHeight, letterSpacing, weight });

// The design's ramp, on its 390 pt frame. Sizes scale with Dynamic Type.
const ramp = {
  /** Welcome and success moments only. One per screen. */
  hero: style(40, 49, 60, '700', -1.9),
  /** Tab-root titles in the screen header. */
  largeTitle: style(33, 40, 50, '700', -1.3),
  /** Success and confirmation titles. */
  title1: style(28, 34, 42, '700', -1),
  /** Section heads. */
  title2: style(22, 27, 34, '700', -0.65),
  /** Pushed-screen titles in the compact header. */
  title3: style(21, 26, 32, '700', -0.5),
  /** Card titles: roles, projects, people. */
  headline: style(16, 21, 26, '700', -0.15),
  /** Row titles. */
  rowTitle: style(15, 19, 24, '700'),
  /** Reading text: briefs, bios, messages. */
  body: style(15, 22, 26, '400'),
  /** Running UI text and text people type. */
  callout: style(14, 21, 24, '400'),
  /** Buttons. */
  label: style(15, 20, 24, '700'),
  /** Secondary row text and fact rows. */
  subhead: style(13, 18, 22, '400'),
  /** Metadata, field hints, timestamps. */
  footnote: style(12, 17, 20, '400'),
  /** Fees, counts and dates that line up (tabular figures). */
  figure: style(15, 20, 24, '600'),
  /** Chips, tags, segment labels. */
  caption: style(12, 16, 19, '600'),
  /** Tab bar labels. */
  tabLabel: style(11, 14, 17, '500', -0.1),
  /** Booking references and codes: Latin and digits, tabular. */
  slate: style(13, 16, 20, '600', 0.5),
} as const satisfies Record<string, TypeStyle>;

export const typography = { scale: ramp } as const;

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

// Soft, generous corners; pills for chips, buttons and the tab bar.
export const radius = {
  /** Checkboxes, tiny thumbnails. */
  xs: 6,
  /** Tags. */
  sm: 8,
  /** The icon box at the start of a row. */
  icon: 13,
  /** Media inside a tile. */
  media: 14,
  /** Text fields, notices, photos and media in a card. */
  md: 16,
  /** The search field. */
  search: 18,
  /** Tiles. */
  tile: 20,
  /** The segmented track; its thumb sits 4 inside it. */
  segment: 22,
  /** Cards and list groups. */
  lg: 23,
  /** Buttons: a pill at their 50 pt height. */
  button: 25,
  /** Hero photos. */
  hero: 25,
  /** Large marks (the producer's logo). */
  xl: 30,
  /** Sheets: floating, all four corners, near-concentric with the screen's own. */
  sheet: 38,
  /** The frosted panel over a photo (Welcome). */
  panel: 32,
  /** The tab bar and the floating dock. */
  bar: 35,
  pill: 999,
} as const;

/** Control sizes (visual height; the hit area always reaches MIN_TOUCH_TARGET). */
export const size = {
  /** Small buttons, chips, segments. */
  controlSm: 40,
  /** Buttons, text fields, select, search. */
  control: 50,
  /** The one large action at the bottom of a flow. */
  controlLg: 53,
  /** A navigable list row (icon box or avatar, title, subtitle). */
  row: 63,
  /** A label / value fact row. */
  factRow: 44,
  /** The least height of a multi-line text field (a note to a producer). */
  textArea: 112,
  /** The icon box at the start of a row. */
  iconBox: 41,
  icon: 20,
  iconLg: 24,
  /** Hairline width on native (rendered as the device hairline). */
  hairline: 1,
  /** Outline of solid chrome under Increase Contrast: a full point, not a hairline. */
  outlineStrong: 1,
} as const;

/**
 * Shadows, by what casts them: the theme's `shadow.<color>`, a blur radius
 * and an offset; Android elevation casts from the view's own fill.
 */
export const shadows = {
  /** Cards and tiles: a faint lift. */
  card: { color: 'sm', radius: 4, offset: { width: 0, height: 2 }, elevation: 1 },
  /** Buttons, round buttons, toasts. */
  float: { color: 'md', radius: 12, offset: { width: 0, height: 6 }, elevation: 4 },
  /** The tab bar and the floating dock. */
  bar: { color: 'lg', radius: 15, offset: { width: 0, height: 10 }, elevation: 8 },
  /** Sheets, floating off the screen's edges. */
  sheet: { color: 'lg', radius: 25, offset: { width: 0, height: 4 }, elevation: 16 },
} as const satisfies Record<
  string,
  {
    color: keyof typeof color.shadow;
    radius: number;
    offset: { width: number; height: number };
    elevation: number;
  }
>;

export type ShadowName = keyof typeof shadows;

export const motion = {
  // `instant` is for press feedback, where anything slower reads as lag.
  duration: {
    instant: 80,
    fast: 180,
    base: 240,
    /** The screen enter animation. */
    slow: 380,
    /** The lens sliding between tabs. */
    lens: 440,
    /** A ripple spreading from the touch. */
    ripple: 650,
    /** One leg of the moving background's drift. */
    drift: 13000,
    skeletonDelay: 300,
  },
  easing: {
    standard: [0.2, 0, 0, 1] as const,
    emphasized: [0.16, 1, 0.3, 1] as const,
    /** The screen enter animation. */
    enter: [0.17, 0.8, 0.22, 1] as const,
    /** The glass spring: a small overshoot (the lens). */
    spring: [0.2, 0.9, 0.22, 1.15] as const,
  },
  /** Where the screen enter animation starts: a short rise and a hair of scale. */
  enter: { translateY: 12, scale: 0.988 },
  /** Press feedback: the scale while held. */
  pressScale: 0.975,
  /** The moving background's drift: scale range and rise. */
  drift: { fromScale: 1.01, toScale: 1.09, rise: 7 },
} as const;

/**
 * Minimum hit area of anything tappable: 48 clears HIG 44 pt and Material
 * 48 dp with one number. A smaller visual gets its own box padded up to this,
 * never `hitSlop` alone, which react-native-web ignores.
 */
export const MIN_TOUCH_TARGET = 48;
