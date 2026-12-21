import { z } from 'zod';

import {
  CONSENT_KIND_MAX_LENGTH,
  CONSENT_VERSION_MAX_LENGTH,
  CONSENTS_MAX_ITEMS,
  ConsentTickKindValues,
} from '../constants/consents';

// =============================================================================
// Stored tick boxes (contract B5). Mirror of the backend's consent DTOs.
// =============================================================================

/**
 * One tick, as the four actions (apply, submit a project, send an offer,
 * file a report) and PUT /v1/me/plan take it in their optional `consents`.
 * The app only ever sends tick kinds; the server checks which kinds each
 * endpoint allows (400 CONSENT_KIND_NOT_ALLOWED) and that the version is
 * one the kind has had (400 CONSENT_VERSION_UNKNOWN).
 */
export const ConsentItemInput = z.object({
  kind: z.enum(ConsentTickKindValues),
  version: z.string().trim().min(1).max(CONSENT_VERSION_MAX_LENGTH),
});
export type ConsentItem = z.infer<typeof ConsentItemInput>;

/** The optional `consents` key. Omitted or `[]`: the action stores nothing. */
export const ConsentsInput = z
  .array(ConsentItemInput)
  .max(CONSENTS_MAX_ITEMS)
  .refine((items) => new Set(items.map((item) => item.kind)).size === items.length, {
    message: 'Each kind at most once',
  });

/** The body key the four actions share. */
export const WithConsentsInput = z.object({ consents: ConsentsInput.optional() });
export type WithConsents = z.infer<typeof WithConsentsInput>;

/**
 * One stored tick or legal acceptance on GET /v1/me/consents. `kind` and
 * `context.type` are plain strings on purpose: the list of kinds grows
 * (sign-up tick, guardian consent), and an unknown one must still parse so
 * the app can show it generically.
 */
export const MyConsentViewSchema = z.object({
  id: z.string(),
  kind: z.string().min(1).max(CONSENT_KIND_MAX_LENGTH),
  version: z.string(),
  locale: z.string(),
  acceptedAt: z.string(),
  context: z.object({ type: z.string(), id: z.string() }).nullable(),
});
export type MyConsentView = z.infer<typeof MyConsentViewSchema>;

/**
 * GET /v1/me/consents?cursor&limit (limit 1 to 50, default 20): newest
 * first, nextCursor null on the last page. The items are read one by one
 * (src/lib/my-consents.ts), so one malformed row never hides the rest.
 */
export const MY_CONSENTS_PAGE_LIMIT_MAX = 50;
export const MyConsentPageEnvelope = z.object({
  items: z.array(z.unknown()),
  nextCursor: z.string().nullable(),
});

export interface MyConsentPage {
  items: MyConsentView[];
  nextCursor: string | null;
}
