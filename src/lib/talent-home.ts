import type { DiscoverRoleView } from '../shared/dto/discovery';

import { hasShootEnded } from './discover-chips';

// =============================================================================
// Talent Today, round 4 (design canvas "Talent Home B, picked, no media").
// -----------------------------------------------------------------------------
// The decisions behind the dashboard, kept out of the screen so they can be
// tested: which roles to suggest, and whether the
// screen has nothing at all to say.
// =============================================================================

/** Role cards under "Roles for you". The Roles tab has the rest. */
export const HOME_ROLE_SUGGESTIONS = 3;
/** One feed page is enough to fill the suggestions after filtering. */
export const HOME_ROLE_FETCH_LIMIT = 10;
/**
 * Offers are read whole, page by page (collectPages), so the oldest offer is
 * never on an unread page. 50 a page is the API maximum; 3 pages bound the
 * screen's cost.
 */
export const HOME_LIST_PAGE_LIMIT = 50;
export const HOME_LIST_MAX_PAGES = 3;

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
    content.invitations === 0 &&
    !content.nextDeadline &&
    content.roles === 0 &&
    (content.prompts ?? 0) === 0
  );
}
