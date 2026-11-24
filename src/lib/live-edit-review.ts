// =============================================================================
// Live-edit review — which edits to a PUBLISHED call send it back to review.
// -----------------------------------------------------------------------------
// Decision (QA 2026-11-02): any content change to a live project goes back to
// moderation — title, description, type, cover, city/governorate, adding a
// role, and a role's pay, gender, age, or (production round 2, decision 14)
// height / weight range. (Cover swaps are warned about on
// the cover card itself.) While it is in review the whole call is hidden from
// talent, so the producer is warned BEFORE saving, not told afterwards.
//
// Mirrors the server rule; the server is still the authority (the screen
// reads the returned status for the after-save message).
// =============================================================================

export interface ProjectPlaceFields {
  // Decision 6: a draft may have no location yet (null), and a create/patch
  // body may omit it (undefined). A published call always has both.
  readonly city?: string | null;
  readonly governorate?: string | null;
}

export interface ProjectReviewedFields extends ProjectPlaceFields {
  readonly title: string;
  readonly description: string;
  readonly type: string;
}

const place = (value: string | null | undefined): string => (value ?? '').trim();

/**
 * A place half the body does not send (undefined) stays as it is; null and
 * empty compare equal. A location is never cleared, only moved.
 */
const placeMoved = (before: string | null | undefined, after: string | null | undefined) =>
  after !== undefined && place(before) !== place(after);

/** Round 2: the location moved to the Dates & location step, which warns too. */
export function projectLocationNeedsReview(
  before: ProjectPlaceFields,
  after: ProjectPlaceFields,
): boolean {
  return placeMoved(before.city, after.city) || placeMoved(before.governorate, after.governorate);
}

export function projectEditNeedsReview(
  before: ProjectReviewedFields,
  after: ProjectReviewedFields,
): boolean {
  return (
    before.title.trim() !== after.title.trim() ||
    before.description.trim() !== after.description.trim() ||
    before.type !== after.type ||
    projectLocationNeedsReview(before, after)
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
  // Decision 14 — optional so a form that does not edit them yet compares
  // them as unchanged; undefined and null both mean "open".
  readonly heightMinCm?: number | null;
  readonly heightMaxCm?: number | null;
  readonly weightMinKg?: number | null;
  readonly weightMaxKg?: number | null;
}

const LOOK_FIELDS = ['heightMinCm', 'heightMaxCm', 'weightMinKg', 'weightMaxKg'] as const;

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
    paid(before) !== paid(after) ||
    LOOK_FIELDS.some((field) => (before[field] ?? null) !== (after[field] ?? null))
  );
}
