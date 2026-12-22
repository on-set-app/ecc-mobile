import { z } from 'zod';

import { CALENDAR_DAY_PATTERN } from '../constants/schedule';
import {
  BookingStatusValues,
  PayStatusValues,
  ShootModeValues,
} from '../enums';

import { ConflictInfo } from './availability';
import { ConsentsInput } from './consent';
import { SafeMultiLineField } from './safe-text';

// =============================================================================
// Booking — Sprint 5 aggregate.
// -----------------------------------------------------------------------------
// State machine:
//   ISSUED ─► ACCEPTED ─► COMPLETED
//   ISSUED ─► DECLINED
//   ISSUED|ACCEPTED ─► CANCELLED
//
// Pay snapshot (`agreedPayStatus`, `agreedPayAmountEgp`) is frozen at issue
// time so role edits don't drift the contract. The talent has explicit
// agency: producer ISSUEs an offer, talent ACCEPTs or DECLINES.
//
// No payment processing on this aggregate — money flows off-platform.
// =============================================================================

// ---------------------------------------------------------------------------
// Write inputs
// ---------------------------------------------------------------------------

/** B8: the longest usage rights / notes text an offer takes. */
export const USAGE_TERMS_MAX_LENGTH = 1000;

/**
 * `POST /v1/applications/:id/book` — producer issues a booking offer for a
 * shortlisted application. Pay terms snapshot from the role; producer can
 * append an optional note (e.g. shoot date confirmation).
 *
 * B8: an optional reply-by day (a Cairo calendar day, from today up to the
 * first shoot day) and optional usage rights / notes. Both informational.
 */
export const IssueBookingInput = z.object({
  note: z.string().trim().max(1000).optional(),
  replyBy: z.string().regex(CALENDAR_DAY_PATTERN).optional(),
  usageTerms: z.string().trim().max(USAGE_TERMS_MAX_LENGTH).optional(),
  // Contract B5: OFFER_NO_PAYMENTS_OR_CONTRACTS, sent only when ticked.
  consents: ConsentsInput.optional(),
});
export type IssueBookingInput = z.infer<typeof IssueBookingInput>;

/**
 * `POST /v1/bookings/:id/accept` — talent accepts the booking. No body
 * payload; the action is the verb. Returned BookingView reflects ACCEPTED.
 */
export const AcceptBookingInput = z.object({}).strict();
export type AcceptBookingInput = z.infer<typeof AcceptBookingInput>;

/**
 * `POST /v1/bookings/:id/decline` — talent declines. Optional reason
 * surfaces in the producer's notification body so they understand the
 * decline (schedule conflict, pay too low, etc.).
 */
export const DeclineBookingInput = z.object({
  reason: z.string().trim().max(500).optional(),
});
export type DeclineBookingInput = z.infer<typeof DeclineBookingInput>;

/**
 * `POST /v1/bookings/:id/cancel` — producer cancels (only legal from
 * ISSUED or ACCEPTED). Reason is surfaced to the talent so they have a
 * paper trail of why the gig fell through.
 */
export const CancelBookingInput = z.object({
  reason: z.string().trim().max(500).optional(),
});
export type CancelBookingInput = z.infer<typeof CancelBookingInput>;

/**
 * `POST /v1/bookings/:id/complete` — producer marks the gig done after the
 * shoot. Terminal transition; no further state changes allowed.
 */
export const CompleteBookingInput = z.object({}).strict();
export type CompleteBookingInput = z.infer<typeof CompleteBookingInput>;

/**
 * Bookings and messages phase: `PATCH /v1/bookings/:id/shoot-plan` — the
 * producer (or a team member with BOOKING_MANAGE) shares or changes the shoot
 * plan of an ACCEPTED booking: when to arrive and how to prepare.
 *
 * Each key is optional: absent leaves it as it is, null clears it (so does an
 * empty `prepNotes`). Send at least one. `callTime` is an instant with an
 * offset or Z; show it in Cairo time. `prepNotes`: invisible characters
 * stripped, trimmed, at most 1000.
 *
 * Errors: 409 BOOKING_INVALID_TRANSITION unless ACCEPTED; 403 BOOKING_CLOSED
 * while the talent has blocked the producer.
 */
export const BOOKING_PREP_NOTES_MAX = 1000;

export const UpdateShootPlanInput = z
  .object({
    callTime: z.string().datetime({ offset: true }).nullable().optional(),
    prepNotes: SafeMultiLineField(0, BOOKING_PREP_NOTES_MAX)
      .transform((value) => (value === '' ? null : value))
      .nullable()
      .optional(),
  })
  .strict()
  .refine((input) => input.callTime !== undefined || input.prepNotes !== undefined, {
    message: 'Send callTime or prepNotes',
  });
export type UpdateShootPlanInput = z.infer<typeof UpdateShootPlanInput>;

// ---------------------------------------------------------------------------
// Producer-side list query (mirrors ApplicationFolder shape from Sprint 4)
// ---------------------------------------------------------------------------

export const ListBookingsForProducerQuery = z.object({
  // active = ISSUED + ACCEPTED, the producer's working set
  // completed = COMPLETED, the historical archive
  // cancelled = DECLINED + CANCELLED, the post-mortem bucket
  folder: z.enum(['active', 'completed', 'cancelled']).optional(),
  // Scope to a single project when provided — useful when drilling in
  // from the producer's project detail screen.
  projectId: z.string().optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type ListBookingsForProducerQuery = z.infer<
  typeof ListBookingsForProducerQuery
>;

// Talent's "my bookings" sits inline on the applications screen, so it
// doesn't need a separate route — but for symmetry and future flexibility
// we expose `GET /v1/bookings/me` with a similar folder filter.
export const ListBookingsForTalentQuery = z.object({
  folder: z.enum(['active', 'completed', 'cancelled']).optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type ListBookingsForTalentQuery = z.infer<
  typeof ListBookingsForTalentQuery
>;

// ---------------------------------------------------------------------------
// Read views
// ---------------------------------------------------------------------------

/** Compact role + project + producer context for the booking card. */
export const BookingRolePreview = z.object({
  id: z.string(),
  title: z.string(),
  projectId: z.string(),
  projectTitle: z.string(),
  category: z.string(),
  city: z.string(),
  governorate: z.string(),
  /**
   * ON-SET Phase 8 — the shoot's street address, revealed conditionally.
   *
   * Null unless this booking is ACCEPTED or COMPLETED, and always null on a
   * producer-side read. Null is ambiguous BY DESIGN — it means "not yours to
   * see yet" or "not filled in", and the UI must never render the difference,
   * because distinguishing them would leak that an address exists.
   */
  addressLine: z.string().nullable(),
  // Production round 1 — the map pin. Same reveal rule as addressLine:
  // null unless the booking is ACCEPTED.
  lat: z.number().nullable(),
  lng: z.number().nullable(),
  shootStart: z.string().datetime().nullable(),
  shootEnd: z.string().datetime().nullable(),
  // Production round 1 — DAYS: the shoot is exactly shootDays (YYYY-MM-DD);
  // RANGE: every day in shootStart..shootEnd, shootDays [].
  shootMode: z.enum(ShootModeValues),
  shootDays: z.array(z.string()),
});
export type BookingRolePreview = z.infer<typeof BookingRolePreview>;

/** Talent preview shown on the producer-side booking row. */
export const BookingTalentPreview = z.object({
  id: z.string(),
  displayName: z.string(),
  primaryPhotoUrl: z.string().url().nullable(),
  city: z.string(),
  governorate: z.string(),
});
export type BookingTalentPreview = z.infer<typeof BookingTalentPreview>;

/** Producer preview shown on the talent-side booking row. */
export const BookingProducerPreview = z.object({
  id: z.string(),
  companyName: z.string(),
  verified: z.boolean(),
});
export type BookingProducerPreview = z.infer<typeof BookingProducerPreview>;

export const BookingView = z.object({
  id: z.string(),
  applicationId: z.string(),
  roleId: z.string(),
  talentId: z.string(),
  producerId: z.string(),
  status: z.enum(BookingStatusValues),
  // Frozen contract terms
  agreedPayStatus: z.enum(PayStatusValues),
  agreedPayAmountEgp: z.number().int().nullable(),
  note: z.string().nullable(),
  // Reasons surfaced when the booking ends in a non-happy terminal state
  declineReason: z.string().nullable(),
  cancellationReason: z.string().nullable(),
  // Lifecycle timestamps — only the relevant ones are populated based on
  // status; the rest are null. Mobile uses these to render the timeline.
  issuedAt: z.string().datetime(),
  acceptedAt: z.string().datetime().nullable(),
  declinedAt: z.string().datetime().nullable(),
  cancelledAt: z.string().datetime().nullable(),
  completedAt: z.string().datetime().nullable(),
  // Embedded previews — populated based on the request context. The
  // bare `POST /book` response embeds role + producer + talent so the
  // mobile client can render the confirmation sheet without a follow-up
  // fetch.
  role: BookingRolePreview.nullable(),
  talent: BookingTalentPreview.nullable(),
  producer: BookingProducerPreview.nullable(),
  // ON-SET Phase 6 — paid-on-time attestation. `null` means UNANSWERED, not
  // "went unpaid". No screen may render it as an accusation.
  paidOnTime: z.boolean().nullable(),
  paidOnTimeAt: z.string().datetime().nullable(),
  /**
   * ON-SET Phase 8 — what accepting this offer would collide with. Populated
   * only on a talent-side read of an ISSUED booking. **Null means not
   * computed**, which differs from `{status: 'NONE'}` ("nothing clashes"):
   * render nothing for null, a reassurance for NONE.
   */
  conflict: ConflictInfo.nullable(),
  /**
   * Simplification step 2 — blocking after a booking. True on BOTH sides
   * while the talent has blocked the producer (false again after an
   * unblock): every booking action is
   * refused (403 BOOKING_CLOSED), so the app hides them all. Optional with a
   * false default so an older backend still parses.
   */
  closed: z.boolean().optional().default(false),
  /**
   * Why a CANCELLED booking was cancelled, when the server names it.
   * "BLOCKED" (the talent's block cancelled it) is sent to the talent only;
   * the producer always gets null and must never learn about the block.
   */
  cancelReasonCode: z.string().nullable().optional().default(null),
  /**
   * True only when the viewer's own action cancelled this booking (so a
   * block-cancel is false on both sides). Picks "You cancelled this booking"
   * over the neutral line. Optional: an older backend does not send it.
   */
  cancelledByViewer: z.boolean().optional().default(false),
  /**
   * B8: the offer's reply-by day, a Cairo calendar day (YYYY-MM-DD), or null
   * when the producer set none. Informational only: nothing expires, and the
   * offer can still be accepted or declined after it.
   */
  replyBy: z.string().regex(CALENDAR_DAY_PATTERN).nullable().optional(),
  /** B8: true once the reply-by day has ended in Cairo. */
  replyByPassed: z.boolean().optional(),
  /** B8: the usage rights or notes the producer wrote on the offer, or null. */
  usageTerms: z.string().nullable().optional(),
  /**
   * B8: when the talent confirmed they will attend (null until then), and
   * when the talent marked the shoot done. Neither changes the status, and
   * marking it done does not unlock rating. An older server leaves the keys
   * out entirely, so the app offers these actions only when the key is
   * present, even as null.
   */
  talentAttendanceConfirmedAt: z.string().datetime().nullable().optional(),
  talentCompletedAt: z.string().datetime().nullable().optional(),
  /**
   * Talent profile phase (B2): the talent's allergies, for set safety. Sent
   * only to this booking's producer once the booking is ACCEPTED; absent
   * otherwise (and from older servers). Never shown anywhere else.
   */
  talentAllergies: z.string().nullable().optional(),
  /**
   * UX phase B3b: the project owner's account phone, the talent's side of
   * talentAllergies. On the booked talent's reads (GET /v1/bookings/me/:id
   * and the rows of GET /v1/bookings/me) it is the phone while the booking
   * is ACCEPTED and the talent has not blocked the producer, else null (also
   * when the account has no phone). Absent everywhere else (the producer's
   * reads, write responses including accept's, the thread offer card) and
   * from older servers, so re-read the booking after accepting. Shown by the
   * talent's booking screen (see withKeptProducerPhone for the write paths).
   */
  producerPhone: z.string().nullable().optional(),
  /**
   * Bookings and messages phase: the shoot plan (PATCH
   * /v1/bookings/:id/shoot-plan). `callTime` is when to arrive (an instant,
   * UTC here; show it in Cairo time); `prepNotes` is how to prepare. Null
   * until the producer shares them. The same for both sides. Optional only
   * for older servers.
   */
  callTime: z.string().datetime().nullable().optional(),
  prepNotes: z.string().nullable().optional(),
  /**
   * Bookings and messages phase: the booking's message thread, for "Message
   * talent" / "Message producer" (GET /v1/threads/:threadId). Null when the
   * application has no thread; absent on the thread offer card.
   */
  threadId: z.string().nullable().optional(),
});
export type BookingView = z.infer<typeof BookingView>;

/**
 * Talent answer to "were you paid on time?". A bare boolean on purpose —
 * adding free text would turn it into an unmoderated public review without
 * the double-blind rules that ratings have.
 */
export const CreatePaidAttestationInput = z.object({
  paidOnTime: z.boolean(),
});
export type CreatePaidAttestationInput = z.infer<
  typeof CreatePaidAttestationInput
>;

export const BookingListResult = z.object({
  items: z.array(BookingView),
  nextCursor: z.string().nullable(),
});
export type BookingListResult = z.infer<typeof BookingListResult>;
