import { z } from 'zod';

import { ConsentsInput } from './consent';

// =============================================================================
// Reports + safety queue DTOs (mirror of ecc-backend/src/shared/dto/report.ts).
// Keep in lockstep with the backend.
// =============================================================================

export const ReportSubjectTypeValues = [
  'TALENT_PROFILE',
  'PRODUCER_PROFILE',
  'PROJECT',
  'MESSAGE',
] as const;
export type ReportSubjectType = (typeof ReportSubjectTypeValues)[number];

export const ReportReasonValues = [
  'SPAM',
  'HARASSMENT',
  'FAKE_PROFILE',
  'OFF_PLATFORM_CONTACT',
  'INAPPROPRIATE_CONTENT',
  'MINOR_SAFETY',
  'OTHER',
] as const;
export type ReportReason = (typeof ReportReasonValues)[number];

export const ReportStatusValues = ['OPEN', 'REVIEWING', 'RESOLVED', 'DISMISSED'] as const;
export type ReportStatus = (typeof ReportStatusValues)[number];

export const ReportPriorityValues = ['NORMAL', 'HIGH', 'URGENT'] as const;
export type ReportPriority = (typeof ReportPriorityValues)[number];

export const CreateReportInput = z.object({
  subjectType: z.enum(ReportSubjectTypeValues),
  subjectId: z.string().trim().min(1).max(64),
  reason: z.enum(ReportReasonValues),
  notes: z.string().trim().max(1000).optional(),
  // Contract B5: REPORT_GOOD_FAITH, sent only when ticked.
  consents: ConsentsInput.optional(),
});
export type CreateReportInput = z.infer<typeof CreateReportInput>;

export const ReportView = z.object({
  id: z.string(),
  subjectType: z.enum(ReportSubjectTypeValues),
  subjectId: z.string(),
  reason: z.enum(ReportReasonValues),
  notes: z.string().nullable(),
  flagged: z.boolean(),
  status: z.enum(ReportStatusValues),
  priority: z.enum(ReportPriorityValues),
  createdAt: z.string().datetime(),
  resolvedAt: z.string().datetime().nullable(),
  resolutionNote: z.string().nullable(),
});
export type ReportView = z.infer<typeof ReportView>;
