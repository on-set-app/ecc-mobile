import {
  ARABIC_LINE_BOX_EM,
  fontFamilyFor,
  latinFontFamily,
  typography,
  type FontWeight,
} from './tokens';

// =============================================================================
// The type ramp keeps Arabic marks inside their line (DESIGN.md, Type).
// Plex Sans Arabic's line box is 1.5 em; a line shorter than that clips the
// dots and marks above and below the letters, so every style's Arabic line
// height is at least 1.5 × its size, and never shorter than the Latin line.
// =============================================================================

/** Inter's line box in em (hhea ascender + descender), measured from the font. */
const INTER_LINE_BOX_EM = 1.21;

const styles = Object.entries(typography.scale);
const WEIGHTS: FontWeight[] = ['400', '500', '600', '700'];

describe('type ramp', () => {
  test.each(styles)('%s: the Arabic line holds the Plex Sans Arabic line box', (_name, spec) => {
    expect(spec.arLineHeight).toBeGreaterThanOrEqual(Math.ceil(spec.size * ARABIC_LINE_BOX_EM));
    expect(spec.arLineHeight).toBeGreaterThanOrEqual(spec.lineHeight);
  });

  test.each(styles)('%s: the Latin line holds Inter’s line box', (_name, spec) => {
    expect(spec.lineHeight).toBeGreaterThanOrEqual(Math.ceil(spec.size * INTER_LINE_BOX_EM));
  });

  test('English is Inter and Arabic is Plex Sans Arabic, in every weight', () => {
    for (const weight of WEIGHTS) {
      expect(fontFamilyFor('en', weight)).toBe(latinFontFamily(weight));
      expect(fontFamilyFor('en', weight)).toMatch(/^Inter_/);
      expect(fontFamilyFor('ar', weight)).toMatch(/^IBMPlexSansArabic_/);
    }
  });
});
