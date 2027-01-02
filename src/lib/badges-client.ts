import type { BadgesSeenTab } from './badges';
import { apiRequest } from './api';

// =============================================================================
// Notification counts client (GET /v1/me/badges, POST /v1/me/badges/seen).
// -----------------------------------------------------------------------------
// Both answer { messages, roles, today, projects }; read it with readBadges
// (./badges), which takes anything malformed as no count. An older server has
// neither route and answers 404: src/store/badges.ts then shows no badges.
// =============================================================================

export function getMyBadges(): Promise<unknown> {
  return apiRequest<unknown>('/me/badges', { method: 'GET' });
}

/**
 * A list was opened: {tab:"roles"} for the talent's invitations, {tab:
 * "projects", roleId?} for a producer's applicants (the board's
 * markApplicationsSeen already clears those). Answers the fresh counts.
 */
export function markBadgesSeen(input: BadgesSeenTab): Promise<unknown> {
  return apiRequest<unknown>('/me/badges/seen', { method: 'POST', body: input });
}
