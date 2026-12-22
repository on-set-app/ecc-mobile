import type { ApplicationView } from '../shared/dto/application';
import { ApplicationStatuses, type ApplicationStatus } from '../shared/enums';

// =============================================================================
// My applications' segments: All, Submitted and Offers.
//   all        every application, in progress first, then the closed ones
//   submitted  waiting on the producer: sent or shortlisted, no offer yet
//   offers     an offer or a booking stands on it (the booking is open)
// =============================================================================

export const MY_APPLICATIONS_SEGMENTS = {
  ALL: 'all',
  SUBMITTED: 'submitted',
  OFFERS: 'offers',
} as const;

export type MyApplicationsSegment =
  (typeof MY_APPLICATIONS_SEGMENTS)[keyof typeof MY_APPLICATIONS_SEGMENTS];

/** Applications that are over: they sit under "Closed". */
const CLOSED_STATUSES: ReadonlySet<ApplicationStatus> = new Set([
  ApplicationStatuses.REJECTED,
  ApplicationStatuses.WITHDRAWN,
]);

const WAITING_STATUSES: ReadonlySet<ApplicationStatus> = new Set([
  ApplicationStatuses.SUBMITTED,
  ApplicationStatuses.SHORTLISTED,
]);

export interface ApplicationGroup {
  readonly key: 'active' | 'closed';
  readonly items: readonly ApplicationView[];
}

/** An offer is out (or the talent is booked) on this application. */
export function hasOffer(app: ApplicationView): boolean {
  return app.activeBookingId !== null || app.status === ApplicationStatuses.BOOKED;
}

/**
 * The groups a segment shows, empty groups dropped. Only applications with
 * their role are listed (the row names the role).
 */
export function applicationGroups(
  items: readonly ApplicationView[],
  segment: MyApplicationsSegment,
): ApplicationGroup[] {
  const listed = items.filter((app) => app.role !== null);
  const picked =
    segment === MY_APPLICATIONS_SEGMENTS.SUBMITTED
      ? listed.filter((app) => WAITING_STATUSES.has(app.status) && !hasOffer(app))
      : segment === MY_APPLICATIONS_SEGMENTS.OFFERS
        ? listed.filter(hasOffer)
        : listed;
  const groups: ApplicationGroup[] = [
    { key: 'active', items: picked.filter((app) => !CLOSED_STATUSES.has(app.status)) },
    { key: 'closed', items: picked.filter((app) => CLOSED_STATUSES.has(app.status)) },
  ];
  return groups.filter((group) => group.items.length > 0);
}
