import { pageArtwork } from './page-artwork.generated';

// Between takes palette (light + dark) without the booking-only green.
const PALETTE = new Set([
  '#242321', '#FBFAF7', '#E5E1D9', '#8A857C', '#EAE6DF', '#E8A33D',
  '#E8E4DB', '#242426', '#454448', '#A9A69F', '#F0B23E',
]);

const kinds = Object.keys(pageArtwork) as (keyof typeof pageArtwork)[];

describe('page artwork', () => {
  it('has a light and a dark 256-unit square for every kind', () => {
    expect(kinds.length).toBeGreaterThan(0);
    for (const kind of kinds) {
      for (const scheme of ['light', 'dark'] as const) {
        expect(pageArtwork[kind][scheme]).toMatch(/^<svg [^>]*viewBox="0 0 256 256"/);
      }
    }
  });

  it('uses only Between takes palette colours, never the booking green', () => {
    for (const kind of kinds) {
      for (const svg of Object.values(pageArtwork[kind])) {
        const colours = svg.match(/#[0-9A-Fa-f]{6}/g) ?? [];
        expect(colours.filter((c) => !PALETTE.has(c.toUpperCase()))).toEqual([]);
      }
    }
  });

  it('carries no text, raster images or mirroring transforms', () => {
    for (const kind of kinds) {
      for (const svg of Object.values(pageArtwork[kind])) {
        expect(svg).not.toMatch(/<(text|image|title)\b/);
        expect(svg).not.toMatch(/scale\(\s*-1/);
      }
    }
  });
});
