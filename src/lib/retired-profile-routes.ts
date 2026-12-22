// =============================================================================
// Retired profile routes — where an old link to a profile page lands now.
// -----------------------------------------------------------------------------
// The trust checks page (/trust-checks, P-12) was retired with the profile
// redesign (2026-12): the profile's own "Reviews & trust" panel says what it
// said. Old links still exist (notices, pushes, an open stack from an older
// build): the owner's (no id) opens My profile, a viewer's (`?id=`) opens
// that talent's profile. Pure and tested; app/trust-checks.tsx renders it
// and src/lib/notice-route.ts folds notices to it.
// =============================================================================

export const RETIRED_TRUST_CHECKS_ROUTE = '/trust-checks';

/** The talent's own profile (the Profile tab). */
export const OWN_PROFILE_ROUTE = '/(tabs)/me';

/** Where the retired trust checks page sends a link, by the talent id it named. */
export function retiredTrustChecksLanding(id: string | null | undefined): string {
  const talent = typeof id === 'string' ? id.trim() : '';
  return talent.length > 0 ? `/profiles/talent/${encodeURIComponent(talent)}` : OWN_PROFILE_ROUTE;
}

/** The landing for a full route under /trust-checks (its `id` query read), or null for any other route. */
export function retiredTrustChecksRouteLanding(route: string): string | null {
  const base = RETIRED_TRUST_CHECKS_ROUTE;
  if (route !== base && !route.startsWith(`${base}/`) && !route.startsWith(`${base}?`)) return null;
  const query = route.indexOf('?');
  if (query < 0) return OWN_PROFILE_ROUTE;
  const params = new URLSearchParams(route.slice(query + 1));
  return retiredTrustChecksLanding(params.get('id'));
}
