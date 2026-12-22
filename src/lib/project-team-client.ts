import type { ProjectView } from '../shared/dto/project';
import {
  PROJECT_TEAM_ME,
  type CreateProjectInviteInput,
  type MyProjectInviteListResult,
  type ProjectInviteView,
  type ProjectTeamMemberView,
  type ProjectTeamView,
} from '../shared/dto/project-team';
import type { ProjectMemberPermission } from '../shared/enums';
import { apiRequest } from './api';

// =============================================================================
// Project team client (UX phase B6). Producer only. The owner manages the
// team; members read it and may leave. A producer with no access gets the
// stranger's 404; a member without the permission 403
// PROJECT_PERMISSION_DENIED (src/lib/project-team.ts reads both).
// =============================================================================

const teamPath = (projectId: string) => `/projects/${encodeURIComponent(projectId)}/team`;
const invitePath = (projectId: string, inviteId: string) =>
  `${teamPath(projectId)}/invites/${encodeURIComponent(inviteId)}`;
const memberPath = (projectId: string, userId: string) =>
  `${teamPath(projectId)}/members/${encodeURIComponent(userId)}`;

/** The owner, the members and (the owner's view only) the invites. */
export function getProjectTeam(projectId: string): Promise<ProjectTeamView> {
  return apiRequest<ProjectTeamView>(teamPath(projectId), { method: 'GET' });
}

/** 201. The same answer whether or not the address has an account. */
export function inviteToProject(projectId: string, input: CreateProjectInviteInput): Promise<ProjectInviteView> {
  return apiRequest<ProjectInviteView>(`${teamPath(projectId)}/invites`, { method: 'POST', body: input });
}

/** A pending (live or expired) invite: sent again, 14 more days. */
export function resendProjectInvite(projectId: string, inviteId: string): Promise<ProjectInviteView> {
  return apiRequest<ProjectInviteView>(`${invitePath(projectId, inviteId)}/resend`, { method: 'POST', body: {} });
}

/** 204; repeating it on a revoked invite is 204 too. */
export function revokeProjectInvite(projectId: string, inviteId: string): Promise<void> {
  return apiRequest<void>(invitePath(projectId, inviteId), { method: 'DELETE' });
}

export function updateProjectMember(
  projectId: string,
  userId: string,
  permission: ProjectMemberPermission,
): Promise<ProjectTeamMemberView> {
  return apiRequest<ProjectTeamMemberView>(memberPath(projectId, userId), {
    method: 'PATCH',
    body: { permission },
  });
}

/** The owner removes a member. Their notes and messages stay. */
export function removeProjectMember(projectId: string, userId: string): Promise<void> {
  return apiRequest<void>(memberPath(projectId, userId), { method: 'DELETE' });
}

/** A member leaves (the owner cannot: 403 PROJECT_PERMISSION_DENIED). */
export function leaveProject(projectId: string): Promise<void> {
  return removeProjectMember(projectId, PROJECT_TEAM_ME);
}

/** Pending, unexpired invites to the caller's verified email, newest first. */
export function listMyProjectInvites(): Promise<MyProjectInviteListResult> {
  return apiRequest<MyProjectInviteListResult>('/project-invites/me', { method: 'GET' });
}

/** Joins the project: the answer is the project, with myPermission. */
export function acceptProjectInvite(inviteId: string): Promise<ProjectView> {
  return apiRequest<ProjectView>(`/project-invites/${encodeURIComponent(inviteId)}/accept`, {
    method: 'POST',
    body: {},
  });
}

export function declineProjectInvite(inviteId: string): Promise<void> {
  return apiRequest<void>(`/project-invites/${encodeURIComponent(inviteId)}/decline`, {
    method: 'POST',
    body: {},
  });
}
