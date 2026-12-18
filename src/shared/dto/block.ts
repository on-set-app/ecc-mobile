import { z } from 'zod';

// =============================================================================
// Blocking a producer with a reason — round 4 set 3, Part 4
// (docs/round-4/SET3-CONTRACT.md §4.1 and "Agreed changes").
// -----------------------------------------------------------------------------
// Hand-port of the backend's BlockProducerInput / BlockProducerResult
// (ecc-backend src/shared/dto/talent.ts). POST /v1/talents/me/block.
// The block list (GET /v1/talents/me/blocks) stays in ./talent.ts.
// =============================================================================

/** The owner's seven reasons (2026-12-16), in display order. */
export const BlockReasonValues = [
  'UNPROFESSIONAL',
  'HARASSMENT',
  'SCAM',
  'PAYMENT',
  'UNSAFE',
  'NOT_INTERESTED',
  'OTHER',
] as const;
export type BlockReason = (typeof BlockReasonValues)[number];

export const BlockReasons = {
  Unprofessional: 'UNPROFESSIONAL',
  Harassment: 'HARASSMENT',
  Scam: 'SCAM',
  Payment: 'PAYMENT',
  Unsafe: 'UNSAFE',
  NotInterested: 'NOT_INTERESTED',
  Other: 'OTHER',
} as const satisfies Record<string, BlockReason>;

/** Longest note the server keeps (after trimming). */
export const BLOCK_NOTE_MAX = 500;

export const BlockProducerInput = z
  .object({
    /** The producer PROFILE id (unchanged). */
    producerId: z.string(),
    /** Optional: set-2 builds don't send it. */
    reason: z.enum(BlockReasonValues).optional(),
    note: z.string().trim().max(BLOCK_NOTE_MAX).optional(),
    alsoReport: z.boolean().default(false),
  })
  .refine((input) => input.reason !== BlockReasons.Other || (input.note ?? '').length > 0, {
    path: ['note'],
    message: 'A note is required when the reason is OTHER',
  });
// eslint-disable-next-line @typescript-eslint/no-redeclare -- the port's schema + type pair
export type BlockProducerInput = z.infer<typeof BlockProducerInput>;

/** 200 from a set-3 server. An older server answers with no body. */
export const BlockProducerResult = z.object({
  withdrawnApplications: z.number().int().min(0),
  declinedBookings: z.number().int().min(0),
  declinedInvitations: z.number().int().min(0),
  closedThreads: z.number().int().min(0),
  /** Set when alsoReport filed (or matched) a report. */
  reportId: z.string().nullable(),
  /**
   * Simplification step 2: the accepted bookings the block cancelled (shoot
   * not over yet). The backend sends a count; a list is read as its length.
   * Optional: an older server does not send it. Lenient: a shape it cannot read becomes
   * undefined rather than failing the whole answer (and its reportId).
   * Read it with `readBlockResponse`.
   */
  cancelledBookings: z
    .union([z.number().int().min(0), z.array(z.unknown())])
    .optional()
    .catch(undefined),
});
// eslint-disable-next-line @typescript-eslint/no-redeclare -- the port's schema + type pair
export type BlockProducerResult = z.infer<typeof BlockProducerResult>;

/** One accepted booking a block would cancel (its shoot has not ended). */
export const BlockPreviewBooking = z.object({
  bookingId: z.string(),
  // One missing title must not fail the whole preview.
  projectTitle: z.string().catch(''),
  roleTitle: z.string().catch(''),
  shootStart: z.string().nullable().optional().default(null),
  shootEnd: z.string().nullable().optional().default(null),
});
// eslint-disable-next-line @typescript-eslint/no-redeclare -- the port's schema + type pair
export type BlockPreviewBooking = z.infer<typeof BlockPreviewBooking>;

/** GET /v1/talents/me/block-preview?producerId= — what blocking would cancel. */
export const BlockPreview = z.object({
  producerId: z.string(),
  cancelsBookings: z.array(BlockPreviewBooking).optional().default([]),
});
// eslint-disable-next-line @typescript-eslint/no-redeclare -- the port's schema + type pair
export type BlockPreview = z.infer<typeof BlockPreview>;
