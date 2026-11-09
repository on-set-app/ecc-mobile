// =============================================================================
// Applications tab segments + the route param that selects one.
// -----------------------------------------------------------------------------
// Shared by the Applications tab, the /(tabs)/tapes alias and the studio
// screens that send the talent back to their tapes, so a deep link and the
// tab agree on the exact value.
// =============================================================================

export const APPLICATIONS_SEGMENT_PARAM = 'segment';

export const APPLICATIONS_SEGMENTS = {
  APPLIED: 'applications',
  INVITATIONS: 'invitations',
  TAPES: 'tapes',
} as const satisfies Record<string, string>;

export type ApplicationsSegment =
  (typeof APPLICATIONS_SEGMENTS)[keyof typeof APPLICATIONS_SEGMENTS];

export function isApplicationsSegment(value: unknown): value is ApplicationsSegment {
  return (
    typeof value === 'string' &&
    (Object.values(APPLICATIONS_SEGMENTS) as string[]).includes(value)
  );
}

/** Where the studio returns the talent: Applications, Tapes segment. */
export const TAPES_HOME_HREF = {
  pathname: '/(tabs)/applications',
  params: { [APPLICATIONS_SEGMENT_PARAM]: APPLICATIONS_SEGMENTS.TAPES },
} as const;
