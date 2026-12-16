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
 * Offers and tape requests are read whole, page by page (collectPages), so
 * the oldest offer and the nearest deadline are never on an unread page.
 * 50 a page is the API maximum for both; 3 pages bound the screen's cost.
 */
export const HOME_LIST_PAGE_LIMIT = 50;
export const HOME_LIST_MAX_PAGES = 3;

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

/** A requested tape whose deadline has passed (it is still open to send). */
export function tapeIsOverdue(request: TapeRequestView, now: Date = new Date()): boolean {
  return request.dueAt !== null && new Date(request.dueAt).getTime() < now.getTime();
}

/**
 * The "Tapes requested N" row: alone when no Tape due card shows, and next
 * to the card when more than the one tape on it is waiting.
 */
export function showTapesRequestedRow(tapesRequested: number, tapeDueShown: boolean): boolean {
  return tapeDueShown ? tapesRequested > 1 : tapesRequested > 0;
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
  /** One-time prompt cards (round 4 set 3); optional for older callers. */
  prompts?: number;
}

/** True when no section has anything: the screen shows its one empty state. */
export function isTalentHomeEmpty(content: TalentHomeContent): boolean {
  return (
    content.offers === 0 &&
    !content.nextShoot &&
    !content.tapeDue &&
    content.invitations === 0 &&
    !content.nextDeadline &&
    content.roles === 0 &&
    (content.prompts ?? 0) === 0
  );
}
