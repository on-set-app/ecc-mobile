import type { ProjectAction, ProjectPermission } from '../enums';

// =============================================================================
// Project team (UX phase B6) — mirrored from the backend.
// -----------------------------------------------------------------------------
// The permission matrix the server enforces, so the app can hide what the
// caller's permission does not allow. The server stays the authority: a
// member without the permission gets 403 PROJECT_PERMISSION_DENIED.
// =============================================================================

/** Members + PENDING invites per project (an expired invite still counts). */
export const PROJECT_TEAM_MAX = 20;
/** An invite runs out this many days after its last send. */
export const PROJECT_INVITE_TTL_DAYS = 14;
/** The least time between two sends of one invite. */
export const PROJECT_INVITE_RESEND_COOLDOWN_SECONDS = 600;
/** Sends per invite, the first included. */
export const PROJECT_INVITE_MAX_SENDS = 5;
/** New invites one owner may send in a rolling 24 hours. */
export const PROJECT_INVITES_PER_DAY = 30;
/** Longest invite email, after trimming. */
export const PROJECT_INVITE_EMAIL_MAX_LENGTH = 254;

const ALL: readonly ProjectPermission[] = ['OWNER', 'EDITOR', 'REVIEWER', 'VIEWER'];
const OWNER_EDITOR: readonly ProjectPermission[] = ['OWNER', 'EDITOR'];
const OWNER_ONLY: readonly ProjectPermission[] = ['OWNER'];

/** Who may take each action (contract §3). */
export const PROJECT_PERMISSION_MATRIX: Readonly<Record<ProjectAction, readonly ProjectPermission[]>> = {
  PROJECT_VIEW: ALL,
  APPLICATIONS_MARK_SEEN: ALL,
  PROJECT_EDIT: OWNER_EDITOR,
  PROJECT_SUBMIT: OWNER_EDITOR,
  PROJECT_CLOSE: OWNER_ONLY,
  PROJECT_DELETE: OWNER_ONLY,
  ROLE_EDIT: OWNER_EDITOR,
  APPLICANT_VIEW: ALL,
  APPLICANT_SHORTLIST: ['OWNER', 'EDITOR', 'REVIEWER'],
  APPLICANT_DECIDE: OWNER_EDITOR,
  NOTE_VIEW: ALL,
  NOTE_WRITE: ['OWNER', 'EDITOR', 'REVIEWER'],
  NOTE_DELETE_ANY: OWNER_ONLY,
  BOOKING_VIEW: ALL,
  OFFER_SEND: OWNER_EDITOR,
  BOOKING_MANAGE: OWNER_EDITOR,
  TALENT_INVITE: OWNER_EDITOR,
  CLIENT_LINK_MANAGE: OWNER_EDITOR,
  MESSAGE: OWNER_EDITOR,
  TEAM_VIEW: ALL,
  TEAM_MANAGE: OWNER_ONLY,
  // The owner cannot leave their own project.
  TEAM_LEAVE: ['EDITOR', 'REVIEWER', 'VIEWER'],
};

/** Whether `permission` may take `action` on the project. */
export function projectPermissionAllows(permission: ProjectPermission, action: ProjectAction): boolean {
  return PROJECT_PERMISSION_MATRIX[action].includes(permission);
}
