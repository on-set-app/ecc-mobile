// =============================================================================
// Legal document versions (ON-SET Phase 3).
// -----------------------------------------------------------------------------
// ⚠️ The shipped Terms/Privacy copy is the design reference's PLACEHOLDER text
// ("Last updated 27 July 2026 — replace with the final reviewed legal copy
// before launch"). Consent rows stored against these versions honestly record
// consent to draft text. When reviewed legal copy lands: append the new
// version to KNOWN_LEGAL_VERSIONS (keep old entries so in-flight clients can
// still verify), point LEGAL_DOC_VERSIONS at it, and ship the re-consent
// interstitial for existing users.
// =============================================================================

export const LEGAL_DOC_VERSIONS = {
  TERMS: '2026-07-27-placeholder',
  PRIVACY: '2026-07-27-placeholder',
} as const satisfies Record<'TERMS' | 'PRIVACY', string>;

// Every version the API accepts in consent writes. Unknown versions are
// rejected (CONSENT_VERSION_UNKNOWN) so garbage can never be stored as a
// consent record.
export const KNOWN_LEGAL_VERSIONS: readonly string[] = ['2026-07-27-placeholder'];

/**
 * "I am 18 or older" on Create account (B1): sent as
 * `consent.ageConfirmationVersion` with every sign-up; the server knows
 * this version only (else 400 CONSENT_VERSION_UNKNOWN).
 */
export const AGE_CONFIRMATION_VERSION = '2026-12-21';

export function isKnownLegalVersion(version: string): boolean {
  return KNOWN_LEGAL_VERSIONS.includes(version);
}
