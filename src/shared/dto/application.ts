import { z } from 'zod';

import { ApplicationStatusValues, BookingStatusValues, ShootModeValues } from '../enums';
import { ConsentsInput } from './consent';

// =============================================================================
// Application — Sprint 4 marketplace loop.
// -----------------------------------------------------------------------------
// Talent applies to a published role with an optional cover note + a
// curated subset of their media (headshot, reel, photos). Producer
// reviews via folders (To Review / Shortlist / No). The state machine
// is enforced server-side by ApplicationService; clients only POST verb
// transitions, never raw status writes.
// =============================================================================

export const CreateApplicationInput = z.object({
  // Optional pitch (≤ 500). Trimmed on the wire so accidental leading
  // whitespace doesn't make the badge "(unread)" pulse for an empty note.
  note: z.string().trim().max(500).optional(),
  // Talent picks 0..N of their existing media assets to attach. Server
  // verifies ownership (talent must own each id). Cap at 6 to keep the
  // application card scannable.
  selectedMediaIds: z.array(z.string().min(1)).max(6).default([]),
  // Contract B5: the two apply ticks (APPLY_AVAILABLE_FOR_DATES,
  // APPLY_SHARE_PROFILE), sent only when ticked.
  consents: ConsentsInput.optional(),
});
export type CreateApplicationInput = z.infer<typeof CreateApplicationInput>;

// Producer-side query for `GET /v1/projects/:id/applications`. Folder is a
// stable mnemonic that maps to one or more underlying ApplicationStatus
// values; see ApplicationService.listForProducer for the mapping.
export const ApplicantSortValues = ['TRUST', 'NEWEST'] as const;
export type ApplicantSort = (typeof ApplicantSortValues)[number];

export const ListProjectApplicationsQuery = z.object({
  folder: z.enum(['to_review', 'shortlist', 'booked', 'no']).optional(),
  // ON-SET Phase 9 — narrow to one role. The dashboard's per-role rows
  // ("3 new") land here; a row that opened the whole
  // project's applicants would make its own numbers unfindable.
  roleId: z.string().trim().min(1).optional(),
  // ON-SET Phase 6 — anti-pay-to-win ordering. TRUST (the server default)
  // ranks by identity verification, then oldest-first.
  // NEWEST restores the pre-Phase-6 recency order.
  sort: z.enum(ApplicantSortValues).default('TRUST'),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type ListProjectApplicationsQuery = z.infer<
  typeof ListProjectApplicationsQuery
>;

// =============================================================================
// Read views
// =============================================================================

/**
 * Compact talent preview for the producer's application list — just enough
 * to make a triage decision without round-tripping for the full profile.
 */
export const ApplicationTalentPreview = z.object({
  id: z.string(),
  displayName: z.string(),
  primaryPhotoUrl: z.string().url().nullable(),
  city: z.string(),
  governorate: z.string(),
  ageYears: z.number().int().nullable(),
  gender: z.string().nullable(),
  // Categories + 0..3 highlight skills — full skill list lives on the
  // talent detail screen, not in the row.
  categories: z.array(z.string()),
  highlightSkills: z.array(z.string()),
  isMinor: z.boolean(),
  verifiedAt: z.string().datetime().nullable(),
  // B7: a guardian-managed child's profile (switch on). Optional.
  guardianManaged: z.boolean().optional(),
  // The talent deleted their account (ecc-backend #86). After the erase,
  // displayName is "" with no photo, age or gender. The app shows "Deleted
  // account" (src/lib/deleted-account.ts). Optional.
  accountDeleted: z.boolean().optional(),
});
export type ApplicationTalentPreview = z.infer<typeof ApplicationTalentPreview>;

/** Compact role preview — used on the talent's "my applications" view. */
export const ApplicationRolePreview = z.object({
  id: z.string(),
  title: z.string(),
  projectId: z.string(),
  projectTitle: z.string(),
  category: z.string(),
  // ON-SET Phase 8: the dates the availability calendar plots a pending
  // application on. Free to carry — the mapper already holds the project row
  // — and the alternative was one project read per application to draw a dot.
  // Null on the projects published before dates were required at submit.
  shootStart: z.string().datetime().nullable(),
  shootEnd: z.string().datetime().nullable(),
  // Production round 1 — DAYS: the shoot is exactly shootDays (YYYY-MM-DD);
  // RANGE: every day in shootStart..shootEnd, shootDays [].
  shootMode: z.enum(ShootModeValues),
  shootDays: z.array(z.string()),
  applyDeadline: z.string().datetime().nullable(),
});
export type ApplicationRolePreview = z.infer<typeof ApplicationRolePreview>;

/**
 * How much of the role's brief this applicant lists (ON-SET Phase 9).
 *
 * Totals travel with the hits because "2" is unreadable on its own — the row
 * renders "2 of 5". Producer-side only; null on the talent's own view.
 */
export const ApplicationSkillMatch = z.object({
  requiredHits: z.number().int().nonnegative(),
  requiredTotal: z.number().int().nonnegative(),
  preferredHits: z.number().int().nonnegative(),
  preferredTotal: z.number().int().nonnegative(),
});
export type ApplicationSkillMatch = z.infer<typeof ApplicationSkillMatch>;

export const ApplicationView = z.object({
  id: z.string(),
  roleId: z.string(),
  talentId: z.string(),
  status: z.enum(ApplicationStatusValues),
  note: z.string().nullable(),
  selectedMediaIds: z.array(z.string()),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  // Optional embeds — included in producer's list view (talent preview)
  // and talent's list view (role preview). Both null on the bare write
  // response (POST /apply returns just the application).
  talent: ApplicationTalentPreview.nullable(),
  role: ApplicationRolePreview.nullable(),
  // Sprint 5: when a booking exists for this application, expose the
  // most-recent non-terminal booking id so the producer/talent UI can deep-
  // link to it without a separate fetch. Null when no booking has been
  // issued or when the only booking is DECLINED (terminal, decoupled).
  // Lifecycle: ISSUED → ACCEPTED → COMPLETED preserves activeBookingId
  // through to the COMPLETED state so the producer can still tap "Open
  // booking" to view the contract paper trail. CANCELLED also stays
  // visible until a new booking is issued.
  activeBookingId: z.string().nullable(),
  // The status of that booking, null with no booking. A CANCELLED booking
  // (the producer cancelled, or a block ended it) keeps its id above, so
  // only this tells whether the offer still stands. Optional: servers
  // before 2026-12-25 don't send it.
  activeBookingStatus: z.enum(BookingStatusValues).nullish(),
  // ON-SET Phase 9 — null on the talent's own view and on the bare write
  // response.
  skillMatch: ApplicationSkillMatch.nullable(),
  // When the producer first looked at the application; shown to the talent
  // as "Seen". Optional: servers before 2026-11-09 don't send it.
  producerSeenAt: z.string().datetime().nullish(),
  // The chat opened on shortlist; null until then. Optional like above.
  threadId: z.string().nullish(),
  // ON-SET 2 (R-16): the producer's own private-note count. Only on the
  // owning producer's list and detail reads; absent everywhere else and on
  // servers before 2026-11-10.
  noteCount: z.number().int().nonnegative().nullish(),
});
export type ApplicationView = z.infer<typeof ApplicationView>;

export const ApplicationListResult = z.object({
  items: z.array(ApplicationView),
  nextCursor: z.string().nullable(),
});
export type ApplicationListResult = z.infer<typeof ApplicationListResult>;

// =============================================================================
// Bulk "Not this time" (ON-SET 2, R-17) — mirrored from the backend.
// -----------------------------------------------------------------------------
// `POST /v1/applications/reject`. All-or-nothing on ownership (404, nothing
// written); final-state ids come back SKIPPED. Servers before 2026-11-10 do
// not have the route: see src/lib/bulk-reject.ts for the fallback.
// =============================================================================

/** Most applications one bulk request may touch (after de-duplication). */
export const MAX_BULK_REJECT = 50;

export const BulkRejectApplicationsInput = z.object({
  applicationIds: z.array(z.string().trim().min(1)).min(1).max(MAX_BULK_REJECT),
});
export type BulkRejectApplicationsInput = z.infer<typeof BulkRejectApplicationsInput>;

export const BULK_REJECT_OUTCOMES = {
  REJECTED: 'REJECTED',
  SKIPPED: 'SKIPPED',
} as const satisfies Record<string, string>;
export type BulkRejectOutcome = (typeof BULK_REJECT_OUTCOMES)[keyof typeof BULK_REJECT_OUTCOMES];

export const BulkRejectItemResult = z.object({
  applicationId: z.string(),
  outcome: z.enum([BULK_REJECT_OUTCOMES.REJECTED, BULK_REJECT_OUTCOMES.SKIPPED]),
  status: z.enum(ApplicationStatusValues),
});
export type BulkRejectItemResult = z.infer<typeof BulkRejectItemResult>;

export const BulkRejectApplicationsResult = z.object({
  results: z.array(BulkRejectItemResult),
});
export type BulkRejectApplicationsResult = z.infer<typeof BulkRejectApplicationsResult>;
