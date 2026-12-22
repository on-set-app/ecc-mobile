// =============================================================================
// Search plan seams: which parts of the approved talent and role search the
// server answers today.
// -----------------------------------------------------------------------------
// The plan's filters that need server work are built in the app behind these
// switches. Each one is off until the server contract for it lands; then
// only the switch (and nothing in the screens) changes. While a switch is
// off its control is hidden and its query key is never sent, so no filter
// on screen is one the server ignores.
//
// The switches are static today; when they are on and the server turns out
// to be older (no count route), capsAfterCountProbe turns them off again.
//
// EXPO_PUBLIC_SEARCH_SEAMS=1 turns every switch on in a development build,
// to try the controls against a server that has them.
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

/**
 * An older server (spec: hide the new rows, don't fail). Today's server
 * ignores query keys it does not know, so a search cannot tell; the count
 * route can: a server without GET /v1/talents/count (404) is taken to have
 * none of the seams, and the sheet drops their rows.
 */
export function capsAfterCountProbe(caps: TalentSearchCaps, countRouteMissing: boolean): TalentSearchCaps {
  return countRouteMissing ? TALENT_SEARCH_CAPS_TODAY : caps;
}

/** The development switch (a literal read, so Expo inlines it). */
function seamsPreview(): boolean {
  return process.env.EXPO_PUBLIC_SEARCH_SEAMS === '1';
}

export function talentSearchCaps(preview: boolean = seamsPreview()): TalentSearchCaps {
  return preview ? TALENT_SEARCH_CAPS_ALL : TALENT_SEARCH_CAPS_TODAY;
}

export function roleSearchCaps(preview: boolean = seamsPreview()): RoleSearchCaps {
  return preview ? ROLE_SEARCH_CAPS_ALL : ROLE_SEARCH_CAPS_TODAY;
}
