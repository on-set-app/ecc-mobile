import { z } from 'zod';

import { CONSENT_VERSION_MAX_LENGTH, ConsentTickKinds, currentConsentVersion } from '../constants/consents';

import { ConsentsInput } from './consent';
import { SafeMultiLineField } from './safe-text';

// =============================================================================
// Reports + safety queue DTOs (mirror of ecc-backend/src/shared/dto/report.ts).
// Keep in lockstep with the backend.
// -----------------------------------------------------------------------------
// Two kinds of report (contract B8), a union on `subjectType`:
//   - targeted: one of the four subject types with its `subjectId`, any of
//     the targeted reasons, optional notes — exactly as before B8;
//   - GENERAL ("Report a concern" in Settings): no `subjectId`, one of five
//     reasons, notes of 10 to 1000 characters and the good-faith tick.
// =============================================================================

/** The subjects a targeted report names. */
export const ReportSubjectTypeValues = [
  'TALENT_PROFILE',
  'PRODUCER_PROFILE',
  'PROJECT',
  'MESSAGE',
] as const;
export type ReportSubjectType = (typeof ReportSubjectTypeValues)[number];

/** A report about no one subject (contract B8). */
export const GENERAL_REPORT_SUBJECT_TYPE = 'GENERAL';

/** The reasons a targeted report takes. */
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

/**
 * The five reasons a GENERAL report takes, in the Report a concern order.
 * SUSPICIOUS_CASTING and PRIVACY_CONCERN are GENERAL's only: a targeted
 * report with either is refused.
 */
export const GeneralReportReasonValues = [
  'SUSPICIOUS_CASTING',
  'HARASSMENT',
  'FAKE_PROFILE',
  'PRIVACY_CONCERN',
  'OTHER',
] as const;
export type GeneralReportReason = (typeof GeneralReportReasonValues)[number];

export const ReportStatusValues = ['OPEN', 'REVIEWING', 'RESOLVED', 'DISMISSED'] as const;
export type ReportStatus = (typeof ReportStatusValues)[number];

export const ReportPriorityValues = ['NORMAL', 'HIGH', 'URGENT'] as const;
export type ReportPriority = (typeof ReportPriorityValues)[number];

export const GENERAL_REPORT_NOTES_MIN = 10;
export const REPORT_NOTES_MAX = 1000;

/**
 * The good-faith tick a GENERAL report carries, at the version of the
 * wording the app shows (contract B5's REPORT_GOOD_FAITH). The kind and its
 * versions are kept in the consent constants, like every other tick.
 */
export const REPORT_GOOD_FAITH_CONSENT = {
  kind: ConsentTickKinds.ReportGoodFaith,
  version: currentConsentVersion(ConsentTickKinds.ReportGoodFaith),
} as const;

export const TargetedReportInputSchema = z.object({
  subjectType: z.enum(ReportSubjectTypeValues),
  subjectId: z.string().trim().min(1).max(64),
  reason: z.enum(ReportReasonValues),
  notes: z.string().trim().max(REPORT_NOTES_MAX).optional(),
  // Contract B5: REPORT_GOOD_FAITH, sent only when ticked.
  consents: ConsentsInput.optional(),
});
export type TargetedReportInput = z.infer<typeof TargetedReportInputSchema>;

export const GeneralReportInputSchema = z
  .object({
    subjectType: z.literal(GENERAL_REPORT_SUBJECT_TYPE),
    reason: z.enum(GeneralReportReasonValues),
    notes: SafeMultiLineField(GENERAL_REPORT_NOTES_MIN, REPORT_NOTES_MAX),
    consents: z
      .array(
        z.object({
          kind: z.literal(REPORT_GOOD_FAITH_CONSENT.kind),
          version: z.string().min(1).max(CONSENT_VERSION_MAX_LENGTH),
        }),
      )
      .length(1),
  })
  // A GENERAL report names no subject: the server refuses even a null subjectId.
  .strict();
export type GeneralReportInput = z.infer<typeof GeneralReportInputSchema>;

export const CreateReportInput = z.discriminatedUnion('subjectType', [
  TargetedReportInputSchema,
  GeneralReportInputSchema,
]);
export type CreateReportInput = z.infer<typeof CreateReportInput>;

export const ReportView = z.object({
  id: z.string(),
  subjectType: z.enum([...ReportSubjectTypeValues, GENERAL_REPORT_SUBJECT_TYPE]),
  /** Null on a GENERAL report only. */
  subjectId: z.string().nullable(),
  reason: z.enum([...ReportReasonValues, 'SUSPICIOUS_CASTING', 'PRIVACY_CONCERN']),
  notes: z.string().nullable(),
  flagged: z.boolean(),
  status: z.enum(ReportStatusValues),
  priority: z.enum(ReportPriorityValues),
  createdAt: z.string().datetime(),
  resolvedAt: z.string().datetime().nullable(),
  resolutionNote: z.string().nullable(),
});
export type ReportView = z.infer<typeof ReportView>;
