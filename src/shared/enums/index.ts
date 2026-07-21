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

// Social platforms a talent may link on their public profile. Rendered as
// an icon row; order of THIS array is the canonical display order offered
// in the editor. Adding a platform requires: new value here, a host
// allowlist entry in dto/talent.ts, an icon in src/design/icons, and the
// backend enums mirror.
export const SocialPlatformValues = [
  'INSTAGRAM',
  'TIKTOK',
  'YOUTUBE',
  'FACEBOOK',
  'X',
  'IMDB',
  'WEBSITE',
] as const;
export type SocialPlatform = (typeof SocialPlatformValues)[number];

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

// Application enums (Sprint 4). Mirror backend src/shared/enums.
export const ApplicationStatusValues = [
  'SUBMITTED',
  'SHORTLISTED',
  'REJECTED',
  'BOOKED',
  'WITHDRAWN',
] as const;
export type ApplicationStatus = (typeof ApplicationStatusValues)[number];

// Producer-side folder mnemonics for the application list view.
export const ApplicationFolderValues = [
  'to_review',
  'shortlist',
  'booked',
  'no',
] as const;
export type ApplicationFolder = (typeof ApplicationFolderValues)[number];

// Sprint 5: Booking aggregate. Mirror backend src/shared/enums.
export const BookingStatusValues = [
  'ISSUED',
  'ACCEPTED',
  'DECLINED',
  'CANCELLED',
  'COMPLETED',
] as const;
export type BookingStatus = (typeof BookingStatusValues)[number];

export const BookingStatuses = {
  ISSUED: 'ISSUED',
  ACCEPTED: 'ACCEPTED',
  DECLINED: 'DECLINED',
  CANCELLED: 'CANCELLED',
  COMPLETED: 'COMPLETED',
} as const satisfies Record<string, BookingStatus>;

// Producer-side folder mnemonics for the booking list view (talent has its
// own implicit folder layout via the existing applications list).
export const BookingFolderValues = ['active', 'completed', 'cancelled'] as const;
export type BookingFolder = (typeof BookingFolderValues)[number];

// Sprint 5: Notification module. Mirror backend src/shared/enums.
export const NotificationTypeValues = [
  'APPLICATION_SHORTLISTED',
  'APPLICATION_REJECTED',
  'APPLICATION_WITHDRAWN',
  'BOOKING_ISSUED',
  'BOOKING_ACCEPTED',
  'BOOKING_DECLINED',
  'BOOKING_CANCELLED',
  'BOOKING_COMPLETED',
  'MESSAGE_RECEIVED',
  'REVIEW_RECEIVED',
  // Sprint 10: producer invited talent to apply to a role.
  'INVITE_RECEIVED',
  // Sprint 10: a newly-published role matches the talent's categories.
  'ROLE_MATCHED',
  // Sprint 11: producer requested a self-tape from an applicant.
  'TAPE_REQUESTED',
  // Sprint 11: talent submitted the requested self-tape.
  'TAPE_SUBMITTED',
  // Sprint 11: talent declined the self-tape request.
  'TAPE_DECLINED',
  // Sprint 11: producer cancelled a pending self-tape request.
  'TAPE_CANCELLED',
] as const;
export type NotificationType = (typeof NotificationTypeValues)[number];

export const NotificationTypes = {
  ApplicationShortlisted: 'APPLICATION_SHORTLISTED',
  ApplicationRejected: 'APPLICATION_REJECTED',
  ApplicationWithdrawn: 'APPLICATION_WITHDRAWN',
  BookingIssued: 'BOOKING_ISSUED',
  BookingAccepted: 'BOOKING_ACCEPTED',
  BookingDeclined: 'BOOKING_DECLINED',
  BookingCancelled: 'BOOKING_CANCELLED',
  BookingCompleted: 'BOOKING_COMPLETED',
  MessageReceived: 'MESSAGE_RECEIVED',
  ReviewReceived: 'REVIEW_RECEIVED',
  InviteReceived: 'INVITE_RECEIVED',
  RoleMatched: 'ROLE_MATCHED',
  TapeRequested: 'TAPE_REQUESTED',
  TapeSubmitted: 'TAPE_SUBMITTED',
  TapeDeclined: 'TAPE_DECLINED',
  TapeCancelled: 'TAPE_CANCELLED',
} as const satisfies Record<string, NotificationType>;

export const NotificationSubjectTypeValues = [
  'application',
  'booking',
  'thread',
  'review',
  'invitation',
] as const;
export type NotificationSubjectType = (typeof NotificationSubjectTypeValues)[number];

// --- Sprint 6: Messaging module. Mirror backend src/shared/enums --------
export const MessageKindValues = ['USER', 'SYSTEM'] as const;
export type MessageKind = (typeof MessageKindValues)[number];

export const MessageKinds = {
  User: 'USER',
  System: 'SYSTEM',
} as const satisfies Record<string, MessageKind>;

export const ThreadStateValues = ['OPEN', 'CLOSED'] as const;
export type ThreadState = (typeof ThreadStateValues)[number];

export const LeakageKindValues = ['PHONE', 'EMAIL', 'URL'] as const;
export type LeakageKind = (typeof LeakageKindValues)[number];

// --- Sprint 7: Push notifications. Mirror backend src/shared/enums ------
export const DevicePlatformValues = ['IOS', 'ANDROID', 'WEB'] as const;
export type DevicePlatform = (typeof DevicePlatformValues)[number];

export const DevicePlatforms = {
  IOS: 'IOS',
  ANDROID: 'ANDROID',
  WEB: 'WEB',
} as const satisfies Record<string, DevicePlatform>;

export const DeviceBuildTypeValues = ['EXPO_GO', 'STANDALONE'] as const;
export type DeviceBuildType = (typeof DeviceBuildTypeValues)[number];

export const DeviceBuildTypes = {
  ExpoGo: 'EXPO_GO',
  Standalone: 'STANDALONE',
} as const satisfies Record<string, DeviceBuildType>;

// --- Sprint 8: Reviews + reputation. Mirror backend src/shared/enums ---
export const RatingDirectionValues = [
  'PRODUCER_RATES_TALENT',
  'TALENT_RATES_PRODUCER',
] as const;
export type RatingDirection = (typeof RatingDirectionValues)[number];

export const RatingDirections = {
  ProducerRatesTalent: 'PRODUCER_RATES_TALENT',
  TalentRatesProducer: 'TALENT_RATES_PRODUCER',
} as const satisfies Record<string, RatingDirection>;

// --- Sprint 10: Invite-to-apply. Mirror backend src/shared/enums --------
export const InvitationStatusValues = ['PENDING', 'ACCEPTED', 'DECLINED'] as const;
export type InvitationStatus = (typeof InvitationStatusValues)[number];

export const InvitationStatuses = {
  Pending: 'PENDING',
  Accepted: 'ACCEPTED',
  Declined: 'DECLINED',
} as const satisfies Record<string, InvitationStatus>;

// --- Sprint 11: Self-tape requests. Mirror backend src/shared/enums -----
// State machine:
//   REQUESTED ──submit──▶ SUBMITTED   (talent uploaded + submitted the tape)
//   REQUESTED ──decline─▶ DECLINED    (talent opted out, optional reason)
//   REQUESTED ──cancel──▶ CANCELLED   (producer withdrew the request)
// SUBMITTED / DECLINED / CANCELLED are terminal.
export const TapeRequestStatusValues = [
  'REQUESTED',
  'SUBMITTED',
  'DECLINED',
  'CANCELLED',
] as const;
export type TapeRequestStatus = (typeof TapeRequestStatusValues)[number];

export const TapeRequestStatuses = {
  Requested: 'REQUESTED',
  Submitted: 'SUBMITTED',
  Declined: 'DECLINED',
  Cancelled: 'CANCELLED',
} as const satisfies Record<string, TapeRequestStatus>;
