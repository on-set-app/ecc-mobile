// =============================================================================
// The route to a talent profile and where it was opened from — pure, so the
// wiring is testable. `from` tells the profile screen the talent existed a
// moment ago (an application, a search row), which changes what a 404 says
// (profile-load-error.ts).
// =============================================================================

export const TALENT_PROFILE_PATHNAME = '/profiles/talent/[id]';

/**
 * `from` route param on /profiles/talent/[id]: where the producer came from,
 * when that tells us the profile exists.
 */
export const PROFILE_OPENED_FROM = {
  APPLICATION: 'application',
  SEARCH: 'search',
} as const;

export type ProfileOpenedFrom = (typeof PROFILE_OPENED_FROM)[keyof typeof PROFILE_OPENED_FROM];

const OPENED_FROM_VALUES: readonly string[] = Object.values(PROFILE_OPENED_FROM);

/**
 * The `from` route param as a known entry point, or undefined. Expo Router
 * hands a repeated param over as an array: the first value counts.
 */
export function readOpenedFrom(
  param: string | string[] | undefined,
): ProfileOpenedFrom | undefined {
  const value = Array.isArray(param) ? param[0] : param;
  return value !== undefined && OPENED_FROM_VALUES.includes(value)
    ? (value as ProfileOpenedFrom)
    : undefined;
}

/** Route to the talent profile screen, tagged with where it was opened from. */
export function talentProfileHref(
  talentId: string,
  from?: ProfileOpenedFrom,
): { pathname: typeof TALENT_PROFILE_PATHNAME; params: { id: string; from?: ProfileOpenedFrom } } {
  return {
    pathname: TALENT_PROFILE_PATHNAME,
    params: from === undefined ? { id: talentId } : { id: talentId, from },
  };
}
