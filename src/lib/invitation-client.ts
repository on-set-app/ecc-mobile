import {
  InviteRolesViewSchema,
  type CreateInvitationInput,
  type InvitationListResult,
  type InvitationView,
  type InviteRolesView,
  type ListInvitationsQuery,
} from '../shared/dto/invitation';
import { apiRequest } from './api';
import { thenBadgesChanged } from './badge-events';

// =============================================================================
// Invitation client SDK (Sprint 10 — invite-to-apply).
// -----------------------------------------------------------------------------
// Producer creates invitations; talent lists + declines them. Acceptance
// is implicit — the talent simply applies to the role, so there is no
// accept endpoint. Errors map to ApiError.code:
//   INVITATION_NOT_ALLOWED  (403) — params.reason ALREADY_APPLIED |
//                                    ALREADY_INVITED | ROLE_NOT_OPEN, or none
//                                    (producer doesn't own the role)
//   INVITATION_EXISTS       (409) — older servers: already invited (now the
//                                    403 ALREADY_INVITED); still handled
//   INVITATION_NOT_PENDING  (409) — decline on an already-resolved invitation
// =============================================================================

export const INVITATION_ERROR_CODES = {
  Exists: 'INVITATION_EXISTS',
  NotAllowed: 'INVITATION_NOT_ALLOWED',
  NotPending: 'INVITATION_NOT_PENDING',
} as const satisfies Record<string, string>;

// ----- Producer surface ------------------------------------------------------

export function createInvitation(input: CreateInvitationInput): Promise<InvitationView> {
  return apiRequest<InvitationView>('/invitations', { method: 'POST', body: input });
}

/**
 * The producer's open roles, each with how this talent relates to it
 * (applied, invited, or neither). Feeds the invite sheet and the profile's
 * "Applied" state.
 */
export async function getInviteRoles(talentId: string): Promise<InviteRolesView> {
  const payload = await apiRequest<unknown>(
    `/invitations/roles?talentId=${encodeURIComponent(talentId)}`,
    { method: 'GET' },
  );
  return InviteRolesViewSchema.parse(payload);
}

// ----- Talent surface --------------------------------------------------------

export function listMyInvitations(
  query: Partial<ListInvitationsQuery> = {},
): Promise<InvitationListResult> {
  const search = new URLSearchParams();
  if (query.cursor) search.set('cursor', query.cursor);
  if (query.limit !== undefined) search.set('limit', String(query.limit));
  const qs = search.toString();
  return apiRequest<InvitationListResult>(`/invitations/me${qs ? `?${qs}` : ''}`, {
    method: 'GET',
  });
}

export function declineInvitation(id: string): Promise<InvitationView> {
  return thenBadgesChanged(
    apiRequest<InvitationView>(`/invitations/${encodeURIComponent(id)}/decline`, { method: 'POST' }),
  );
}
