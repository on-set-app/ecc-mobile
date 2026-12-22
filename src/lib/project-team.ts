import {
  PROJECT_INVITE_MAX_SENDS,
  PROJECT_INVITE_RESEND_COOLDOWN_SECONDS,
  PROJECT_INVITES_PER_DAY,
  PROJECT_TEAM_MAX,
  projectPermissionAllows,
} from '../shared/constants/project-team';
import type { ApplicationNoteView } from '../shared/dto/application-note';
import type { MessageView } from '../shared/dto/messaging';
import {
  PROJECT_INVITE_SEND_LIMIT_REASONS,
  PROJECT_TEAM_ERROR_CODES,
  type ProjectInviteView,
  type ProjectTeamView,
} from '../shared/dto/project-team';
import {
  ProjectInviteStatuses,
  ProjectPermissions,
  type MessageSide,
  type ProjectAction,
  type ProjectMemberPermission,
  type ProjectPermission,
} from '../shared/enums';
import { API_ERROR_AUDIENCES, apiErrorCopy, type ApiErrorTranslate } from './api-error-copy';

// =============================================================================
// Project team (UX phase B6) — the pure half of the team screens, the
// permission gates on the project screens, team notes and teammates'
// messages. No React, so it is tested in node.
// =============================================================================

/** The order the role picker and the change-role menu list permissions in. */
export const MEMBER_PERMISSION_ORDER: readonly ProjectMemberPermission[] = ['EDITOR', 'REVIEWER', 'VIEWER'];

// -----------------------------------------------------------------------------
// Permissions
// -----------------------------------------------------------------------------

/**
 * The caller's permission on a loaded project. A server without teams sends
 * no `myPermission`; there every project the producer can open is their own.
 */
export function projectPermissionOf(project: { myPermission?: ProjectPermission }): ProjectPermission {
  return project.myPermission ?? ProjectPermissions.Owner;
}

/**
 * Whether the caller may take `action` on the project. A project not loaded
 * yet (or that failed to load) allows nothing gated: missing myPermission
 * means owner only on a project the server actually sent.
 */
export function projectAllows(
  project: { myPermission?: ProjectPermission } | null | undefined,
  action: ProjectAction,
): boolean {
  if (!project) return false;
  return projectPermissionAllows(projectPermissionOf(project), action);
}

/**
 * Whether the thread screen offers Pin / Unpin. The producer side's pin is
 * the project owner's inbox state: a teammate's pin is a server no-op (and
 * their thread reads pinned false), so only the OWNER sees the action. The
 * talent's pin is their own. Until the project has loaded, or when its read
 * failed, there is no project context and the action stays as before; a
 * server without teams sends no myPermission, which means the owner.
 */
export function threadPinAllowed(
  viewerSide: MessageSide,
  project: { myPermission?: ProjectPermission } | null | undefined,
): boolean {
  if (viewerSide !== 'PRODUCER' || !project) return true;
  return projectPermissionOf(project) === ProjectPermissions.Owner;
}

function errorCode(err: unknown): string | undefined {
  if (typeof err !== 'object' || err === null) return undefined;
  const code = (err as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
}

function errorParams(err: unknown): Record<string, unknown> {
  if (typeof err !== 'object' || err === null) return {};
  const params = (err as { params?: unknown }).params;
  return typeof params === 'object' && params !== null ? (params as Record<string, unknown>) : {};
}

/**
 * The server refused because of the caller's standing on the project: their
 * permission does not allow it (a stale screen: the owner changed it), or
 * the owner's account is on hold. The screen says so and reads again.
 */
export function isProjectTeamRefusal(err: unknown): boolean {
  const code = errorCode(err);
  return code === PROJECT_TEAM_ERROR_CODES.PermissionDenied || code === PROJECT_TEAM_ERROR_CODES.OwnerUnavailable;
}

const NOT_FOUND_STATUS = 404;

/**
 * After a refused team write, whether the team on screen is stale and must
 * be read again: the caller's standing changed, the invite was already
 * answered, the team filled up, or the member, the invite or the caller's
 * access is gone (404).
 */
export function teamWriteNeedsRefresh(err: unknown): boolean {
  const code = errorCode(err);
  if (isProjectTeamRefusal(err)) return true;
  if (code === PROJECT_TEAM_ERROR_CODES.InviteNotPending || code === PROJECT_TEAM_ERROR_CODES.TeamFull) return true;
  return typeof err === 'object' && err !== null && (err as { status?: unknown }).status === NOT_FOUND_STATUS;
}

// -----------------------------------------------------------------------------
// Invites
// -----------------------------------------------------------------------------

export type InviteState = 'pending' | 'expired' | 'declined' | 'closed';

/** Where an invite stands; a PENDING row past its expiry reads as expired. */
export function inviteState(invite: Pick<ProjectInviteView, 'status' | 'expiresAt'>, now: Date = new Date()): InviteState {
  switch (invite.status) {
    case ProjectInviteStatuses.Pending:
      return new Date(invite.expiresAt).getTime() <= now.getTime() ? 'expired' : 'pending';
    case ProjectInviteStatuses.Expired:
      return 'expired';
    case ProjectInviteStatuses.Declined:
      return 'declined';
    default:
      return 'closed';
  }
}

/** A pending invite, live or expired, can be sent again or cancelled. */
export function inviteIsOpen(invite: Pick<ProjectInviteView, 'status' | 'expiresAt'>): boolean {
  const state = inviteState(invite);
  return state === 'pending' || state === 'expired';
}

/** Members plus open invites: an expired invite holds its place until it is cancelled. */
export function teamPlacesUsed(team: Pick<ProjectTeamView, 'members' | 'invites'>): number {
  return team.members.length + (team.invites ?? []).filter(inviteIsOpen).length;
}

export function teamHasRoom(team: Pick<ProjectTeamView, 'members' | 'invites' | 'maxTeamSize'>): boolean {
  return teamPlacesUsed(team) < team.maxTeamSize;
}

// -----------------------------------------------------------------------------
// Errors
// -----------------------------------------------------------------------------

export interface TeamCopy {
  key: string;
  params?: Record<string, number>;
}

const SECONDS_PER_MINUTE = 60;

function positiveNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

/** Copy for a refused send: which cap, with its number. */
function sendLimitCopy(params: Record<string, unknown>): TeamCopy {
  switch (params.reason) {
    case PROJECT_INVITE_SEND_LIMIT_REASONS.Cooldown: {
      const seconds = positiveNumber(params.retryAfterSeconds) ?? PROJECT_INVITE_RESEND_COOLDOWN_SECONDS;
      return {
        key: 'projectTeam.errors.sendCooldown',
        params: { count: Math.max(1, Math.ceil(seconds / SECONDS_PER_MINUTE)) },
      };
    }
    case PROJECT_INVITE_SEND_LIMIT_REASONS.MaxSends:
      return {
        key: 'projectTeam.errors.sendMaxSends',
        params: { count: positiveNumber(params.max) ?? PROJECT_INVITE_MAX_SENDS },
      };
    default:
      return {
        key: 'projectTeam.errors.sendDaily',
        params: { count: positiveNumber(params.max) ?? PROJECT_INVITES_PER_DAY },
      };
  }
}

/** Server code when an invitee accepts without a producer profile. */
const PRODUCER_PROFILE_REQUIRED_CODE = 'PRODUCER_PROFILE_REQUIRED';

/** The team endpoints' own refusals, as copy; null for anything else. */
export function projectTeamErrorCopy(err: unknown): TeamCopy | null {
  const params = errorParams(err);
  switch (errorCode(err)) {
    case PROJECT_TEAM_ERROR_CODES.InviteExists:
      return { key: 'projectTeam.errors.inviteExists' };
    case PROJECT_TEAM_ERROR_CODES.MemberExists:
      return { key: 'projectTeam.errors.memberExists' };
    case PROJECT_TEAM_ERROR_CODES.TeamFull:
      return { key: 'projectTeam.errors.teamFull', params: { count: positiveNumber(params.max) ?? PROJECT_TEAM_MAX } };
    case PROJECT_TEAM_ERROR_CODES.InviteNotPending:
      return { key: 'projectTeam.errors.notPending' };
    case PROJECT_TEAM_ERROR_CODES.InviteSendLimit:
      return sendLimitCopy(params);
    case PROJECT_TEAM_ERROR_CODES.InviteEmailUnverified:
      return { key: 'projectTeam.errors.emailUnverified' };
    case PRODUCER_PROFILE_REQUIRED_CODE:
      return { key: 'projectTeam.errors.profileRequired' };
    default:
      return null;
  }
}

/** The line a team screen shows for a failed request. */
export function projectTeamErrorMessage(err: unknown, t: ApiErrorTranslate, fallbackKey: string): string {
  const copy = projectTeamErrorCopy(err);
  if (copy) return t(copy.key, copy.params);
  return apiErrorCopy(err, t, { fallbackKey, audience: API_ERROR_AUDIENCES.PRODUCER });
}

// -----------------------------------------------------------------------------
// Team notes
// -----------------------------------------------------------------------------

/**
 * Whether the caller may delete a note: their own with NOTE_WRITE, anyone's
 * with NOTE_DELETE_ANY (the owner). A note without `mine` comes from a
 * server without teams, where every note is the caller's.
 */
export function canDeleteNote(note: Pick<ApplicationNoteView, 'mine'>, permission: ProjectPermission): boolean {
  return projectPermissionAllows(permission, note.mine === false ? 'NOTE_DELETE_ANY' : 'NOTE_WRITE');
}

/**
 * A note from before teams, which only its author sees. An absent
 * `teamVisible` (an older server) reads as a team note.
 */
export function noteIsPrivate(note: Pick<ApplicationNoteView, 'teamVisible'>): boolean {
  return note.teamVisible === false;
}

/** Authors are named only once a teammate has written on the applicant. */
export function notesHaveTeammates(notes: readonly Pick<ApplicationNoteView, 'mine'>[]): boolean {
  return notes.some((note) => note.mine === false);
}

/**
 * Who wrote a note, for its row: "You" or the teammate's company. Null when
 * authors are not named (see notesHaveTeammates) or the name is unknown.
 */
export function noteAuthorLabel(
  note: Pick<ApplicationNoteView, 'mine' | 'authorName'>,
  showAuthors: boolean,
  t: (key: string) => string,
): string | null {
  if (!showAuthors) return null;
  if (note.mine !== false) return t('applicantNotes.byYou');
  return note.authorName ?? null;
}

// -----------------------------------------------------------------------------
// Teammates' messages
// -----------------------------------------------------------------------------

export interface MessagePlacement {
  /** The bubble sits on the viewer's side (the viewer's or a teammate's). */
  onViewerSide: boolean;
  /** A teammate wrote it: their name over the bubble, when known. */
  teammateName: string | null;
}

/**
 * Where a chat bubble goes. The viewer's own messages and their teammates'
 * (fromSide is the viewer's side, fromId someone else's) share the viewer's
 * side; a teammate's carries their name. A server without fromSide places
 * by fromId alone, as before.
 */
export function messagePlacement(
  message: Pick<MessageView, 'kind' | 'fromId' | 'fromSide' | 'fromDisplayName'>,
  viewerSide: MessageSide,
  myUserId: string | null,
): MessagePlacement {
  if (message.kind !== 'USER') return { onViewerSide: false, teammateName: null };
  if (myUserId !== null && message.fromId === myUserId) return { onViewerSide: true, teammateName: null };
  if (message.fromSide === viewerSide) {
    // With no user id to tell the viewer from a teammate, name nobody.
    const teammateName = myUserId === null ? null : message.fromDisplayName?.trim() || null;
    return { onViewerSide: true, teammateName };
  }
  return { onViewerSide: false, teammateName: null };
}
