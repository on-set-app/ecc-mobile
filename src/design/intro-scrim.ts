// =============================================================================
// Welcome's photo slides — the layers between the photo and the panel.
// -----------------------------------------------------------------------------
// The same in light and dark (the slides are a photo, not a themed screen):
//   ground  a warm near-black with the amber glow texture on it;
//   photo   the top 78% of the screen, at 92%, fading out from 55% to 98% of
//           its height so the ground shows through below it;
//   glow    the amber texture again over the photo, screen-blended at 28%;
//   scrim   a dark warm gradient: a little under the status bar and the top
//           row, clear through the face, deepening under the panel.
// None of it carries text: the panel's own veil holds the text's contrast
// over any photo (tokens `glass.mediaPanel`, scripts/check-contrast.ts).
// =============================================================================

export interface ScrimStop {
  /** 0 at the top of the screen, 1 at the bottom. */
  offset: number;
  color: string;
}

export const WELCOME_MEDIA = {
  ground: '#1B1815',
  photo: {
    /** Share of the screen height the photo box takes, from the top. */
    heightRatio: 0.78,
    opacity: 0.92,
    /** Where, in the photo box, the fade out starts and where it is clear. */
    fadeFrom: 0.55,
    fadeTo: 0.98,
  },
  glowOpacity: 0.28,
  scrim: [
    { offset: 0, color: 'rgba(18, 13, 11, 0.33)' },
    { offset: 0.25, color: 'rgba(18, 13, 11, 0)' },
    { offset: 0.43, color: 'rgba(21, 16, 12, 0)' },
    { offset: 0.72, color: 'rgba(21, 16, 12, 0.69)' },
    { offset: 1, color: 'rgba(21, 17, 13, 0.8)' },
  ] as const satisfies readonly ScrimStop[],
  /** The wordmark's full stop. Decorative: the wordmark is a logo. */
  wordmarkStop: '#F0C779',
  dots: {
    size: 7,
    activeWidth: 26,
    gap: 6,
    active: '#F2CB88',
    inactive: 'rgba(255, 255, 255, 0.31)',
  },
  /** Below this window height the title and the panel's padding step down. */
  compactHeight: 690,
} as const;
