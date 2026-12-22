import { z } from 'zod';

import { SafeMultiLineField, SafeOneLineField } from './safe-text';

// =============================================================================
// Support requests (contract B8; mirror of ecc-backend/src/shared/dto/support.ts).
// -----------------------------------------------------------------------------
// POST /v1/support { subject, message } → 201 SupportRequestView, the stored
// values: contact details in either field come back as `[hidden]`.
// =============================================================================

export const SUPPORT_SUBJECT_MIN = 3;
export const SUPPORT_SUBJECT_MAX = 120;
export const SUPPORT_MESSAGE_MIN = 10;
export const SUPPORT_MESSAGE_MAX = 2000;

export const CreateSupportRequestInputSchema = z.object({
  subject: SafeOneLineField(SUPPORT_SUBJECT_MIN, SUPPORT_SUBJECT_MAX),
  message: SafeMultiLineField(SUPPORT_MESSAGE_MIN, SUPPORT_MESSAGE_MAX),
});
export type CreateSupportRequestInput = z.infer<typeof CreateSupportRequestInputSchema>;

export const SupportRequestStatusValues = ['OPEN', 'RESOLVED'] as const;
export type SupportRequestStatus = (typeof SupportRequestStatusValues)[number];

export const SupportRequestViewSchema = z.object({
  id: z.string(),
  subject: z.string(),
  message: z.string(),
  status: z.enum(SupportRequestStatusValues),
  createdAt: z.string().datetime(),
});
export type SupportRequestView = z.infer<typeof SupportRequestViewSchema>;
