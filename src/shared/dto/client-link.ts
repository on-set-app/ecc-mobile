import { z } from 'zod';

// =============================================================================
// Client links (ON-SET 2, R-18 / R-19) — mirrored from the backend contract.
// -----------------------------------------------------------------------------
// A producer shares a curated shortlist with a director or client through an
// expiring link. The client page itself is served by the API (/p/:token); the
// app only manages the links. Producer only, the project must be theirs
// (404 otherwise):
//
//   GET    /v1/projects/:projectId/client-links   → { items } newest first
//   POST   /v1/projects/:projectId/client-links   → ClientLinkView
//   GET    /v1/client-links/:id                   → ClientLinkDetail
//   PATCH  /v1/client-links/:id                   → ClientLinkView
//
// Fields the contract marks nullable are `.nullish()` so a server that omits
// them (or predates them) does not break the screens.
// =============================================================================

/** How long a link stays open, in days. The create sheet's segments. */
export const CLIENT_LINK_EXPIRY_DAYS = [1, 3, 7, 14] as const;
export type ClientLinkExpiryDays = (typeof CLIENT_LINK_EXPIRY_DAYS)[number];
export const CLIENT_LINK_DEFAULT_EXPIRY_DAYS: ClientLinkExpiryDays = 7;
/** "Extend 7 days" on an expired link. */
export const CLIENT_LINK_EXTEND_DAYS: ClientLinkExpiryDays = 7;

export const CLIENT_LINK_NAME_MAX = 60;
/** People one link may show. */
export const CLIENT_LINK_MAX_ENTRIES = 30;
/** Active links one project may have at once. */
export const CLIENT_LINK_MAX_ACTIVE_PER_PROJECT = 20;

export const ClientLinkStatusValues = ['ACTIVE', 'EXPIRED', 'OFF'] as const;
export type ClientLinkStatus = (typeof ClientLinkStatusValues)[number];
export const ClientLinkStatuses = {
  Active: 'ACTIVE',
  Expired: 'EXPIRED',
  Off: 'OFF',
} as const satisfies Record<string, ClientLinkStatus>;

/**
 * Server codes the screens name. The backend agent may refine them; anything
 * else falls through to the generic producer copy.
 */
export const CLIENT_LINK_ERROR_CODES = {
  /** 409: the project already has 20 active links. */
  ActiveLimit: 'CLIENT_LINK_LIMIT',
  /** 409: more than 30 people on one link. */
  EntryLimit: 'CLIENT_LINK_ENTRY_LIMIT',
  /** 409: the project is not live (or closed) any more. */
  ProjectNotLive: 'CLIENT_LINK_PROJECT_NOT_LIVE',
  /** 400: an application is not on that role any more (withdrawn, moved). */
  ApplicationsInvalid: 'CLIENT_LINK_APPLICATIONS_INVALID',
} as const satisfies Record<string, string>;

const ExpiryDays = z.union([z.literal(1), z.literal(3), z.literal(7), z.literal(14)]);

export const CreateClientLinkInput = z.object({
  name: z.string().trim().min(1).max(CLIENT_LINK_NAME_MAX),
  roleId: z.string().min(1),
  /** In the order the client sees them. */
  applicationIds: z.array(z.string().min(1)).min(1).max(CLIENT_LINK_MAX_ENTRIES),
  includePhotos: z.boolean(),
  /**
   * Self-tapes are gone; the app always sends false. The deployed backend may
   * still require the field and the new one ignores it. Drop it once backend
   * step 3 is deployed.
   */
  includeTapes: z.boolean().optional(),
  includeNotes: z.boolean(),
  requirePin: z.boolean(),
  expiresInDays: ExpiryDays,
});
export type CreateClientLinkInput = z.infer<typeof CreateClientLinkInput>;

export const UpdateClientLinkInput = z.object({
  name: z.string().trim().min(1).max(CLIENT_LINK_NAME_MAX).optional(),
  disabled: z.boolean().optional(),
  extendByDays: ExpiryDays.optional(),
});
export type UpdateClientLinkInput = z.infer<typeof UpdateClientLinkInput>;

export const ClientLinkView = z.object({
  id: z.string(),
  projectId: z.string(),
  roleId: z.string(),
  roleTitle: z.string(),
  name: z.string(),
  url: z.string(),
  status: z.enum(ClientLinkStatusValues),
  expiresAt: z.string().datetime(),
  includePhotos: z.boolean(),
  includeNotes: z.boolean(),
  /** The 4-digit PIN, shown to its owner so they can pass it on. */
  pin: z.string().nullish(),
  entryCount: z.number().int().nonnegative(),
  /** People the client page shows right now (newer servers). */
  visibleEntryCount: z.number().int().nonnegative().nullish(),
  viewCount: z.number().int().nonnegative(),
  lastViewedAt: z.string().datetime().nullish(),
  latestSubmissionAt: z.string().datetime().nullish(),
  createdAt: z.string().datetime(),
});
export type ClientLinkView = z.infer<typeof ClientLinkView>;

export const ClientLinkListResult = z.object({
  items: z.array(ClientLinkView),
});
export type ClientLinkListResult = z.infer<typeof ClientLinkListResult>;

export const ClientLinkEntryView = z.object({
  applicationId: z.string(),
  position: z.number().int().nonnegative(),
  talentName: z.string(),
  /** Producer-side thumbnail, when the server can sign one cheaply. */
  photoUrl: z.string().nullish(),
  /**
   * False when the client page currently leaves this person out (withdrawn,
   * account gone or suspended, blocked this producer, hidden profile, minor).
   * Optional: absent reads as shown.
   */
  visibleToClient: z.boolean().optional(),
});
export type ClientLinkEntryView = z.infer<typeof ClientLinkEntryView>;

export const ClientLinkPickView = z.object({
  applicationId: z.string(),
  talentName: z.string(),
  favourite: z.boolean(),
  comment: z.string().nullish(),
});
export type ClientLinkPickView = z.infer<typeof ClientLinkPickView>;

export const ClientLinkSubmissionView = z.object({
  reviewerName: z.string().nullish(),
  submittedAt: z.string().datetime(),
  picks: z.array(ClientLinkPickView),
});
export type ClientLinkSubmissionView = z.infer<typeof ClientLinkSubmissionView>;

export const ClientLinkDetail = ClientLinkView.extend({
  entries: z.array(ClientLinkEntryView),
  latestSubmission: ClientLinkSubmissionView.nullish(),
});
export type ClientLinkDetail = z.infer<typeof ClientLinkDetail>;
