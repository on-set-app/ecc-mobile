import type { HubView } from '../shared/dto/hub';
import { apiRequest } from './api';

// =============================================================================
// Hub client (ON-SET Phase 8).
// -----------------------------------------------------------------------------
// One call, one screen. `GET /v1/talents/me/hub` is the first request a talent
// makes on opening the app and it answers the whole home screen — next shoot,
// next deadline, pending invitations, four counters — because a home screen
// that paints in five stages reads as a broken app rather than a fast one.
//
// There is no `:talentId` variant by design: the hub is always the caller's
// own work. Producers have no hub; this route 403s for them.
// =============================================================================

/**
 * Errors worth handling at the call site:
 *   NOT_FOUND (404) — the signed-in user has no talent profile yet. Route the
 *                     user to profile creation rather than showing an error;
 *                     it is a first-run state, not a failure.
 *   403             — a producer hit a talent-only route.
 */
export function getHub(): Promise<HubView> {
  return apiRequest<HubView>('/talents/me/hub', { method: 'GET' });
}
