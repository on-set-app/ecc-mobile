// =============================================================================
// Applicants whose account was deleted (ecc-backend #86).
// -----------------------------------------------------------------------------
// A producer's view of an application carries talent.accountDeleted: true once
// the talent deleted their account; after the erase, displayName is "", with no
// photo, age or gender, and skillMatch is null. The app shows "Deleted account"
// as the name everywhere an applicant is named: the name is put in once, where
// the producer's applications are loaded (application-client.ts), so every
// screen that reads talent.displayName shows it. firstName() keeps it whole
// ("Shortlist Deleted account?" not "Shortlist Deleted?").
// No aliases here: Jest's logic project runs this file.
// =============================================================================

const WHOLE_NAMES = new Set<string>();

/** True for a label put in by nameDeletedApplicant, which firstName() keeps whole. */
export function isDeletedAccountName(name: string): boolean {
  return WHOLE_NAMES.has(name);
}

interface TalentWithDeletion {
  displayName: string;
  accountDeleted?: boolean | null;
}

/** The application with "Deleted account" (label) as the talent's name when their account is deleted. */
export function nameDeletedApplicant<A extends { talent: TalentWithDeletion | null }>(app: A, label: string): A {
  if (app.talent?.accountDeleted !== true) return app;
  WHOLE_NAMES.add(label);
  return { ...app, talent: { ...app.talent, displayName: label } };
}
