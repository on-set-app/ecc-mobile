// =============================================================================
// Search plan seams: which parts of the approved talent and role search the
// server answers today.
// -----------------------------------------------------------------------------
// The plan's filters that need server work are built in the app behind these
// switches. While a switch is off its control is hidden and its query key is
// never sent, so no filter on screen is one the server ignores.
//
// Which server this is, is learnt once per app session (src/store/
// search-support.ts): GET /v1/talents/count with no filters. The count route
// ships with the rest of the plan (talent and roles alike), so:
//   * 404                      → an older server: TODAY's switches, both screens;
//   * any other answer (200, 400, 401, 403, 429, 5xx) or no connection
//                              → the plan's server: ALL the switches;
//   * no answer yet            → the new rows stay hidden (TODAY), so nothing
//                                appears and then vanishes.
// Only a 404 ever hides them: a refused, throttled or failing call says
// nothing about which server it is.
//
// EXPO_PUBLIC_SEARCH_SEAMS=0 forces the switches off and =1 forces them on,
// without the probe (a development build against a known server).
// =============================================================================

export interface TalentSearchCaps {
  /** Several cities, talent types, builds and hair colours at once (repeated keys). */
  readonly multiValue: boolean;
  /** Height from–to (heightMin, heightMax). */
  readonly heightRange: boolean;
  /** "Free on my dates" (freeFrom). */
  readonly freeFrom: boolean;
  /** "Has a showreel" (hasReel). */
  readonly hasReel: boolean;
  /** Skills, languages and dialects (skills, languages, dialects). */
  readonly skillsLanguages: boolean;
  /** Best fit / Recently active (sort). */
  readonly sort: boolean;
  /** "Might also fit" rows (includeMaybe; a row's missing). */
  readonly includeMaybe: boolean;
  /** GET /v1/talents/count: the Apply count and the no-results suggestions. */
  readonly count: boolean;
}

export interface RoleSearchCaps {
  /** Several cities and talent types at once (repeated keys). */
  readonly multiValue: boolean;
  /** "Only roles that fit my profile" (fitsMe). */
  readonly fitsMe: boolean;
}

/** What today's server takes: none of the seams. */
export const TALENT_SEARCH_CAPS_TODAY: TalentSearchCaps = {
  multiValue: false,
  heightRange: false,
  freeFrom: false,
  hasReel: false,
  skillsLanguages: false,
  sort: false,
  includeMaybe: false,
  count: false,
};

export const TALENT_SEARCH_CAPS_ALL: TalentSearchCaps = {
  multiValue: true,
  heightRange: true,
  freeFrom: true,
  hasReel: true,
  skillsLanguages: true,
  sort: true,
  includeMaybe: true,
  count: true,
};

export const ROLE_SEARCH_CAPS_TODAY: RoleSearchCaps = { multiValue: false, fitsMe: false };
export const ROLE_SEARCH_CAPS_ALL: RoleSearchCaps = { multiValue: true, fitsMe: true };

/** What the app knows about the server's search: not yet, the plan's, or older. */
export type SearchSupport = 'unknown' | 'plan' | 'older';

/** How the probe of GET /v1/talents/count ended. */
export type CountProbeResult =
  | { readonly kind: 'answered'; readonly status: number }
  | { readonly kind: 'offline' };

/** The probe's verdict: an older server only on a 404, the plan's on anything else. */
export function supportFromProbe(result: CountProbeResult): Exclude<SearchSupport, 'unknown'> {
  return result.kind === 'answered' && result.status === 404 ? 'older' : 'plan';
}

export function talentCapsFor(support: SearchSupport): TalentSearchCaps {
  return support === 'plan' ? TALENT_SEARCH_CAPS_ALL : TALENT_SEARCH_CAPS_TODAY;
}

export function roleCapsFor(support: SearchSupport): RoleSearchCaps {
  return support === 'plan' ? ROLE_SEARCH_CAPS_ALL : ROLE_SEARCH_CAPS_TODAY;
}

/** The development override, if set (a literal read, so Expo inlines it). */
export function seamsOverride(value: string | undefined = process.env.EXPO_PUBLIC_SEARCH_SEAMS): SearchSupport | null {
  if (value === '0') return 'older';
  if (value === '1') return 'plan';
  return null;
}
