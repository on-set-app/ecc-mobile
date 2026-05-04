import { z } from 'zod';
import { VerificationKindValues, VerificationStatusValues } from '../enums';

// Mirrors ecc-backend/src/shared/dto/verification.ts. Manual sync.

export const CreateVerificationInput = z.object({
  kind: z.enum(VerificationKindValues),
  documentUrl: z.string().trim().url().max(2048),
  note: z.string().trim().max(500).optional(),
});
export type CreateVerificationInput = z.infer<typeof CreateVerificationInput>;

export const VerificationView = z.object({
  id: z.string(),
  kind: z.enum(VerificationKindValues),
  documentUrl: z.string(),
  note: z.string().nullable(),
  status: z.enum(VerificationStatusValues),
  reviewedAt: z.string().datetime().nullable(),
  reviewedBy: z.string().nullable(),
  expiresAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  rejectionReason: z.string().nullable(),
});
export type VerificationView = z.infer<typeof VerificationView>;
