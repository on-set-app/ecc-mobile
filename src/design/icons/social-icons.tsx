import FontAwesome6 from '@expo/vector-icons/FontAwesome6';

import type { SocialPlatform } from '@/src/shared/enums';

// =============================================================================
// SocialIcon — brand glyph per social platform, via FontAwesome6 brands
// (bundled with Expo through @expo/vector-icons; no extra dependency).
// The name map is the single source of truth — adding a platform means
// one entry here plus the shared-enum + host-allowlist entries.
// =============================================================================

const FA6_BRAND_ICON_BY_PLATFORM: Readonly<Record<SocialPlatform, string>> = {
  INSTAGRAM: 'instagram',
  TIKTOK: 'tiktok',
  YOUTUBE: 'youtube',
  FACEBOOK: 'facebook-f',
  X: 'x-twitter',
  IMDB: 'imdb',
  LINKEDIN: 'linkedin',
  WEBSITE: 'globe',
};

// `globe` lives in the solid set, brands hold the rest.
const SOLID_PLATFORMS: ReadonlySet<SocialPlatform> = new Set(['WEBSITE']);

export interface SocialIconProps {
  readonly platform: SocialPlatform;
  readonly size?: number;
  readonly color: string;
}

export function SocialIcon({ platform, size = 18, color }: SocialIconProps) {
  return (
    <FontAwesome6
      name={FA6_BRAND_ICON_BY_PLATFORM[platform] as never}
      solid={SOLID_PLATFORMS.has(platform)}
      brand={!SOLID_PLATFORMS.has(platform)}
      size={size}
      color={color}
    />
  );
}
