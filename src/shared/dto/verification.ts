import { z } from 'zod';

import {
  VERIFICATION_DOC_MAX_BYTES,
  VERIFICATION_REFERENCE_MAX_LENGTH,
} from '../constants/trust';
import {
  isVerificationLinkKind,
  isVerificationTwoSidedKind,
  VerificationKindValues,
  VerificationStatusValues,
} from '../enums';

// =============================================================================
// Mirrors ecc-backend/src/shared/dto/verification.ts. Manual sync.
// Shape parity, not byte parity — backend is zod v3, this tree is zod v4.
// -----------------------------------------------------------------------------
// ON-SET Phase 6 split verification evidence into two channels:
//
//   LINK kinds (PORTFOLIO_URL, REFERENCE) — a page the user already
//   publishes. We store a URL.
//
//   DOCUMENT kinds (FILM_SYNDICATE, COMMERCIAL_REGISTRY, NATIONAL_ID,
//   PASSPORT) — a scan. The client uploads it to a private key via
//   /verifications/upload-url and submits the KEY. There is no public URL
//   for an identity document, and the client is never given one.
// =============================================================================

export const VerificationDocContentTypeValues = [
  'image/jpeg',
  'image/png',
  'application/pdf',
] as const;

export const CreateVerificationDocUrlInput = z.object({
  contentType: z.enum(VerificationDocContentTypeValues),
  sizeBytes: z.number().int().positive().max(VERIFICATION_DOC_MAX_BYTES),
});
export type CreateVerificationDocUrlInput = z.infer<
  typeof CreateVerificationDocUrlInput
>;

/**
 * ⚠️ No `publicUrl`. The media pipeline's equivalent response has one; this
 * one does not, because an identity document must never acquire a permanent
 * link. Do not add the field to "match" the other upload flow.
 */
export const VerificationDocUrlView = z.object({
  key: z.string(),
  uploadUrl: z.string(),
  expiresAt: z.string(),
  headers: z.record(z.string(), z.string()),
});
export type VerificationDocUrlView = z.infer<typeof VerificationDocUrlView>;

export const CreateVerificationInput = z
  .object({
    kind: z.enum(VerificationKindValues),
    documentUrl: z.string().trim().url().max(2048).optional(),
    documentKey: z.string().trim().min(1).max(512).optional(),
    backKey: z.string().trim().min(1).max(512).optional(),
    note: z.string().trim().max(500).optional(),
  })
  .superRefine((value, ctx) => {
    const isLink = isVerificationLinkKind(value.kind);

    if (isLink) {
      if (!value.documentUrl) {
        ctx.addIssue({
          code: 'custom',
          path: ['documentUrl'],
          message: `${value.kind} requires documentUrl`,
        });
      }
      if (value.documentKey || value.backKey) {
        ctx.addIssue({
          code: 'custom',
          path: ['documentKey'],
          message: `${value.kind} is a link kind and cannot carry an uploaded document`,
        });
      }
      return;
    }

    if (!value.documentKey) {
      ctx.addIssue({
        code: 'custom',
        path: ['documentKey'],
        message: `${value.kind} requires an uploaded document`,
      });
    }
    if (value.documentUrl) {
      ctx.addIssue({
        code: 'custom',
        path: ['documentUrl'],
        message: `${value.kind} is a document kind and cannot carry a public URL`,
      });
    }
    if (value.backKey && !isVerificationTwoSidedKind(value.kind)) {
      ctx.addIssue({
        code: 'custom',
        path: ['backKey'],
        message: `${value.kind} has no reverse side`,
      });
    }
  });
export type CreateVerificationInput = z.infer<typeof CreateVerificationInput>;

export const VerificationView = z.object({
  id: z.string(),
  kind: z.enum(VerificationKindValues),
  // Null for document kinds written since Phase 6.
  documentUrl: z.string().nullable(),
  // True while a stored scan still exists. The KEY is never on the wire.
  hasDocument: z.boolean(),
  documentDeletedAt: z.string().nullable(),
  note: z.string().nullable(),
  status: z.enum(VerificationStatusValues),
  reviewedAt: z.string().nullable(),
  reviewedBy: z.string().nullable(),
  expiresAt: z.string().nullable(),
  createdAt: z.string(),
  rejectionReason: z.string().nullable(),
  referenceNumber: z.string().max(VERIFICATION_REFERENCE_MAX_LENGTH).nullable(),
});
export type VerificationView = z.infer<typeof VerificationView>;
