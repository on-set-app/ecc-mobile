export const UserRoleValues = ['TALENT', 'PRODUCER', 'ADMIN'] as const;
export type UserRole = (typeof UserRoleValues)[number];
export const Roles = {
  TALENT: 'TALENT',
  PRODUCER: 'PRODUCER',
  ADMIN: 'ADMIN',
} as const satisfies Record<string, UserRole>;

/**
 * The `gender` key: what every view carries and what shipped builds send.
 * UX phase B3a keeps it as it was; the finer answer travels in the optional
 * `genderIdentity` key (GenderIdentityValues). Old → new reading rules are in
 * ./value-mapping.ts.
 */
export const GenderValues = ['MALE', 'FEMALE', 'OTHER'] as const;
export type Gender = (typeof GenderValues)[number];

/** B3a: the talent's own answer, in the order the pickers show it (Female, Male, Non-binary, Prefer not to say). */
export const GenderIdentityValues = ['FEMALE', 'MALE', 'NON_BINARY', 'PREFER_NOT_TO_SAY'] as const;
export type GenderIdentity = (typeof GenderIdentityValues)[number];

/** B3a: every value the talent gender column may hold (filters take any of them). */
export const StoredGenderValues = ['MALE', 'FEMALE', 'OTHER', 'NON_BINARY', 'PREFER_NOT_TO_SAY'] as const;
export type StoredGender = (typeof StoredGenderValues)[number];

// Production round 1 (decision 4) — what a ROLE can ask for. Talent-side
// Gender (with OTHER) is untouched.
export const RoleGenderValues = ['MALE', 'FEMALE'] as const satisfies readonly Gender[];
export type RoleGender = (typeof RoleGenderValues)[number];

// --- ON-SET Phase 2: canonical talent categories. Mirror backend --------
// The ON-SET taxonomy collapsed the original eight categories to six, and
// production round 3 retired VOICE_OVER, leaving five. Round 4 set 3 (B1,
// docs/round-4/SET3-CONTRACT.md §1.1) grows them to nine types: four
// modeling types are new and VOICE_OVER ("Voice acting") is back. MODEL
// stays as a transitional value meaning "any modeling type": rows and
// set-2 builds still carry it, but new pickers don't offer it. These are
// the ONLY values the API emits and the only values new writes may persist.
// The legacy values below survive on old DB rows, so input boundaries coerce
// via coerceTalentCategory/normalizeTalentCategories.
export const TalentCategoryValues = [
  'ACTOR',
  'COMMERCIAL_TALENT',
  'FASHION_MODEL',
  'BEAUTY_MODEL',
  'FITNESS_MODEL',
  'PARTS_MODEL',
  'CONTENT_CREATOR',
  'VOICE_OVER',
  'EXTRA',
  'MODEL',
] as const;
export type TalentCategory = (typeof TalentCategoryValues)[number];

/** The transitional "modeling, kind not chosen yet" value (§1.1, §1.2). */
export const ANY_MODELING_CATEGORY = 'MODEL' as const satisfies TalentCategory;

/** The nine types, in picker order: everything except MODEL. */
export const PICKABLE_TALENT_CATEGORIES = [
  'ACTOR',
  'COMMERCIAL_TALENT',
  'FASHION_MODEL',
  'BEAUTY_MODEL',
  'FITNESS_MODEL',
  'PARTS_MODEL',
  'CONTENT_CREATOR',
  'VOICE_OVER',
  'EXTRA',
] as const satisfies readonly TalentCategory[];
export type PickableTalentCategory = (typeof PICKABLE_TALENT_CATEGORIES)[number];

/** The specific modeling types MODEL stands for when matching (§1.2). */
export const MODELING_TALENT_CATEGORIES = [
  'FASHION_MODEL',
  'BEAUTY_MODEL',
  'FITNESS_MODEL',
  'PARTS_MODEL',
] as const satisfies readonly TalentCategory[];
export type ModelingTalentCategory = (typeof MODELING_TALENT_CATEGORIES)[number];

// Retired categories. Locked mapping (2026-08-02): DANCER/SINGER →
// COMMERCIAL_TALENT, PRESENTER/PROMOTER → CONTENT_CREATOR. Production round
// 3 mapped VOICE_OVER → ACTOR; round 4 set 3 un-retired it, so it is no
// longer legacy and is kept as sent.
export const LegacyTalentCategoryValues = [
  'DANCER',
  'SINGER',
  'PRESENTER',
  'PROMOTER',
] as const;
export type LegacyTalentCategory = (typeof LegacyTalentCategoryValues)[number];

export const LEGACY_TALENT_CATEGORY_MAP = {
  DANCER: 'COMMERCIAL_TALENT',
  SINGER: 'COMMERCIAL_TALENT',
  PRESENTER: 'CONTENT_CREATOR',
  PROMOTER: 'CONTENT_CREATOR',
} as const satisfies Record<LegacyTalentCategory, TalentCategory>;

// Round 4 set 3 (§1.3): one-time, in-app prompts the server lists on the
// owner's GET/PATCH /talents/me as `pendingPrompts`.
export const TalentPromptValues = ['MODELING_KIND', 'VOICE_ACTING_BACK'] as const;
export type TalentPrompt = (typeof TalentPromptValues)[number];

// Union accepted at input boundaries (z.enum(TalentCategoryInputValues)).
export const TalentCategoryInputValues = [
  ...TalentCategoryValues,
  ...LegacyTalentCategoryValues,
] as const;
export type TalentCategoryInput = (typeof TalentCategoryInputValues)[number];

export function coerceTalentCategory(
  value: string,
): TalentCategory | undefined {
  if ((TalentCategoryValues as readonly string[]).includes(value)) {
    return value as TalentCategory;
  }
  if ((LegacyTalentCategoryValues as readonly string[]).includes(value)) {
    return LEGACY_TALENT_CATEGORY_MAP[value as LegacyTalentCategory];
  }
  return undefined;
}

/** Coerce + drop unknowns + dedupe, preserving first-seen order. */
export function normalizeTalentCategories(
  values: readonly string[],
): TalentCategory[] {
  const out: TalentCategory[] = [];
  for (const value of values) {
    const canonical = coerceTalentCategory(value);
    if (canonical && !out.includes(canonical)) out.push(canonical);
  }
  return out;
}

// Production round 2 (decision 12): fourteen dialects, in picker order
// (Egyptian group, Arabic group, OTHER last). EGYPTIAN = Cairene / general
// Egyptian. The Postgres enum only grows by ADD VALUE; nothing sorts on it.
export const DialectValues = [
  'EGYPTIAN',
  'SAIDI',
  'ALEXANDRIAN',
  'CANAL',
  'FELLAHI',
  'BEDOUIN',
  'NUBIAN',
  'KHALEEJI',
  'LEVANTINE',
  'IRAQI',
  'MAGHREBI',
  'SUDANESE',
  'MSA',
  'OTHER',
] as const;
export type Dialect = (typeof DialectValues)[number];

/** Egyptian dialects, Cairene first — the pickers' first group. */
export const EGYPTIAN_DIALECTS = [
  'EGYPTIAN',
  'SAIDI',
  'ALEXANDRIAN',
  'CANAL',
  'FELLAHI',
  'BEDOUIN',
  'NUBIAN',
] as const satisfies readonly Dialect[];

/** Other Arabic dialects, MSA last — the pickers' second group. */
export const ARABIC_DIALECTS = [
  'KHALEEJI',
  'LEVANTINE',
  'IRAQI',
  'MAGHREBI',
  'SUDANESE',
  'MSA',
] as const satisfies readonly Dialect[];

/** Outside both groups; every picker lists it last. */
export const DIALECT_OTHER = 'OTHER' as const satisfies Dialect;

export const DialectGroupIds = {
  Egyptian: 'EGYPTIAN',
  Arabic: 'ARABIC',
} as const satisfies Record<string, string>;
export type DialectGroupId = (typeof DialectGroupIds)[keyof typeof DialectGroupIds];

/** The grouped picker (decision 12). Clients label the group ids. */
export const DIALECT_GROUPS: readonly {
  readonly id: DialectGroupId;
  readonly dialects: readonly Dialect[];
}[] = [
  { id: DialectGroupIds.Egyptian, dialects: EGYPTIAN_DIALECTS },
  { id: DialectGroupIds.Arabic, dialects: ARABIC_DIALECTS },
];

/** Every dialect once, in picker order: the two groups, then OTHER. */
export const DIALECT_PICKER_ORDER: readonly Dialect[] = [
  ...EGYPTIAN_DIALECTS,
  ...ARABIC_DIALECTS,
  DIALECT_OTHER,
];

/**
 * B3a: who can see a talent profile, most open first. APPLICATIONS_ONLY is
 * the old value (stored as sent, read as HIDDEN: ./value-mapping.ts).
 */
export const ProfileVisibilityValues = ['PUBLIC', 'VERIFIED_PRODUCERS', 'HIDDEN'] as const;
export type ProfileVisibility = (typeof ProfileVisibilityValues)[number];
export const LegacyProfileVisibilityValues = ['APPLICATIONS_ONLY'] as const;
export type LegacyProfileVisibility = (typeof LegacyProfileVisibilityValues)[number];
export const ProfileVisibilityInputValues = [
  ...ProfileVisibilityValues,
  ...LegacyProfileVisibilityValues,
] as const;
export type ProfileVisibilityInput = (typeof ProfileVisibilityInputValues)[number];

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

// Round 4 set 2: what a producer account IS, which decides the documents it
// is verified with. The server derives it from the group (`companyType`):
// studio, brand and agency are companies; freelance is one person.
export const ProducerEntityTypeValues = ['COMPANY', 'INDIVIDUAL'] as const;
export type ProducerEntityType = (typeof ProducerEntityTypeValues)[number];
export const ProducerEntityTypes = {
  COMPANY: 'COMPANY',
  INDIVIDUAL: 'INDIVIDUAL',
} as const satisfies Record<string, ProducerEntityType>;

export function producerEntityTypeForGroup(group: ProducerCompanyType): ProducerEntityType {
  return group === ProducerCompanyTypes.FREELANCE
    ? ProducerEntityTypes.INDIVIDUAL
    : ProducerEntityTypes.COMPANY;
}

// Round 4 set 3 (contract §3.6/§5.2): the producer's account group, a fixed
// code list because it decides `entityType`; the admin-managed account types
// sit under it (src/shared/taxonomy/producer-account-types.ts). The group
// replaces `companyType`, which the server still emits for set-2 builds.
export const ProducerAccountGroupValues = [
  'AGENCY',
  'PRODUCTION_COMPANY',
  'INDEPENDENT',
  'BRAND',
] as const;
export type ProducerAccountGroup = (typeof ProducerAccountGroupValues)[number];
export const ProducerAccountGroups = {
  AGENCY: 'AGENCY',
  PRODUCTION_COMPANY: 'PRODUCTION_COMPANY',
  INDEPENDENT: 'INDEPENDENT',
  BRAND: 'BRAND',
} as const satisfies Record<string, ProducerAccountGroup>;

/** §5.2: the one rule — the group decides `companyType` and `entityType`. */
export const PRODUCER_GROUP_COMPANY_TYPE: Readonly<Record<ProducerAccountGroup, ProducerCompanyType>> = {
  PRODUCTION_COMPANY: ProducerCompanyTypes.STUDIO,
  AGENCY: ProducerCompanyTypes.AGENCY,
  INDEPENDENT: ProducerCompanyTypes.FREELANCE,
  BRAND: ProducerCompanyTypes.BRAND,
};

export function producerAccountGroupForCompanyType(companyType: ProducerCompanyType): ProducerAccountGroup {
  const found = ProducerAccountGroupValues.find((g) => PRODUCER_GROUP_COMPANY_TYPE[g] === companyType);
  return found ?? ProducerAccountGroups.PRODUCTION_COMPANY;
}

export function producerEntityTypeForAccountGroup(group: ProducerAccountGroup): ProducerEntityType {
  return producerEntityTypeForGroup(PRODUCER_GROUP_COMPANY_TYPE[group]);
}

// Production round 3 retired the per-dialect voice-over; UX phase B3b
// brings AUDIO back as the talent's one voice sample (never in the gallery).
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
  // Round 4 set 3 (contract §5.1): added with producer social links.
  'LINKEDIN',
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
  // ON-SET Phase 6 — talent identity.
  'NATIONAL_ID',
  'PASSPORT',
  // Round 4 set 2 — company documents.
  'TAX_ID',
  'REPRESENTATIVE_ID',
  'BUSINESS_LICENSE',
  'AGENCY_CREDENTIALS',
] as const;
export type VerificationKind = (typeof VerificationKindValues)[number];

// --- ON-SET Phase 6: verification kind taxonomy. Mirror backend ---------
// LINK kinds point at a page the user already publishes. DOCUMENT kinds are
// a scan stored privately, shown to one reviewer, then destroyed. A request
// carries one channel or the other — never both.

export const VERIFICATION_LINK_KINDS = ['PORTFOLIO_URL', 'REFERENCE'] as const;

export const VERIFICATION_DOCUMENT_KINDS = [
  'FILM_SYNDICATE',
  'COMMERCIAL_REGISTRY',
  'NATIONAL_ID',
  'PASSPORT',
  'TAX_ID',
  'REPRESENTATIVE_ID',
  'BUSINESS_LICENSE',
  'AGENCY_CREDENTIALS',
] as const;

/**
 * A person's own identity document. The only kinds a talent may file; since
 * round 4 set 2 an INDIVIDUAL producer files one of them too.
 */
export const VERIFICATION_TALENT_KINDS = ['NATIONAL_ID', 'PASSPORT'] as const;

/**
 * Producer kinds from before round 4 set 2. Rows filed with them stay
 * readable, but the app offers them for a new submission only on a server
 * without the verification summary, or when the summary names them.
 */
export const VERIFICATION_PRODUCER_LEGACY_KINDS = [
  'FILM_SYNDICATE',
  'COMMERCIAL_REGISTRY',
  'PORTFOLIO_URL',
  'REFERENCE',
] as const;

/** Kinds only a producer may file. */
export const VERIFICATION_PRODUCER_KINDS = [
  ...VERIFICATION_PRODUCER_LEGACY_KINDS,
  'TAX_ID',
  'REPRESENTATIVE_ID',
  'BUSINESS_LICENSE',
  'AGENCY_CREDENTIALS',
] as const;

/** ID cards have a reverse side: the holder's own, or a company representative's. */
export const VERIFICATION_TWO_SIDED_KINDS = ['NATIONAL_ID', 'REPRESENTATIVE_ID'] as const;

/** The account-level producer verification state (GET /verifications/me/summary). */
export const ProducerVerificationStateValues = [
  'NOT_SUBMITTED',
  'PENDING',
  'APPROVED',
  'REJECTED',
  'EXPIRED',
] as const;
export type ProducerVerificationSummaryState = (typeof ProducerVerificationStateValues)[number];

/** How an INDIVIDUAL producer proves their identity (identity config response). */
export const ProducerIdMethodValues = ['DIDIT', 'UPLOAD'] as const;
export type ProducerIdMethod = (typeof ProducerIdMethodValues)[number];
export const ProducerIdMethods = {
  DIDIT: 'DIDIT',
  UPLOAD: 'UPLOAD',
} as const satisfies Record<string, ProducerIdMethod>;

export function isVerificationLinkKind(kind: VerificationKind): boolean {
  return (VERIFICATION_LINK_KINDS as readonly string[]).includes(kind);
}

export function isVerificationTalentKind(kind: VerificationKind): boolean {
  return (VERIFICATION_TALENT_KINDS as readonly string[]).includes(kind);
}

export function isVerificationTwoSidedKind(kind: VerificationKind): boolean {
  return (VERIFICATION_TWO_SIDED_KINDS as readonly string[]).includes(kind);
}

// Project + Role enums (Phase 2). Mirror backend src/shared/enums.
export const ProjectStatusValues = [
  'DRAFT',
  'PENDING_REVIEW',
  'PUBLISHED',
  'CLOSED',
  'REJECTED',
] as const;
export type ProjectStatus = (typeof ProjectStatusValues)[number];

/**
 * Named lookup for the same values. Mirrors `BookingStatuses` — every
 * `=== 'PUBLISHED'` comparison in the codebase is a typo away from silently
 * never matching, and tsc cannot catch a string literal.
 */
export const ProjectStatuses = {
  DRAFT: 'DRAFT',
  PENDING_REVIEW: 'PENDING_REVIEW',
  PUBLISHED: 'PUBLISHED',
  CLOSED: 'CLOSED',
  REJECTED: 'REJECTED',
} as const satisfies Record<string, ProjectStatus>;

export const ProjectTypeValues = [
  'FILM',
  'TV',
  'COMMERCIAL',
  'SOCIAL',
  'EVENT',
  'MUSIC_VIDEO',
  'WEB',
  // Production round 1.
  'SHORT_FILM',
] as const;
export type ProjectType = (typeof ProjectTypeValues)[number];

// Production round 1 (decision 3) — RANGE: every day shootStart..shootEnd.
// DAYS: only Project.shootDays; shootStart/shootEnd derived = first/last day.
export const ShootModeValues = ['RANGE', 'DAYS'] as const;
export type ShootMode = (typeof ShootModeValues)[number];
export const ShootModes = {
  Range: 'RANGE',
  Days: 'DAYS',
} as const satisfies Record<string, ShootMode>;

// ON-SET Phase 7 adds BARTER (goods/services in lieu of cash). Every rule
// that keys off "is this paid" tests `!== 'PAID'`, so BARTER inherits the
// correct behaviour: payAmountEgp must be null.
export const PayStatusValues = ['PAID', 'UNPAID', 'DEFERRED', 'BARTER'] as const;
export type PayStatus = (typeof PayStatusValues)[number];

// Production round 1 (decision 6) — what a producer can WRITE on a role.
// Views still carry the full PayStatus enum.
export const RolePayStatusValues = ['PAID', 'UNPAID'] as const satisfies readonly PayStatus[];
export type RolePayStatus = (typeof RolePayStatusValues)[number];

// ON-SET Phase 7 — discover feed ordering. MATCH ranks by role fit, NEWEST
// is the chronological feed. There is deliberately no pay-ordered option:
// the platform does not sell position.
export const DiscoverSortValues = ['MATCH', 'NEWEST'] as const;
export type DiscoverSort = (typeof DiscoverSortValues)[number];

// Application enums (Sprint 4). Mirror backend src/shared/enums.
export const ApplicationStatusValues = [
  'SUBMITTED',
  'SHORTLISTED',
  'REJECTED',
  'BOOKED',
  'WITHDRAWN',
] as const;
export type ApplicationStatus = (typeof ApplicationStatusValues)[number];

/**
 * Named lookup for the same values. There is no VIEWED — a Phase 8 smoke run
 * lost a probe to that phantom, and a named map is how you find that out at
 * compile time instead of from Postgres.
 */
export const ApplicationStatuses = {
  SUBMITTED: 'SUBMITTED',
  SHORTLISTED: 'SHORTLISTED',
  REJECTED: 'REJECTED',
  BOOKED: 'BOOKED',
  WITHDRAWN: 'WITHDRAWN',
} as const satisfies Record<string, ApplicationStatus>;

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
  // Self-tapes were removed from the app (2026-12-18). Old TAPE_* notices
  // still arrive as plain strings (NotificationView.type allows any) and
  // open Applications (src/lib/retired-tape-routes.ts).
  // ON-SET Phase 6: a human reviewer decided an identity / licence check.
  'VERIFICATION_APPROVED',
  'VERIFICATION_REJECTED',
  // ON-SET Phase 7: a role the talent saved to drafts closes today.
  'SAVED_ROLE_DEADLINE',
  // ON-SET Phase 8: the scheduled-notification family — written by a cron
  // rather than a user action.
  'SHOOT_REMINDER', // T-2 days before a confirmed shoot
  'SHOOT_TODAY', // shoot-day morning, carries the address
  'RATING_REMINDER', // nudge to review a counterparty after completion
  // QA 2026-11-02: moderation outcomes. Title/body arrive rendered in the
  // reader's locale; the tap target is the server's actionRoute (or none).
  'PROJECT_APPROVED',
  'PROJECT_REJECTED',
  'MODERATION_WARNING',
  'CONTENT_HIDDEN',
  'CONTENT_RESTORED',
  'REPORT_RESOLVED',
  // Saved searches were removed from the app (2026-12-22). An old
  // SAVED_SEARCH_MATCH notice still arrives as a plain string and opens
  // Saved roles (src/lib/notice-route.ts).
  // ON-SET 2 (R-18): a client sent picks through a client link. Opens /client-links/:id.
  'CLIENT_PICKS_RECEIVED',
  // Round 4 set 2: a producer approval runs out 12 months after it was
  // granted. Sent 30 and 7 days before, and on the day. Open /verify-producer.
  'PRODUCER_VERIFICATION_EXPIRING',
  'PRODUCER_VERIFICATION_EXPIRED',
  // Talent referral program: an invitee got verified and the inviter earned
  // a seat (data { seatsLeft }). Opens Invite friends.
  'REFERRAL_SEAT_EARNED',
  // Round 4 set 3 (SET3-CONTRACT §4.4): to a producer, once per project where
  // a talent's block changed something. Neutral: it never says "blocked" or
  // why. subjectType 'project', actionRoute /projects/<id>, STANDARD; the
  // server renders the title and body.
  'TALENT_UNAVAILABLE',
  // Simplification step 2 (ecc-backend #41): to a producer whose accepted
  // booking a talent's block cancelled. Push and in-app; the server renders
  // the title and body ("Booking cancelled" / "Your booking of {talent} for
  // {role} on {project} was cancelled.") and never says why. Opens
  // /applications/<applicationId>.
  'PRODUCER_BOOKING_CANCELLED',
  // UX phase B6 (project team): to the invitee, opens /project-invites; and
  // to the owner when someone joins, opens /projects/<id>/team. Both have
  // subjectType 'project' and are rendered by the server.
  'PROJECT_TEAM_INVITE',
  'PROJECT_TEAM_JOINED',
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
  VerificationApproved: 'VERIFICATION_APPROVED',
  VerificationRejected: 'VERIFICATION_REJECTED',
  SavedRoleDeadline: 'SAVED_ROLE_DEADLINE',
  ShootReminder: 'SHOOT_REMINDER',
  ShootToday: 'SHOOT_TODAY',
  RatingReminder: 'RATING_REMINDER',
  ProjectApproved: 'PROJECT_APPROVED',
  ProjectRejected: 'PROJECT_REJECTED',
  ModerationWarning: 'MODERATION_WARNING',
  ContentHidden: 'CONTENT_HIDDEN',
  ContentRestored: 'CONTENT_RESTORED',
  ReportResolved: 'REPORT_RESOLVED',
  ClientPicksReceived: 'CLIENT_PICKS_RECEIVED',
  ProducerVerificationExpiring: 'PRODUCER_VERIFICATION_EXPIRING',
  ProducerVerificationExpired: 'PRODUCER_VERIFICATION_EXPIRED',
  ReferralSeatEarned: 'REFERRAL_SEAT_EARNED',
  TalentUnavailable: 'TALENT_UNAVAILABLE',
  ProducerBookingCancelled: 'PRODUCER_BOOKING_CANCELLED',
} as const satisfies Record<string, NotificationType>;

// --- ON-SET Phase 8: notification priority. Mirror backend shared/enums ----
// How urgently a notification reaches the phone, decided server-side at write
// time. The client never derives it — it renders the tier it was given and
// creates one Android channel per tier (see constants/notifications.ts).
//
//   INSTANT   push with sound, high-importance channel
//   STANDARD  push with the default sound — the safe default
//   SILENT    bell row only, NO push
export const NotificationPriorityValues = [
  'INSTANT',
  'STANDARD',
  'SILENT',
] as const;
export type NotificationPriority = (typeof NotificationPriorityValues)[number];

export const NotificationPriorities = {
  Instant: 'INSTANT',
  Standard: 'STANDARD',
  Silent: 'SILENT',
} as const satisfies Record<string, NotificationPriority>;

// --- ON-SET Phase 8: schedule conflicts. Mirror backend shared/enums -------
export const ConflictKindValues = ['BOOKING', 'BLOCKED_DAY'] as const;
export type ConflictKind = (typeof ConflictKindValues)[number];

export const ConflictKinds = {
  Booking: 'BOOKING',
  BlockedDay: 'BLOCKED_DAY',
} as const satisfies Record<string, ConflictKind>;

/**
 * Three states, not a boolean.
 *
 *   NONE     checked against a real window, nothing collides
 *   CONFLICT checked, something collides
 *   UNKNOWN  **could not check** — the project has no shoot dates
 *
 * The UI must render UNKNOWN differently from NONE. Showing a reassurance for
 * a check that never ran is the one failure of this feature that costs a
 * talent a double-booked day.
 */
export const ConflictCheckValues = ['NONE', 'CONFLICT', 'UNKNOWN'] as const;
export type ConflictCheck = (typeof ConflictCheckValues)[number];

export const ConflictChecks = {
  None: 'NONE',
  Conflict: 'CONFLICT',
  Unknown: 'UNKNOWN',
} as const satisfies Record<string, ConflictCheck>;

export const NotificationSubjectTypeValues = [
  'application',
  'booking',
  'thread',
  'review',
  'invitation',
  // ON-SET Phase 6 — identity / licence review decision.
  'verification',
  // ON-SET Phase 7 — a saved casting call (deep-links to the role detail).
  'role',
  // QA 2026-11-02 — moderation outcomes.
  'project',
  'profile',
  'message',
  'report',
  // ON-SET 2 (T-05) — a saved search's new-roles alert. Saved searches were
  // removed from the app, but stored notices still carry it and this list
  // is a strict enum on NotificationView, so it stays parseable.
  'saved_search',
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

// --- ON-SET Phase 2: conversation status. Mirror backend ----------------
// Denormalized inbox state maintained server-side on booking/application
// transitions:
//   PENDING   — no accepted booking yet: anti-leakage redaction ON
//   CONFIRMED — latest booking ACCEPTED: contact details may be exchanged
//   ARCHIVED  — booking completed/cancelled or application terminal:
//               thread is read-only
export const ConversationStatusValues = [
  'PENDING',
  'CONFIRMED',
  'ARCHIVED',
] as const;
export type ConversationStatus = (typeof ConversationStatusValues)[number];

export const ConversationStatuses = {
  Pending: 'PENDING',
  Confirmed: 'CONFIRMED',
  Archived: 'ARCHIVED',
} as const satisfies Record<string, ConversationStatus>;

// --- ON-SET Phase 2: account types. Mirror backend ----------------------
export const AccountTypeValues = [
  'ADULT_TALENT',
  'KID_TALENT',
  'AGENT_CLIENT',
] as const;
export type AccountType = (typeof AccountTypeValues)[number];

export const AccountTypes = {
  AdultTalent: 'ADULT_TALENT',
  KidTalent: 'KID_TALENT',
  AgentClient: 'AGENT_CLIENT',
} as const satisfies Record<string, AccountType>;

// --- ON-SET Phase 2: typed gallery shots. Mirror backend ----------------
export const ShotTypeValues = [
  'HEADSHOT',
  'FULL_BODY',
  'PROFILE',
  'THREE_QUARTER',
  'DIGITALS',
  'OTHER',
  // Talent profile phase (contract B1): the Commercial tab's natural photos.
  // Appended (ADD VALUE): nothing sorts on this order.
  'NATURAL',
] as const;
export type ShotType = (typeof ShotTypeValues)[number];

// --- Talent profile phase (contract B1/B4). Mirror backend --------------
/** The work-type tabs of a talent profile, in tab order (Overview is not one). */
export const ProfileTabValues = ['ACTING', 'COMMERCIAL', 'MODELING'] as const;
export type ProfileTab = (typeof ProfileTabValues)[number];

/**
 * The talent's work status (B3a). LIMITED and NOT_AVAILABLE may carry an
 * `availableFrom` day. BUSY (with `busyUntil`) and NOT_LOOKING are the old
 * values: a server before B3a sends and takes them, and ./value-mapping.ts
 * reads them as the new ones.
 */
export const AvailabilityStatusValues = ['OPEN', 'LIMITED', 'NOT_AVAILABLE'] as const;
export type AvailabilityStatus = (typeof AvailabilityStatusValues)[number];
export const AvailabilityStatuses = {
  OPEN: 'OPEN',
  LIMITED: 'LIMITED',
  NOT_AVAILABLE: 'NOT_AVAILABLE',
} as const satisfies Record<string, AvailabilityStatus>;
export const LegacyAvailabilityStatusValues = ['BUSY', 'NOT_LOOKING'] as const;
export type LegacyAvailabilityStatus = (typeof LegacyAvailabilityStatusValues)[number];
export const AvailabilityStatusInputValues = [
  ...AvailabilityStatusValues,
  ...LegacyAvailabilityStatusValues,
] as const;
export type AvailabilityStatusInput = (typeof AvailabilityStatusInputValues)[number];

/** "Brands in the last 12 months": the brand's category (labels in taxonomy/profile.ts). */
export const BrandCategoryValues = [
  'FOOD_DRINKS',
  'TELECOM',
  'BANKING',
  'CARS',
  'BEAUTY',
  'FASHION',
  'TECH',
  'OTHER',
] as const;
export type BrandCategory = (typeof BrandCategoryValues)[number];

// --- ON-SET Phase 2: comp-card attribute enums. Mirror backend ----------
// Wire identifiers only — display strings live in i18n.
/**
 * B3a, in the order the editor shows it. SELECTED_GOVERNORATES goes with a
 * non-empty `travelGovernorates`. INTERNATIONAL is the old value (read as
 * ALL_EGYPT: ./value-mapping.ts).
 */
export const TravelReadinessValues = [
  'ALL_EGYPT',
  'OWN_GOVERNORATE',
  'SELECTED_GOVERNORATES',
] as const;
export type TravelReadiness = (typeof TravelReadinessValues)[number];
export const LegacyTravelReadinessValues = ['INTERNATIONAL'] as const;
export type LegacyTravelReadiness = (typeof LegacyTravelReadinessValues)[number];
export const TravelReadinessInputValues = [
  ...TravelReadinessValues,
  ...LegacyTravelReadinessValues,
] as const;
export type TravelReadinessInput = (typeof TravelReadinessInputValues)[number];

export const ClothingSizeValues = ['XS', 'S', 'M', 'L', 'XL', 'XXL'] as const;
export type ClothingSize = (typeof ClothingSizeValues)[number];

/** B3a added DARK_BROWN and BALD; in the order the pickers show it. */
export const HairColorValues = ['BLACK', 'DARK_BROWN', 'BROWN', 'BLONDE', 'RED', 'GREY', 'BALD'] as const;
export type HairColor = (typeof HairColorValues)[number];

export const HairTextureValues = ['STRAIGHT', 'WAVY', 'CURLY', 'COARSE'] as const;
export type HairTexture = (typeof HairTextureValues)[number];

export const HairLengthValues = ['SHORT', 'MEDIUM', 'LONG'] as const;
export type HairLength = (typeof HairLengthValues)[number];

/** B3a added BLACK. */
export const EyeColorValues = ['BROWN', 'HAZEL', 'GREEN', 'BLUE', 'GREY', 'BLACK'] as const;
export type EyeColor = (typeof EyeColorValues)[number];

// --- Design profile fields (UX phase B9). Mirror backend ------------------
// Wire identifiers for the talent profile fields the new design shows. The
// labels live in i18n (values.<list>.<VALUE>, src/lib/design-fields.ts).
export const FacialHairValues = [
  'NONE',
  'STUBBLE',
  'SHORT_BEARD',
  'FULL_BEARD',
  'MOUSTACHE',
  'GOATEE',
] as const;
export type FacialHair = (typeof FacialHairValues)[number];

export const WorkScheduleValues = ['FLEXIBLE', 'WEEKDAYS', 'WEEKENDS', 'EVENINGS'] as const;
export type WorkSchedule = (typeof WorkScheduleValues)[number];

/** The design's Beginner / Intermediate / Advanced, one per profile tab. */
export const ExperienceLevelValues = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'] as const;
export type ExperienceLevel = (typeof ExperienceLevelValues)[number];

/**
 * Actor (FILM_TV … COMEDY) and commercial (COMMERCIAL_ACTING … PRESENTING)
 * specializations. A model's is the modeling kind, a voice talent's comes
 * from the voice skills and a content creator's from contentTypes.
 */
export const TalentSpecializationValues = [
  'FILM_TV',
  'THEATRE',
  'COMEDY',
  'COMMERCIAL_ACTING',
  'PRODUCT_DEMO',
  'TESTIMONIAL',
  'PRESENTING',
] as const;
export type TalentSpecialization = (typeof TalentSpecializationValues)[number];

export const ActingGenreValues = [
  'DRAMA',
  'COMEDY',
  'THRILLER',
  'ACTION',
  'ROMANCE',
  'HORROR',
  'HISTORICAL',
  'FAMILY',
] as const;
export type ActingGenre = (typeof ActingGenreValues)[number];

/** The kinds of part the talent wants (BACKGROUND: background / crowd work). */
export const RolePreferenceValues = ['LEAD', 'SUPPORTING', 'SPEAKING', 'NON_SPEAKING', 'BACKGROUND'] as const;
export type RolePreference = (typeof RolePreferenceValues)[number];

export const ModelingPreferenceValues = [
  'ECOMMERCE',
  'LOOKBOOK',
  'STREETWEAR',
  'FASHION_CAMPAIGN',
  'EDITORIAL',
] as const;
export type ModelingPreference = (typeof ModelingPreferenceValues)[number];

/**
 * The brand categories plus RETAIL and HOSPITALITY. Its own list, so builds
 * that read recentBrands (BrandCategoryValues) never meet a value they
 * don't know.
 */
export const IndustryValues = [
  'FOOD_DRINKS',
  'TELECOM',
  'BANKING',
  'CARS',
  'BEAUTY',
  'FASHION',
  'TECH',
  'RETAIL',
  'HOSPITALITY',
  'OTHER',
] as const;
export type Industry = (typeof IndustryValues)[number];

export const ContentTypeValues = [
  'UGC',
  'PRODUCT_PRESENTATION',
  'LIFESTYLE',
  'REVIEW',
  'TUTORIAL',
  'LIVE',
] as const;
export type ContentType = (typeof ContentTypeValues)[number];

export const CreditBillingValues = ['LEAD', 'SUPPORTING', 'FEATURED', 'BACKGROUND'] as const;
export type CreditBilling = (typeof CreditBillingValues)[number];

/** B3a: build (TalentProfile.build and a role criterion). */
export const BodyBuildValues = ['SLIM', 'AVERAGE', 'ATHLETIC', 'BROAD'] as const;
export type BodyBuild = (typeof BodyBuildValues)[number];

export const EyewearValues = ['GLASSES', 'LENSES', 'NONE'] as const;
export type Eyewear = (typeof EyewearValues)[number];

export const BloodTypeValues = [
  'A_POS',
  'A_NEG',
  'B_POS',
  'B_NEG',
  'AB_POS',
  'AB_NEG',
  'O_POS',
  'O_NEG',
] as const;
export type BloodType = (typeof BloodTypeValues)[number];

export const MaritalStatusValues = ['SINGLE', 'MARRIED', 'DIVORCED'] as const;
export type MaritalStatus = (typeof MaritalStatusValues)[number];

export const EducationLevelValues = [
  'STUDENT',
  'DIPLOMA',
  'BACHELORS',
  'POSTGRADUATE',
] as const;
export type EducationLevel = (typeof EducationLevelValues)[number];

// ON-SET Phase 4: spec-grid skin tone. Mirror backend -------------------
export const SkinToneValues = ['FAIR', 'WHEAT', 'TAN', 'BROWN', 'DEEP'] as const;
export type SkinTone = (typeof SkinToneValues)[number];

// --- ON-SET Phase 2: role targeting. Mirror backend ---------------------
export const RoleAgeGroupValues = ['ADULT', 'KID'] as const;
export type RoleAgeGroup = (typeof RoleAgeGroupValues)[number];

/**
 * KID ("guardian-managed minors only") is writable only while the server's
 * guardian switch is on (B7); the app offers it only then.
 */
export const RoleAgeGroups = {
  ADULT: 'ADULT',
  KID: 'KID',
} as const satisfies Record<string, RoleAgeGroup>;

// --- ON-SET Phase 2: legal consent. Mirror backend ----------------------
export const ConsentDocValues = ['TERMS', 'PRIVACY'] as const;
export type ConsentDoc = (typeof ConsentDocValues)[number];

// --- UX phase B6: project team. Mirror backend src/shared/enums ---------
// A project's owner brings other producer accounts on as editors, reviewers
// or viewers. OWNER is implicit (the project's producer) and only ever on
// the wire; members are stored with one of the other three.
export const ProjectPermissionValues = ['OWNER', 'EDITOR', 'REVIEWER', 'VIEWER'] as const;
export type ProjectPermission = (typeof ProjectPermissionValues)[number];

export const ProjectPermissions = {
  Owner: 'OWNER',
  Editor: 'EDITOR',
  Reviewer: 'REVIEWER',
  Viewer: 'VIEWER',
} as const satisfies Record<string, ProjectPermission>;

/** What an invite or a member row can hold: never OWNER. */
export const ProjectMemberPermissionValues = ['EDITOR', 'REVIEWER', 'VIEWER'] as const satisfies readonly ProjectPermission[];
export type ProjectMemberPermission = (typeof ProjectMemberPermissionValues)[number];

/** EXPIRED is also reported for a PENDING row past its expiresAt. */
export const ProjectInviteStatusValues = ['PENDING', 'ACCEPTED', 'DECLINED', 'REVOKED', 'EXPIRED'] as const;
export type ProjectInviteStatus = (typeof ProjectInviteStatusValues)[number];

export const ProjectInviteStatuses = {
  Pending: 'PENDING',
  Accepted: 'ACCEPTED',
  Declined: 'DECLINED',
  Revoked: 'REVOKED',
  Expired: 'EXPIRED',
} as const satisfies Record<string, ProjectInviteStatus>;

/** The actions of the permission matrix (src/shared/constants/project-team.ts). */
export const ProjectActionValues = [
  'PROJECT_VIEW',
  'APPLICATIONS_MARK_SEEN',
  'PROJECT_EDIT',
  'PROJECT_SUBMIT',
  'PROJECT_CLOSE',
  'PROJECT_DELETE',
  'ROLE_EDIT',
  'APPLICANT_VIEW',
  'APPLICANT_SHORTLIST',
  'APPLICANT_DECIDE',
  'NOTE_VIEW',
  'NOTE_WRITE',
  'NOTE_DELETE_ANY',
  'BOOKING_VIEW',
  'OFFER_SEND',
  'BOOKING_MANAGE',
  'TALENT_INVITE',
  'CLIENT_LINK_MANAGE',
  'MESSAGE',
  'TEAM_VIEW',
  'TEAM_MANAGE',
  'TEAM_LEAVE',
] as const;
export type ProjectAction = (typeof ProjectActionValues)[number];

/** Which side wrote a message (MessageView.fromSide). */
export const MessageSideValues = ['TALENT', 'PRODUCER'] as const;
export type MessageSide = (typeof MessageSideValues)[number];

// Talent search (backend PR #73; same names and values as the server's
// shared enums).
/** GET /v1/talents `sort`. Absent: the order the search always had. */
export const TalentSearchSortValues = ['BEST_FIT', 'RECENT'] as const;
export type TalentSearchSort = (typeof TalentSearchSortValues)[number];

/** The blank details a "Might also fit" row is let in on (TalentSearchRow.missing). */
export const TalentSearchMissingValues = ['HEIGHT', 'BUILD', 'HAIR_COLOR', 'FREE_FROM'] as const;
export type TalentSearchMissing = (typeof TalentSearchMissingValues)[number];

/** The languages the search's `languages` filter takes (the English names). */
export const TalentSearchLanguageValues = [
  'Arabic',
  'English',
  'French',
  'German',
  'Italian',
  'Spanish',
  'Turkish',
  'Russian',
  'Chinese',
] as const;
export type TalentSearchLanguage = (typeof TalentSearchLanguageValues)[number];

/**
 * The filters a zero count can suggest dropping (TalentCountResult.without).
 * "age" is ageMin with ageMax, "height" heightMin with heightMax; skills,
 * languages and dialects drop one value, the others the whole filter.
 */
export const TalentCountFilterValues = [
  'governorate',
  'category',
  'gender',
  'age',
  'skills',
  'languages',
  'dialects',
  'height',
  'build',
  'hairColor',
  'freeFrom',
  'hasReel',
] as const;
export type TalentCountFilter = (typeof TalentCountFilterValues)[number];
