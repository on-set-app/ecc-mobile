import type { TapeDuePresetKey } from './tape-dates';

// =============================================================================
// tape-draft-store — the self-tape request a producer has not sent yet.
// -----------------------------------------------------------------------------
// The request sheet used to re-seed itself empty on every open, so a brief
// typed, then dismissed with the scrim / ✕ / back — or bounced by
// TAPE_REQUEST_EXISTS — was gone. Drafts now live here, keyed by
// applicationId, for the lifetime of the JS session (module scope survives
// navigation, so leaving the applicant and coming back keeps it too).
//
// A draft is cleared ONLY by a successful send.
//
// Separately, the last brief the producer actually SENT is remembered per
// role, so the next applicant on the same role opens with it prefilled —
// a producer asking six people for the same scene should not type it six
// times. Nothing here is persisted to disk or sent anywhere.
//
// Every entry is keyed by the signed-in user as well, and the whole store is
// dropped on sign-out (clearSession), so switching accounts on one device can
// never prefill another producer's brief. No owner, nothing remembered.
// =============================================================================

export interface TapeDraft {
  readonly instructions: string;
  readonly sides: string;
  readonly duePreset: TapeDuePresetKey;
}

export const EMPTY_TAPE_DRAFT: TapeDraft = Object.freeze({
  instructions: '',
  sides: '',
  duePreset: 'dueNone',
});

export type TapeDraftOwner = string | null | undefined;

const drafts = new Map<string, TapeDraft>();
const lastSentByRole = new Map<string, TapeDraft>();

/** Owner-scoped key; null when there is no signed-in user to scope to. */
function key(ownerId: TapeDraftOwner, id: string): string | null {
  return ownerId ? `${ownerId}:${id}` : null;
}

function isBlank(draft: TapeDraft): boolean {
  return (
    draft.instructions.trim().length === 0 &&
    draft.sides.trim().length === 0 &&
    draft.duePreset === EMPTY_TAPE_DRAFT.duePreset
  );
}

/** Save (or, when blank, forget) the unsent draft for an application. */
export function saveTapeDraft(
  ownerId: TapeDraftOwner,
  applicationId: string,
  draft: TapeDraft,
): void {
  const k = key(ownerId, applicationId);
  if (!k) return;
  if (isBlank(draft)) {
    drafts.delete(k);
    return;
  }
  drafts.set(k, { ...draft });
}

export function getTapeDraft(ownerId: TapeDraftOwner, applicationId: string): TapeDraft | null {
  const k = key(ownerId, applicationId);
  return (k && drafts.get(k)) || null;
}

/**
 * A request went out: drop the application's draft and remember what was
 * sent as the starting point for the next applicant on the same role.
 */
export function markTapeDraftSent(
  ownerId: TapeDraftOwner,
  applicationId: string,
  sent: TapeDraft,
  roleId?: string | null,
): void {
  const k = key(ownerId, applicationId);
  if (!k) return;
  drafts.delete(k);
  const roleKey = roleId ? key(ownerId, roleId) : null;
  if (roleKey) lastSentByRole.set(roleKey, { ...sent });
}

export interface InitialTapeDraftSources {
  /** The signed-in user — drafts never cross accounts. */
  readonly ownerId: TapeDraftOwner;
  readonly applicationId: string;
  readonly roleId?: string | null;
  /**
   * The newest request already on this application (any status) — the
   * producer's own last brief to this applicant.
   */
  readonly previousOnApplication?: { instructions: string; sides: string | null } | null;
}

/**
 * What the sheet opens with, in priority order:
 *   1. the unsent draft for this application,
 *   2. the producer's last request on this application (instructions + sides;
 *      the due preset restarts — an old deadline is never the right one),
 *   3. the last request sent on the same role this session,
 *   4. empty.
 */
export function initialTapeDraft(sources: InitialTapeDraftSources): TapeDraft {
  const draft = getTapeDraft(sources.ownerId, sources.applicationId);
  if (draft) return draft;
  const previous = sources.previousOnApplication;
  if (previous && previous.instructions.trim().length > 0) {
    return {
      instructions: previous.instructions,
      sides: previous.sides ?? '',
      duePreset: EMPTY_TAPE_DRAFT.duePreset,
    };
  }
  const roleKey = sources.roleId ? key(sources.ownerId, sources.roleId) : null;
  const fromRole = roleKey ? lastSentByRole.get(roleKey) : undefined;
  if (fromRole) return { ...fromRole, duePreset: EMPTY_TAPE_DRAFT.duePreset };
  return EMPTY_TAPE_DRAFT;
}

/** Forget everything — called on sign-out, and between tests. */
export function clearTapeDrafts(): void {
  drafts.clear();
  lastSentByRole.clear();
}
