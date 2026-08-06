import type { FearChip, LookChangeChip } from '@/src/shared/taxonomy/attributes';
import type {
  BloodType,
  EducationLevel,
  EyeColor,
  Eyewear,
  HairColor,
  HairLength,
  HairTexture,
  MaritalStatus,
  SkinTone,
  TravelReadiness,
} from '@/src/shared/enums';

// =============================================================================
// Hub display labels.
// -----------------------------------------------------------------------------
// Enum labels resolve through i18n (`hub.opt.<enum>.<VALUE>` — Agent M-C
// lands the locale entries); the EN maps here are the defaultValue
// fallbacks (plan §4 verbatim) so the screen renders sensibly before the
// keys land. Blood types are verbatim LTR in BOTH languages (plan §4) and
// never go through i18n. Clothing sizes (XS…XXL) are likewise universal.
// =============================================================================

export const SKIN_TONE_LABELS_EN: Readonly<Record<SkinTone, string>> = {
  FAIR: 'Fair',
  WHEAT: 'Wheat',
  TAN: 'Tan',
  BROWN: 'Brown',
  DEEP: 'Deep',
};

export const HAIR_COLOR_LABELS_EN: Readonly<Record<HairColor, string>> = {
  BLACK: 'Black',
  BROWN: 'Brown',
  BLONDE: 'Blonde',
  RED: 'Red',
  GREY: 'Grey',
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

export const EYE_COLOR_LABELS_EN: Readonly<Record<EyeColor, string>> = {
  BROWN: 'Brown',
  HAZEL: 'Hazel',
  GREEN: 'Green',
  BLUE: 'Blue',
  GREY: 'Grey',
};

export const EYEWEAR_LABELS_EN: Readonly<Record<Eyewear, string>> = {
  GLASSES: 'Glasses',
  LENSES: 'Lenses',
  NONE: 'Neither',
};

export const TRAVEL_READINESS_LABELS_EN: Readonly<Record<TravelReadiness, string>> = {
  OWN_GOVERNORATE: 'My governorate only',
  ALL_EGYPT: 'All of Egypt',
  INTERNATIONAL: 'Outside Egypt',
};

export const MARITAL_STATUS_LABELS_EN: Readonly<Record<MaritalStatus, string>> = {
  SINGLE: 'Single',
  MARRIED: 'Married',
  DIVORCED: 'Divorced',
};

export const EDUCATION_LEVEL_LABELS_EN: Readonly<Record<EducationLevel, string>> = {
  STUDENT: 'Student',
  DIPLOMA: 'Diploma',
  BACHELORS: "Bachelor's",
  POSTGRADUATE: 'Postgraduate',
};

/** Verbatim LTR labels — identical in EN and AR, never localized. */
export const BLOOD_TYPE_LABELS: Readonly<Record<BloodType, string>> = {
  A_POS: 'A+',
  A_NEG: 'A−',
  B_POS: 'B+',
  B_NEG: 'B−',
  AB_POS: 'AB+',
  AB_NEG: 'AB−',
  O_POS: 'O+',
  O_NEG: 'O−',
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

/** Look-change event card chips — every chip routes to the gallery. */
export const EVENT_CHIPS: ReadonlyArray<{ key: string; defaultEn: string }> = [
  { key: 'hub.event.chip.cutHair', defaultEn: 'Cut my hair' },
  { key: 'hub.event.chip.dyeHair', defaultEn: 'Dyed my hair' },
  { key: 'hub.event.chip.beard', defaultEn: 'Grew/shaved beard' },
  { key: 'hub.event.chip.weight', defaultEn: 'Weight changed' },
  { key: 'hub.event.chip.tattoo', defaultEn: 'New tattoo' },
  { key: 'hub.event.chip.braces', defaultEn: 'Braces on/off' },
];
