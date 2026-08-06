import { z } from 'zod';
import { ProducerCompanyTypeValues } from '../enums';

export const CreateProducerProfileInput = z.object({
  companyName: z.string().trim().min(2).max(120),
  companyType: z.enum(ProducerCompanyTypeValues),
  city: z.string().trim().min(1),
  governorate: z.string().trim().min(1),
  website: z.string().url().optional(),
});
export type CreateProducerProfileInput = z.infer<typeof CreateProducerProfileInput>;

export const UpdateProducerProfileInput = CreateProducerProfileInput.partial();
export type UpdateProducerProfileInput = z.infer<typeof UpdateProducerProfileInput>;

export const ProducerPublicView = z.object({
  id: z.string(),
  companyName: z.string(),
  companyType: z.enum(ProducerCompanyTypeValues),
  city: z.string().nullable(),
  governorate: z.string(),
  website: z.string().url().nullable(),
  verified: z.boolean(),
  // Cached reputation. Null avg until the first rating lands (count 0)
  // so clients can hide the stars instead of showing a fake 0.0.
  ratingAvg: z.number().nullable(),
  ratingCount: z.number().int(),

  // --- Trust surfaces (ON-SET Phase 6) ---------------------------------
  // "Film Syndicate licence #4471 · checked 12 Jun 2026". Both null for a
  // producer verified before Phase 6 recorded reference numbers.
  referenceNumber: z.string().nullable(),
  verifiedAt: z.string().nullable(),
  projectsCount: z.number().int(),
  // Talent-reported, NOT platform-verified — copy must say so. Null below
  // the minimum sample; render "not enough data", never "0%".
  paidOnTimePct: z.number().int().min(0).max(100).nullable(),
});
export type ProducerPublicView = z.infer<typeof ProducerPublicView>;
