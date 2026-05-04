export const UserRoleValues = ['TALENT', 'PRODUCER', 'ADMIN'] as const;
export type UserRole = (typeof UserRoleValues)[number];
export const Roles = {
  TALENT: 'TALENT',
  PRODUCER: 'PRODUCER',
  ADMIN: 'ADMIN',
} as const satisfies Record<string, UserRole>;

export const GenderValues = ['MALE', 'FEMALE', 'OTHER'] as const;
export type Gender = (typeof GenderValues)[number];

export const TalentCategoryValues = [
  'ACTOR',
  'MODEL',
  'EXTRA',
  'VOICE_OVER',
  'DANCER',
  'SINGER',
  'PRESENTER',
  'PROMOTER',
] as const;
export type TalentCategory = (typeof TalentCategoryValues)[number];

export const DialectValues = ['EGYPTIAN', 'LEVANTINE', 'KHALEEJI', 'MSA', 'OTHER'] as const;
export type Dialect = (typeof DialectValues)[number];

export const ProfileVisibilityValues = ['PUBLIC', 'APPLICATIONS_ONLY', 'HIDDEN'] as const;
export type ProfileVisibility = (typeof ProfileVisibilityValues)[number];

export const LocationPrecisionValues = ['CITY', 'GOVERNORATE'] as const;
export type LocationPrecision = (typeof LocationPrecisionValues)[number];

export const ProducerCompanyTypeValues = ['studio', 'agency', 'freelance', 'brand'] as const;
export type ProducerCompanyType = (typeof ProducerCompanyTypeValues)[number];
export const ProducerCompanyTypes = {
  STUDIO: 'studio',
  AGENCY: 'agency',
  FREELANCE: 'freelance',
  BRAND: 'brand',
} as const satisfies Record<string, ProducerCompanyType>;

export const MediaKindValues = ['IMAGE', 'VIDEO', 'AUDIO'] as const;
export type MediaKind = (typeof MediaKindValues)[number];

export const VerificationStatusValues = ['PENDING', 'APPROVED', 'REJECTED', 'EXPIRED'] as const;
export type VerificationStatus = (typeof VerificationStatusValues)[number];

export const VerificationKindValues = [
  'FILM_SYNDICATE',
  'COMMERCIAL_REGISTRY',
  'PORTFOLIO_URL',
  'REFERENCE',
] as const;
export type VerificationKind = (typeof VerificationKindValues)[number];

// Project + Role enums (Phase 2). Mirror backend src/shared/enums.
export const ProjectStatusValues = [
  'DRAFT',
  'PENDING_REVIEW',
  'PUBLISHED',
  'CLOSED',
  'REJECTED',
] as const;
export type ProjectStatus = (typeof ProjectStatusValues)[number];

export const ProjectTypeValues = [
  'FILM',
  'TV',
  'COMMERCIAL',
  'SOCIAL',
  'EVENT',
  'MUSIC_VIDEO',
  'WEB',
] as const;
export type ProjectType = (typeof ProjectTypeValues)[number];

export const PayStatusValues = ['PAID', 'UNPAID', 'DEFERRED'] as const;
export type PayStatus = (typeof PayStatusValues)[number];
