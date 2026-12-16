import type { DiscoverRoleView } from '../shared/dto/discovery';
import type { TapeRequestView } from '../shared/dto/tape-request';
import { TapeRequestStatuses } from '../shared/enums';

import { hasShootEnded } from './discover-chips';

// =============================================================================
// Talent Today, round 4 (design canvas "Talent Home B, picked, no media").
// -----------------------------------------------------------------------------
// The decisions behind the dashboard, kept out of the screen so they can be
// tested: which tape is due next, which roles to suggest, and whether the
// screen has nothing at all to say.
// =============================================================================

/** Role cards under "Roles for you". The Roles tab has the rest. */
export const HOME_ROLE_SUGGESTIONS = 3;
/** One feed page is enough to fill the suggestions after filtering. */
export const HOME_ROLE_FETCH_LIMIT = 10;

/**
 * The open tape request with the nearest deadline, or null.
 *
 * Only REQUESTED rows with a `dueAt` count: a request with no deadline has
 * nothing to put on a "Tape due" card, and the Tapes segment still lists it.
 * An overdue request stays the answer (it is the most urgent), unless the
 * server already marked it expired.
 */
export function nextTapeDue(
  requests: readonly TapeRequestView[],
  now: Date = new Date(),
): TapeRequestView | null {
  const open = requests.filter(
    (r) =>
      r.status === TapeRequestStatuses.Requested &&
      r.dueAt !== null &&
      (r.expiresAt === null || new Date(r.expiresAt).getTime() > now.getTime()),
  );
  if (open.length === 0) return null;
  return [...open].sort((a, b) => (a.dueAt as string).localeCompare(b.dueAt as string))[0];
}

/**
 * Roles worth showing on Today: still open, not already applied to, and not
 * finished shooting. Feed order (best match first) is kept.
 */
export function homeRoleSuggestions(
  roles: readonly DiscoverRoleView[],
  max: number = HOME_ROLE_SUGGESTIONS,
): DiscoverRoleView[] {
  return roles
    .filter(
      (role) =>
        role.myApplicationStatus === null &&
        role.closedAt === null &&
        !hasShootEnded(role.project.shootEnd),
    )
    .slice(0, max);
}

export interface TalentHomeContent {
  offers: number;
  nextShoot: boolean;
  tapeDue: boolean;
  invitations: number;
  nextDeadline: boolean;
  roles: number;
}

/** True when no section has anything: the screen shows its one empty state. */
export function isTalentHomeEmpty(content: TalentHomeContent): boolean {
  return (
    content.offers === 0 &&
    !content.nextShoot &&
    !content.tapeDue &&
    content.invitations === 0 &&
    !content.nextDeadline &&
    content.roles === 0
  );
}
