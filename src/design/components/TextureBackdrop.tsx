import { MotionBackdrop } from './MotionBackdrop';
import type { BackdropTexture } from '../texture-backdrop';

// =============================================================================
// TextureBackdrop — the moving ivory or amber texture behind a calm screen
// (DESIGN.md, Motion): soft light arcs that move in the image itself, so
// nothing drifts on top. With the system Reduce Motion setting on, its still.
// Decorative only, through MotionBackdrop: hidden from screen readers, never
// under text that needs it for contrast.
// =============================================================================

const TEXTURES: Record<BackdropTexture, { moving: number; still: number }> = {
  ivory: {
    moving: require('@/assets/images/backdrop/ivory.webp'),
    still: require('@/assets/images/backdrop/ivory-still.jpg'),
  },
  amber: {
    moving: require('@/assets/images/backdrop/amber.webp'),
    still: require('@/assets/images/backdrop/amber-still.jpg'),
  },
};

export function TextureBackdrop({ texture, opacity = 1 }: { texture: BackdropTexture; opacity?: number }) {
  const { moving, still } = TEXTURES[texture];
  return <MotionBackdrop source={moving} stillSource={still} drift={false} opacity={opacity} />;
}
