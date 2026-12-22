import type {
  InvitationRefusalReason,
  InviteRoleItem,
  InviteRolesView,
} from '../shared/dto/invitation';
import { calendarDaysAgo } from './chat-time';
import { formatDayYear, formatWeekdayShort, type DateLang } from './date-format';

// =============================================================================
// Invite roles — how the invite sheet and the talent profile read
// GET /invitations/roles.
// -----------------------------------------------------------------------------
// The server decides which roles are open and how this talent relates to
// each (APPLIED / INVITED / NONE); the client only groups them, decides
// whether anything is left to invite to, and words a refusal.
// =============================================================================

export interface InviteRoleGroup {
  readonly projectId: string;
  readonly projectTitle: string;
  readonly roles: readonly InviteRoleItem[];
}

/**
 * Roles grouped under their project, in server order (newest project
 * first; a project's roles in the order they came). Keyed by project id,
 * so two projects that share a title stay apart.
 */
export function groupInviteRolesByProject(items: readonly InviteRoleItem[]): InviteRoleGroup[] {
  const groups = new Map<string, { projectId: string; projectTitle: string; roles: InviteRoleItem[] }>();
  for (const item of items) {
    const group = groups.get(item.projectId);
    if (group) group.roles.push(item);
    else groups.set(item.projectId, { projectId: item.projectId, projectTitle: item.projectTitle, roles: [item] });
  }
  return [...groups.values()];
}

/** Only NONE rows can be picked. */
export function isInviteRoleSelectable(item: Pick<InviteRoleItem, 'relation'>): boolean {
  return item.relation === 'NONE';
}

/**
 * "All taken": the profile shows a quiet "Applied" in place of "Invite to
 * apply". True when the server says this talent cannot be invited, or when
 * every open role is already applied to or invited to. A producer with no
 * open roles at all is not "all taken": the sheet's empty state tells them
 * to publish a role, which "Applied" would not.
 */
export function isInviteAllTaken(view: Pick<InviteRolesView, 'canInvite' | 'items'>): boolean {
  if (!view.canInvite) return true;
  return view.items.length > 0 && !view.items.some(isInviteRoleSelectable);
}

// ----- Loading -------------------------------------------------------------
// The roles load beside the talent profile and never block it. A failure
// leaves "Invite to apply" up (the sheet retries); a 404 hides it, as the
// profile's own 404 does; "Applied" needs a successful load.

export type InviteRolesLoad =
  | { readonly status: 'loading' }
  | { readonly status: 'error' }
  | { readonly status: 'hidden' }
  | { readonly status: 'ready'; readonly data: InviteRolesView };

const HTTP_NOT_FOUND = 404;

/**
 * The state after a failed roles call. `httpStatus` is the ApiError status,
 * or undefined when there was no answer. A list already on screen stays
 * (the server still refuses a stale pick); otherwise it is an error.
 */
export function inviteRolesAfterFailure(
  prev: InviteRolesLoad,
  httpStatus: number | undefined,
): InviteRolesLoad {
  if (httpStatus === HTTP_NOT_FOUND) return { status: 'hidden' };
  return prev.status === 'ready' ? prev : { status: 'error' };
}

/** What the profile's bottom bar shows for this roles state. */
export function inviteBarState(load: InviteRolesLoad): 'invite' | 'applied' | 'none' {
  if (load.status === 'hidden') return 'none';
  return load.status === 'ready' && isInviteAllTaken(load.data) ? 'applied' : 'invite';
}

/** Within this many calendar days an invite shows its weekday ("Mon"). */
export const INVITED_WEEKDAY_WINDOW_DAYS = 7;
/** Clock skew tolerated for an invite "from the future" before it shows a date. */
const INVITED_FUTURE_TOLERANCE_DAYS = 1;

export interface InvitedWhen {
  /** Picks the copy: Arabic says "يوم <weekday>" but "في <date>". */
  readonly kind: 'weekday' | 'date';
  readonly text: string;
}

/**
 * "Mon" for an invite this week, else "7 Dec" (with the year if not this
 * one). A future timestamp (clock skew) counts as today; more than a day
 * ahead it is not trusted as "this week" and shows its date.
 */
export function invitedWhen(iso: string, lang: DateLang, now: Date = new Date()): InvitedWhen {
  const daysAgo = calendarDaysAgo(iso, now);
  if (daysAgo >= -INVITED_FUTURE_TOLERANCE_DAYS && Math.max(0, daysAgo) < INVITED_WEEKDAY_WINDOW_DAYS) {
    return { kind: 'weekday', text: formatWeekdayShort(iso, lang) };
  }
  return { kind: 'date', text: formatDayYear(iso, lang, now) };
}

// ----- Refusals --------------------------------------------------------------

export const INVITATION_REFUSAL_KEYS = {
  ALREADY_APPLIED: 'invitations.refused.alreadyApplied',
  ALREADY_INVITED: 'invitations.alreadyInvited',
  ROLE_NOT_OPEN: 'invitations.refused.roleNotOpen',
  AGE_GROUP_MISMATCH: 'invitations.refused.ageGroupMismatch',
} as const satisfies Record<InvitationRefusalReason, string>;

/** A 403 INVITATION_NOT_ALLOWED with no reason we know. */
export const INVITATION_REFUSAL_FALLBACK_KEY = 'invitations.refused.notAllowed';

const HTTP_FORBIDDEN = 403;
const HTTP_CONFLICT = 409;

/** The parts of an ApiError a refusal is read from. */
export interface InvitationFailure {
  readonly status: number;
  readonly code: string | undefined;
  readonly params?: Record<string, unknown>;
}

/**
 * The i18n key for a refused invite, or null when the failure is not a
 * refusal (network, 5xx…) and the caller shows its generic error. Old
 * servers answer an existing invite with 409 INVITATION_EXISTS; that reads
 * as ALREADY_INVITED.
 */
export function invitationRefusalKey(failure: InvitationFailure): string | null {
  if (failure.status === HTTP_CONFLICT && failure.code === 'INVITATION_EXISTS') {
    return INVITATION_REFUSAL_KEYS.ALREADY_INVITED;
  }
  if (failure.status !== HTTP_FORBIDDEN || failure.code !== 'INVITATION_NOT_ALLOWED') return null;
  const reason = failure.params?.reason;
  return typeof reason === 'string' && Object.hasOwn(INVITATION_REFUSAL_KEYS, reason)
    ? INVITATION_REFUSAL_KEYS[reason as InvitationRefusalReason]
    : INVITATION_REFUSAL_FALLBACK_KEY;
}
