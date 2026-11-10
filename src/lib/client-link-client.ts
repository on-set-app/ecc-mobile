import type {
  ClientLinkDetail,
  ClientLinkListResult,
  ClientLinkView,
  CreateClientLinkInput,
  UpdateClientLinkInput,
} from '../shared/dto/client-link';
import { apiRequest } from './api';

// =============================================================================
// Client links client (ON-SET 2, R-18) — the producer's shareable shortlists.
// -----------------------------------------------------------------------------
// Producer only; every call 404s unless the producer owns the project.
// Turning a link off is a PATCH, and so is its Undo (turn back on): the link
// must stop working the moment the producer says so, so nothing is held back.
// =============================================================================

function projectLinksPath(projectId: string): string {
  return `/projects/${encodeURIComponent(projectId)}/client-links`;
}

function linkPath(linkId: string): string {
  return `/client-links/${encodeURIComponent(linkId)}`;
}

/** The project's links, newest first. */
export function listClientLinks(projectId: string): Promise<ClientLinkListResult> {
  return apiRequest<ClientLinkListResult>(projectLinksPath(projectId), { method: 'GET' });
}

export function createClientLink(
  projectId: string,
  input: CreateClientLinkInput,
): Promise<ClientLinkView> {
  return apiRequest<ClientLinkView>(projectLinksPath(projectId), { method: 'POST', body: input });
}

/** One link with its people in order and the client's latest picks. */
export function getClientLink(linkId: string): Promise<ClientLinkDetail> {
  return apiRequest<ClientLinkDetail>(linkPath(linkId), { method: 'GET' });
}

export function updateClientLink(
  linkId: string,
  input: UpdateClientLinkInput,
): Promise<ClientLinkView> {
  return apiRequest<ClientLinkView>(linkPath(linkId), { method: 'PATCH', body: input });
}
