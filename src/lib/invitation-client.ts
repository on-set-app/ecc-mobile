import type {
  CreateInvitationInput,
  InvitationListResult,
  InvitationView,
  ListInvitationsQuery,
} from '../shared/dto/invitation';
import { apiRequest } from './api';

// =============================================================================
// Invitation client SDK (Sprint 10 — invite-to-apply).
// -----------------------------------------------------------------------------
// Producer creates invitations; talent lists + declines them. Acceptance
// is implicit — the talent simply applies to the role, so there is no
// accept endpoint. Errors map to ApiError.code:
//   INVITATION_EXISTS       (409) — this talent was already invited to the role
//   INVITATION_NOT_ALLOWED  (403) — role closed / project not published /
//                                    producer doesn't own the role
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
  return apiRequest<InvitationView>(
    `/invitations/${encodeURIComponent(id)}/decline`,
    { method: 'POST' },
  );
}
