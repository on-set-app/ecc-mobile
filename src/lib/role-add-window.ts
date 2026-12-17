// Relative imports: jest's logic project resolves no path aliases.
import { platformDayOf } from "./apply-deadline";
import { todayCalendarDay } from "./calendar-days";
import { PROJECT_ERROR_CODES } from "./project-error-codes";

// =============================================================================
// When a role can still be added to a call (production round 4, rolebug).
// -----------------------------------------------------------------------------
// Roles can be added until the call's application deadline (`applyDeadline`).
// The deadline is judged by Cairo calendar days, like every deadline rule
// (SET1-CONTRACT §G, src/lib/apply-deadline.ts): adding is open through the
// whole deadline day and closed from the next day on. No deadline (legacy
// calls, early drafts) means adding stays open. Editing a role that exists is
// not affected.
// =============================================================================

/** Shown where the Add entry would be, and by the role builder opened anyway. */
export const ROLE_ADD_CLOSED_COPY = "projects.role.addClosed";
/** A save the server refused because the deadline has passed. */
export const ROLE_ADD_REFUSED_COPY = "projects.role.errors.deadlinePassed";

/**
 * The codes the server refuses a role added after the deadline with (409).
 * PROJECT_ROLE_DEADLINE_PASSED is the backend's planned code. The other two
 * are fallbacks from before it was planned, and come out once the backend's
 * deadline change is final.
 */
export const ROLE_ADD_DEADLINE_PASSED_CODES: readonly string[] = [
  PROJECT_ERROR_CODES.RoleDeadlinePassed,
  PROJECT_ERROR_CODES.DeadlinePassed,
  PROJECT_ERROR_CODES.ApplyDeadlinePast,
];

/**
 * Is this refused save a role added after the deadline? Edits are judged as
 * before, so a deadline code on an edit is not this.
 */
export function isRoleAddDeadlineRefusal(
  refusal: { readonly code?: string } | null,
  isEdit: boolean,
): boolean {
  return (
    !isEdit &&
    !!refusal?.code &&
    ROLE_ADD_DEADLINE_PASSED_CODES.includes(refusal.code)
  );
}

/** True once the deadline's Cairo day is behind today. Missing or unreadable: false. */
export function roleAddingClosed(
  applyDeadline: string | null | undefined,
  now: Date = new Date(),
): boolean {
  const deadlineDay = platformDayOf(applyDeadline);
  return deadlineDay !== null && deadlineDay < todayCalendarDay(now);
}

/** Why a role can't be added now, or null when it can. */
export type RoleAddBlock = "deadline" | "frozen" | "notEditable";

/** The reason, as shown where Add would be and by the role builder. */
export const ROLE_ADD_BLOCK_COPY = {
  deadline: ROLE_ADD_CLOSED_COPY,
  frozen: "projects.role.errors.rolesFrozen",
  notEditable: "projects.logistics.errors.notEditable",
} as const satisfies Record<RoleAddBlock, string>;

/** What deciding needs from a ProjectView. */
export interface RoleAddProject {
  readonly applyDeadline: string | null | undefined;
  readonly rolesFrozen?: boolean;
  /** The server's answer; when it sends one, it decides on its own. */
  readonly canAddRoles?: boolean;
}

/**
 * Can a role be added to this call now? With the server's `canAddRoles`,
 * that decides, and the reason is the first that fits: the deadline day
 * has passed, the roles are frozen, or else the call can't be edited.
 * Without it, the app's own rule: the deadline (status and frozen roles are
 * already judged by the screens, as before).
 */
export function roleAddBlock(
  project: RoleAddProject,
  now: Date = new Date(),
): RoleAddBlock | null {
  const pastDeadline = roleAddingClosed(project.applyDeadline, now);
  if (typeof project.canAddRoles === "boolean") {
    if (project.canAddRoles) return null;
    if (pastDeadline) return "deadline";
    return project.rolesFrozen ? "frozen" : "notEditable";
  }
  return pastDeadline ? "deadline" : null;
}

/**
 * What the role builder shows once its call has loaded: the form to edit a
 * role, the form to add one, or the reason adding is closed (no form).
 */
export type RoleBuilderMode =
  | { readonly kind: "edit" }
  | { readonly kind: "add" }
  | { readonly kind: "addClosed"; readonly copy: string };

export function roleBuilderMode({
  isEdit,
  project,
  now = new Date(),
}: {
  readonly isEdit: boolean;
  readonly project: RoleAddProject;
  readonly now?: Date;
}): RoleBuilderMode {
  if (isEdit) return { kind: "edit" };
  const block = roleAddBlock(project, now);
  return block
    ? { kind: "addClosed", copy: ROLE_ADD_BLOCK_COPY[block] }
    : { kind: "add" };
}
