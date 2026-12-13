import { color } from './tokens';
import { INTRO_SCRIM, contrastOverScrim, introScrimColor } from './intro-scrim';

// The photos are arbitrary pixels, so the promise is made against the worst
// case: pure white under the scrim.
const WHITE = '#FFFFFF';

describe('intro scrim', () => {
  it('fades in from nothing, so the photo has no hard edge', () => {
    expect(INTRO_SCRIM.fadeFromOpacity).toBe(0);
  });

  it('keeps the amber headline at AA for normal text on any photo', () => {
    const ratio = contrastOverScrim(color.accentText.dark, WHITE, INTRO_SCRIM.panelOpacity);
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the white subline at AA on any photo', () => {
    const ratio = contrastOverScrim(color.onMedia.primary, WHITE, INTRO_SCRIM.panelOpacity);
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps white labels on the top pill at AA on any photo', () => {
    const ratio = contrastOverScrim(color.onMedia.primary, WHITE, INTRO_SCRIM.pillOpacity);
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });

  it('is plain contrast when the scrim is opaque', () => {
    expect(contrastOverScrim('#FFFFFF', '#FFFFFF', 1)).toBeGreaterThan(18);
    expect(contrastOverScrim('#FFFFFF', '#FFFFFF', 0)).toBeCloseTo(1, 5);
  });

  it('paints the panel as the scrim ink at the panel opacity', () => {
    expect(INTRO_SCRIM.ink).toBe(color.slateInk);
    expect(introScrimColor(INTRO_SCRIM.panelOpacity)).toBe('rgba(18, 18, 18, 0.8)');
  });
});
