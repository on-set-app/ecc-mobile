// =============================================================================
// The route to a talent profile — one builder for every entry point (Discover,
// Application detail), so the id each one passes is testable.
//
// The id is always the TalentProfile id: ecc-backend #33 confirms that
// TalentSearchRow.id, ApplicationView.talentId and ApplicationTalentPreview.id
// are all TalentProfile ids. A User id answers a plain 404.
//
// No `from` param any more: the server now says why a profile won't open
// (TALENT_PROFILE_UNAVAILABLE vs a plain NOT_FOUND), so the entry point no
// longer changes what a 404 reads (profile-load-error.ts).
// =============================================================================

export const TALENT_PROFILE_PATHNAME = '/profiles/talent/[id]';

/** Route to the talent profile screen for a TalentProfile id. */
export function talentProfileHref(talentProfileId: string): {
  pathname: typeof TALENT_PROFILE_PATHNAME;
  params: { id: string };
} {
  return { pathname: TALENT_PROFILE_PATHNAME, params: { id: talentProfileId } };
}
