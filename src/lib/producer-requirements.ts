import type { ProducerEntityType, VerificationKind } from '../shared/enums';

// =============================================================================
// Producer verification requirements — which documents are required, per
// entity type. Pure: no React, no api.ts.
// -----------------------------------------------------------------------------
// Owner decision (2026-12-17), replacing the SET2-CONTRACT.md §2.2 table: only
// the national ID is required, for every kind of producer account.
//   COMPANY     the representative's national ID (REPRESENTATIVE_ID, front
//               and back). Commercial Registry, Tax ID, business licence and
//               agency credentials are all optional.
//   INDIVIDUAL  their own ID: the national ID, or a passport in its place
//               (Didit can read either, so the one need keeps both kinds).
//
// This table is the app's fallback: it names the documents before anything
// is filed (the sign-up wizard, an empty checklist). The server stays the
// judge. `missingKinds` on GET /v1/verifications/me/summary is "the required
// kinds not yet filed or rejected" (SET2-CONTRACT.md §2.3), so a kind the
// server names there is shown as required even when this table says it is
// optional: the account can't be approved without it, and hiding that would
// be wrong. Once the server follows the same rule it never names them.
// =============================================================================

/** One need: a document, or (`kinds.length > 1`) any one of several. */
export interface ProducerRequirement {
  id: string;
  kinds: readonly VerificationKind[];
  required: boolean;
}

/** The individual's one need: their own ID, as a national ID or a passport. */
export const IDENTITY_REQUIREMENT_ID = 'IDENTITY';

const REQUIREMENTS: Record<ProducerEntityType, readonly ProducerRequirement[]> = {
  COMPANY: [
    { id: 'REPRESENTATIVE_ID', kinds: ['REPRESENTATIVE_ID'], required: true },
    { id: 'COMMERCIAL_REGISTRY', kinds: ['COMMERCIAL_REGISTRY'], required: false },
    { id: 'TAX_ID', kinds: ['TAX_ID'], required: false },
    { id: 'BUSINESS_LICENSE', kinds: ['BUSINESS_LICENSE'], required: false },
    { id: 'AGENCY_CREDENTIALS', kinds: ['AGENCY_CREDENTIALS'], required: false },
  ],
  INDIVIDUAL: [{ id: IDENTITY_REQUIREMENT_ID, kinds: ['NATIONAL_ID', 'PASSPORT'], required: true }],
};

/** Every document this kind of account is verified with, the required one first. */
export function producerRequirements(entityType: ProducerEntityType): readonly ProducerRequirement[] {
  return REQUIREMENTS[entityType];
}

/** The kinds that meet a required need, in the app's own rule. */
export function requiredProducerKinds(entityType: ProducerEntityType): VerificationKind[] {
  return REQUIREMENTS[entityType].filter((r) => r.required).flatMap((r) => [...r.kinds]);
}

/**
 * Whether a need is required on this account: by the app's rule, or because
 * the server's `missingKinds` names one of its kinds.
 */
export function isRequirementRequired(
  requirement: ProducerRequirement,
  missingKinds: readonly VerificationKind[],
): boolean {
  return requirement.required || requirement.kinds.some((kind) => missingKinds.includes(kind));
}

/**
 * The requirements as this account sees them: the app's table, with any need
 * the server still names promoted to required. Order is kept.
 */
export function effectiveProducerRequirements(
  entityType: ProducerEntityType,
  missingKinds: readonly VerificationKind[],
): ProducerRequirement[] {
  return REQUIREMENTS[entityType].map((requirement) => ({
    ...requirement,
    required: isRequirementRequired(requirement, missingKinds),
  }));
}
