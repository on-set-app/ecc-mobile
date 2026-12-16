import { deadlineStateOf, hasShootEnded } from './discover-chips';

// =============================================================================
// Can the talent apply to this role now, and should the role page start the
// apply step by itself (`intent=apply`, from the project page)?
// -----------------------------------------------------------------------------
// The role page's Apply button and its auto-start share one gate so they can
// never disagree: a role the talent applied to, a shoot that has happened,
// or an apply-by date that has passed (it closes when the next Cairo day
// begins, deadlineStateOf) all mean no apply.
// =============================================================================

export type RoleApplyState = 'applied' | 'ended' | 'deadlinePassed' | 'open';

export interface RoleApplyFacts {
  myApplicationStatus: string | null;
  shootEnd: string | null;
  applyDeadline: string | null;
}

export function roleApplyState(role: RoleApplyFacts, now: Date = new Date()): RoleApplyState {
  if (role.myApplicationStatus !== null) return 'applied';
  if (hasShootEnded(role.shootEnd, now)) return 'ended';
  if (deadlineStateOf(role.applyDeadline, now)?.expired) return 'deadlinePassed';
  return 'open';
}

export interface ApplyIntentInput {
  /** The route's `intent` param. */
  intent: string | undefined;
  /** The role, once loaded. */
  role: RoleApplyFacts | null;
  /** The talent's own profile read has finished (either way), so the fit check can run. */
  profileSettled: boolean;
  /** The screen is focused (not covered by another screen, not leaving). */
  focused: boolean;
  /** The auto-start already ran (or was cancelled) on this visit. */
  handled: boolean;
  now?: Date;
}

/** The project page's Apply buttons pass this as `intent`. */
export const ROLE_INTENT_APPLY = 'apply';

/** Project page param `from`: opened from that role's own screen, which is one step back. */
export const PROJECT_FROM_ROLE = 'role';

export function shouldStartApplyIntent(input: ApplyIntentInput): boolean {
  return (
    input.intent === ROLE_INTENT_APPLY &&
    !input.handled &&
    input.focused &&
    input.profileSettled &&
    input.role !== null &&
    roleApplyState(input.role, input.now) === 'open'
  );
}

// -----------------------------------------------------------------------------
// Going back with the intent. When the project page's Apply targets the role
// screen the talent came from, it goes back to it rather than stacking a copy;
// a route param can't ride a back navigation, so the intent waits here and
// the role screen takes it when it regains focus.
// -----------------------------------------------------------------------------

const pendingApplyIntents = new Set<string>();

export function queueApplyIntent(roleId: string): void {
  pendingApplyIntents.add(roleId);
}

/** True once per queued intent for this role; clears it. */
export function takeApplyIntent(roleId: string): boolean {
  return pendingApplyIntents.delete(roleId);
}
