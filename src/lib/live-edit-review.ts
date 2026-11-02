// =============================================================================
// Live-edit review — which edits to a PUBLISHED call send it back to review.
// -----------------------------------------------------------------------------
// Decision (QA 2026-11-02): any content change to a live project goes back to
// moderation — title, description, cover, city, adding a role, and a role's
// pay, gender or age. While it is in review the whole call is hidden from
// talent, so the producer is warned BEFORE saving, not told afterwards.
//
// Mirrors the server rule; the server is still the authority (the screen
// reads the returned status for the after-save message).
// =============================================================================

export interface ProjectReviewedFields {
  readonly title: string;
  readonly description: string;
  readonly city: string;
  readonly governorate: string;
}

export function projectEditNeedsReview(
  before: ProjectReviewedFields,
  after: ProjectReviewedFields,
): boolean {
  return (
    before.title.trim() !== after.title.trim() ||
    before.description.trim() !== after.description.trim() ||
    before.city.trim() !== after.city.trim() ||
    before.governorate !== after.governorate
  );
}

export interface RoleReviewedFields {
  readonly title: string;
  readonly description: string;
  readonly gender: string | null;
  readonly ageMin: number | null;
  readonly ageMax: number | null;
  readonly payStatus: string;
  readonly payAmountEgp: number | null;
}

/** `before` is null when the role is new — adding a role is reviewed too. */
export function roleEditNeedsReview(
  before: RoleReviewedFields | null,
  after: RoleReviewedFields,
): boolean {
  if (!before) return true;
  const paid = (r: RoleReviewedFields) => (r.payStatus === 'PAID' ? r.payAmountEgp : null);
  return (
    before.title.trim() !== after.title.trim() ||
    before.description.trim() !== after.description.trim() ||
    before.gender !== after.gender ||
    before.ageMin !== after.ageMin ||
    before.ageMax !== after.ageMax ||
    before.payStatus !== after.payStatus ||
    paid(before) !== paid(after)
  );
}
