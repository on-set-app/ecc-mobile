import { z } from 'zod';

import { ProjectTypeValues } from '../enums';

import { ProducerPublicView } from './producer';
import { TalentPublicView } from './talent';

// =============================================================================
// Credits & Productions — public profile work history.
// -----------------------------------------------------------------------------
// Mirror of ecc-backend/src/shared/dto/credits.ts. Source-of-truth lives on
// the backend; this file must stay in lockstep with it.
//
// One COMPLETED booking projects to two views:
//   - CreditView      : a row on the talent's profile  ("I was in this")
//   - ProductionView  : a row on the producer's profile ("we made this")
// =============================================================================

export const CreditView = z.object({
  bookingId: z.string(),
  projectId: z.string(),
  projectTitle: z.string(),
  projectType: z.enum(ProjectTypeValues),
  /** Round 4 set 3 (§3.3). Absent on an older server. */
  projectTypeKey: z.string().optional(),
  roleTitle: z.string(),
  producerId: z.string(),
  producerCompanyName: z.string(),
  producerVerified: z.boolean(),
  completedAt: z.string().datetime(),
});
export type CreditView = z.infer<typeof CreditView>;

export const ProductionView = z.object({
  projectId: z.string(),
  projectTitle: z.string(),
  projectType: z.enum(ProjectTypeValues),
  /** Round 4 set 3 (§3.3). Absent on an older server. */
  projectTypeKey: z.string().optional(),
  city: z.string(),
  talentCount: z.number().int().nonnegative(),
  lastCompletedAt: z.string().datetime(),
});
export type ProductionView = z.infer<typeof ProductionView>;

export const TalentPublicProfile = TalentPublicView.extend({
  credits: z.array(CreditView),
  creditsTotal: z.number().int().nonnegative(),
});
export type TalentPublicProfile = z.infer<typeof TalentPublicProfile>;

export const ProducerPublicProfile = ProducerPublicView.extend({
  city: z.string(),
  memberSince: z.string().datetime(),
  productions: z.array(ProductionView),
  productionsTotal: z.number().int().nonnegative(),
});
export type ProducerPublicProfile = z.infer<typeof ProducerPublicProfile>;

export const CreditList = z.object({
  items: z.array(CreditView),
  nextCursor: z.string().nullable(),
});
export type CreditList = z.infer<typeof CreditList>;

export const CreditListQuery = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type CreditListQuery = z.infer<typeof CreditListQuery>;
