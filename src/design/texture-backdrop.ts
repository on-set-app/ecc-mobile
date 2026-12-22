// =============================================================================
// The texture behind a calm, low-content screen (Sign out; DESIGN.md,
// Motion): the ivory texture in light, the amber one at 0.45 over the dark
// canvas. Success screens stand on the plain canvas instead
// (success-moment.ts). Kept free of React Native imports so the rule is
// unit-tested under plain Node.
// =============================================================================

export const BackdropTextures = {
  Ivory: 'ivory',
  Amber: 'amber',
} as const;
export type BackdropTexture = (typeof BackdropTextures)[keyof typeof BackdropTextures];

export interface CalmBackdrop {
  texture: BackdropTexture;
  /** Opacity of the texture over the canvas. */
  opacity: number;
}

/** The amber texture's opacity over the dark canvas. */
export const DARK_TEXTURE_OPACITY = 0.45;

/** The texture behind a calm screen, by colour scheme. */
export function calmBackdrop(scheme: 'light' | 'dark'): CalmBackdrop {
  return scheme === 'dark'
    ? { texture: BackdropTextures.Amber, opacity: DARK_TEXTURE_OPACITY }
    : { texture: BackdropTextures.Ivory, opacity: 1 };
}
