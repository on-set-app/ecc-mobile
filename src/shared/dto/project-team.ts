import { z } from 'zod';

import { PROJECT_INVITE_EMAIL_MAX_LENGTH } from '../constants/project-team';
import {
  ProjectInviteStatusValues,
  ProjectMemberPermissionValues,
  ProjectPermissionValues,
} from '../enums';

// =============================================================================
// Project team (UX phase B6) — mirrored from the backend.
// -----------------------------------------------------------------------------
//   GET    /v1/projects/:projectId/team                          TEAM_VIEW
//   POST   /v1/projects/:projectId/team/invites                  TEAM_MANAGE → 201 invite
//   POST   /v1/projects/:projectId/team/invites/:inviteId/resend TEAM_MANAGE → invite
//   DELETE /v1/projects/:projectId/team/invites/:inviteId        TEAM_MANAGE → 204
//   PATCH  /v1/projects/:projectId/team/members/:userId          TEAM_MANAGE → member
//   DELETE /v1/projects/:projectId/team/members/:userId          TEAM_MANAGE, or `me`: TEAM_LEAVE → 204
//   GET    /v1/project-invites/me                                pending invites to my email
//   POST   /v1/project-invites/:inviteId/accept                  → ProjectView (myPermission)
//   POST   /v1/project-invites/:inviteId/decline                 → 204
//
// `name` on a person is their producer company name, never a contact name.
// =============================================================================

/** The `:userId` a member passes to leave a project. */
export const PROJECT_TEAM_ME = 'me';

/** Error codes of the team endpoints (contract §8). */
export const PROJECT_TEAM_ERROR_CODES = {
  PermissionDenied: 'PROJECT_PERMISSION_DENIED',
  OwnerUnavailable: 'PROJECT_OWNER_UNAVAILABLE',
  TeamFull: 'PROJECT_TEAM_FULL',
  InviteExists: 'PROJECT_INVITE_EXISTS',
  MemberExists: 'PROJECT_MEMBER_EXISTS',
  InviteNotPending: 'PROJECT_INVITE_NOT_PENDING',
  InviteSendLimit: 'PROJECT_INVITE_SEND_LIMIT',
  InviteEmailUnverified: 'PROJECT_INVITE_EMAIL_UNVERIFIED',
} as const satisfies Record<string, string>;

/** `params.reason` on 429 PROJECT_INVITE_SEND_LIMIT. */
export const PROJECT_INVITE_SEND_LIMIT_REASONS = {
  Daily: 'DAILY',
  Cooldown: 'COOLDOWN',
  MaxSends: 'MAX_SENDS',
} as const satisfies Record<string, string>;

export const ProjectTeamOwnerView = z.object({
  userId: z.string(),
  name: z.string(),
  logoUrl: z.string().nullable(),
  permission: z.literal('OWNER'),
});
// eslint-disable-next-line @typescript-eslint/no-redeclare -- the port\'s schema + type pair
export type ProjectTeamOwnerView = z.infer<typeof ProjectTeamOwnerView>;

export const ProjectTeamMemberView = z.object({
  userId: z.string(),
  name: z.string(),
  logoUrl: z.string().nullable(),
  permission: z.enum(ProjectMemberPermissionValues),
  joinedAt: z.string().datetime(),
  /** The owner's view only; absent for members. */
  email: z.string().optional(),
});
// eslint-disable-next-line @typescript-eslint/no-redeclare -- the port\'s schema + type pair
export type ProjectTeamMemberView = z.infer<typeof ProjectTeamMemberView>;

export const ProjectInviteView = z.object({
  id: z.string(),
  projectId: z.string(),
  email: z.string(),
  permission: z.enum(ProjectMemberPermissionValues),
  status: z.enum(ProjectInviteStatusValues),
  expiresAt: z.string().datetime(),
  lastSentAt: z.string().datetime(),
  sendCount: z.number().int(),
  respondedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
});
// eslint-disable-next-line @typescript-eslint/no-redeclare -- the port\'s schema + type pair
export type ProjectInviteView = z.infer<typeof ProjectInviteView>;

export const ProjectTeamView = z.object({
  projectId: z.string(),
  myPermission: z.enum(ProjectPermissionValues),
  maxTeamSize: z.number().int(),
  owner: ProjectTeamOwnerView,
  /** Ordered by joinedAt. */
  members: z.array(ProjectTeamMemberView),
  /** The owner's view only (PENDING, EXPIRED and DECLINED, newest first, ≤ 50); null for members. */
  invites: z.array(ProjectInviteView).nullable(),
});
// eslint-disable-next-line @typescript-eslint/no-redeclare -- the port\'s schema + type pair
export type ProjectTeamView = z.infer<typeof ProjectTeamView>;

export const CreateProjectInviteInput = z.object({
  email: z.string().trim().toLowerCase().email().max(PROJECT_INVITE_EMAIL_MAX_LENGTH),
  permission: z.enum(ProjectMemberPermissionValues),
});
// eslint-disable-next-line @typescript-eslint/no-redeclare -- the port\'s schema + type pair
export type CreateProjectInviteInput = z.infer<typeof CreateProjectInviteInput>;

export const UpdateProjectMemberInput = z.object({
  permission: z.enum(ProjectMemberPermissionValues),
});
// eslint-disable-next-line @typescript-eslint/no-redeclare -- the port\'s schema + type pair
export type UpdateProjectMemberInput = z.infer<typeof UpdateProjectMemberInput>;

/** One pending, unexpired invite to the caller's email. */
export const MyProjectInviteView = z.object({
  id: z.string(),
  projectId: z.string(),
  projectTitle: z.string(),
  ownerName: z.string(),
  ownerLogoUrl: z.string().nullable(),
  permission: z.enum(ProjectMemberPermissionValues),
  /** When the invite was created (a resend moves expiresAt only). */
  invitedAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
});
// eslint-disable-next-line @typescript-eslint/no-redeclare -- the port\'s schema + type pair
export type MyProjectInviteView = z.infer<typeof MyProjectInviteView>;

export const MyProjectInviteListResult = z.object({
  /** False: items is [] until the caller's email is verified. */
  emailVerified: z.boolean(),
  items: z.array(MyProjectInviteView),
});
// eslint-disable-next-line @typescript-eslint/no-redeclare -- the port\'s schema + type pair
export type MyProjectInviteListResult = z.infer<typeof MyProjectInviteListResult>;
