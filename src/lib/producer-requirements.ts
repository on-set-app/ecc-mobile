import type { ProducerEntityType, VerificationKind } from '../shared/enums';

// =============================================================================
// Producer verification requirements — which documents are required, per
// entity type. Pure: no React, no api.ts.
// -----------------------------------------------------------------------------
// Owner decision (2026-12-17), "national ID only", replacing the
// SET2-CONTRACT.md §2.2 table for every kind of producer account:
//   COMPANY     the representative's national ID (REPRESENTATIVE_ID, front
//               and back). Commercial Registry, Tax ID, business licence and
//               agency credentials are optional.
//   INDIVIDUAL  their own national ID (NATIONAL_ID, front and back). A
//               passport no longer counts in its place; one filed earlier is
//               still listed with the earlier checks, never as this need.
//
// The server's list wins. `missingKinds` on GET /v1/verifications/me/summary
// is "the required kinds not yet filed or rejected" (SET2-CONTRACT.md §2.3),
// so every kind it names that this account can file is shown as required
// (effectiveProducerRequirements). This table is the fallback for what that
// list can't say: what to name before anything is filed (the sign-up wizard,
// a summary that names nothing, a server without the summary) and which of
// the account's documents are required once they are filed.
// =============================================================================

/** One need: a document, or (`kinds.length > 1`) any one of several. */
export interface ProducerRequirement {
  id: string;
  kinds: readonly VerificationKind[];
  required: boolean;
}

/** The individual's one need: their own national ID (Didit or an upload). */
export const IDENTITY_REQUIREMENT_ID = 'IDENTITY';

const REQUIREMENTS: Record<ProducerEntityType, readonly ProducerRequirement[]> = {
  COMPANY: [
    { id: 'REPRESENTATIVE_ID', kinds: ['REPRESENTATIVE_ID'], required: true },
    { id: 'COMMERCIAL_REGISTRY', kinds: ['COMMERCIAL_REGISTRY'], required: false },
    { id: 'TAX_ID', kinds: ['TAX_ID'], required: false },
    { id: 'BUSINESS_LICENSE', kinds: ['BUSINESS_LICENSE'], required: false },
    { id: 'AGENCY_CREDENTIALS', kinds: ['AGENCY_CREDENTIALS'], required: false },
  ],
  INDIVIDUAL: [{ id: IDENTITY_REQUIREMENT_ID, kinds: ['NATIONAL_ID'], required: true }],
};

/** Every document this kind of account is verified with, the required one first. */
export function producerRequirements(entityType: ProducerEntityType): readonly ProducerRequirement[] {
  return REQUIREMENTS[entityType];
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
 * The requirements as this account sees them: the app's table with every
 * need the server names promoted to required, then a required need of its
 * own for each kind the server names that the table does not list (a retired
 * kind, say), in the server's order, so a blocker is never hidden.
 *
 * `fileable` is every kind this account may file. A named kind outside it is
 * dropped: the form could not take it. That is how an older server's
 * "national ID or passport" reads for an individual: the national ID is the
 * need, the passport no longer counts.
 */
export function effectiveProducerRequirements(
  entityType: ProducerEntityType,
  missingKinds: readonly VerificationKind[],
  fileable: readonly VerificationKind[],
): ProducerRequirement[] {
  const listed = REQUIREMENTS[entityType].map((requirement) => ({
    ...requirement,
    required: isRequirementRequired(requirement, missingKinds),
  }));
  const known = new Set(listed.flatMap((r) => r.kinds));
  const named = [...new Set(missingKinds)]
    .filter((kind) => !known.has(kind) && fileable.includes(kind))
    .map((kind) => ({ id: kind, kinds: [kind], required: true }));
  return [...listed, ...named];
}

/**
 * Kinds the server names that this account can't file (an individual's
 * passport). They are not offered; the checklist reports them so a page with
 * nothing left to do can point to support.
 */
export function unfileableMissingKinds(
  missingKinds: readonly VerificationKind[],
  fileable: readonly VerificationKind[],
): VerificationKind[] {
  return [...new Set(missingKinds)].filter((kind) => !fileable.includes(kind));
}
