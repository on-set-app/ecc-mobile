import type { FearChip, LookChangeChip } from '@/src/shared/taxonomy/attributes';
import type { Eyewear, HairLength, HairTexture, SkinTone } from '@/src/shared/enums';

// =============================================================================
// Look & sizes display labels (src/screens/profile-edit/pages/LookPage.tsx).
// -----------------------------------------------------------------------------
// Enum labels resolve through i18n (`hub.opt.<enum>.<VALUE>`); the EN maps
// here are the defaultValue fallbacks. Clothing sizes (XS…XXL) are
// universal and never go through i18n.
// =============================================================================

export const SKIN_TONE_LABELS_EN: Readonly<Record<SkinTone, string>> = {
  FAIR: 'Fair',
  WHEAT: 'Wheat',
  TAN: 'Tan',
  BROWN: 'Brown',
  DEEP: 'Deep',
};

export const HAIR_TEXTURE_LABELS_EN: Readonly<Record<HairTexture, string>> = {
  STRAIGHT: 'Straight',
  WAVY: 'Wavy',
  CURLY: 'Curly',
  COARSE: 'Coarse',
};

export const HAIR_LENGTH_LABELS_EN: Readonly<Record<HairLength, string>> = {
  SHORT: 'Short',
  MEDIUM: 'Medium',
  LONG: 'Long',
};

export const EYEWEAR_LABELS_EN: Readonly<Record<Eyewear, string>> = {
  GLASSES: 'Glasses',
  LENSES: 'Lenses',
  NONE: 'Neither',
};

// -----------------------------------------------------------------------------
// Chip locale-key segments. Keyed by the canonical Arabic chip value, NOT by
// its index in shared/taxonomy/attributes.ts — an index key silently
// mislabels every chip the moment those arrays are reordered (review
// finding). Resolve as `hub.opt.fears.<segment>` / `hub.opt.look.<segment>`.
// -----------------------------------------------------------------------------
export const FEAR_KEY: Readonly<Record<FearChip, string>> = {
  مرتفعات: 'heights',
  ماء: 'water',
  'أماكن مغلقة': 'enclosedSpaces',
};

export const LOOK_KEY: Readonly<Record<LookChangeChip, string>> = {
  'قص الشعر': 'cutHair',
  'صبغ الشعر': 'dyeHair',
  'حلق الدقن': 'shaveBeard',
  'زيادة/نقص وزن': 'weightChange',
};
