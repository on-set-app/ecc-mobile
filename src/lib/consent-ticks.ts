import {
  CONSENT_ERROR_CODES,
  ConsentTickKinds,
  currentConsentVersion,
  type ConsentTickKind,
} from '../shared/constants/consents';
import type { ConsentItem } from '../shared/dto/consent';

// =============================================================================
// Stored tick boxes on actions (contract B5): which ticks each action asks
// for, the copy key of each tick's wording, and the `consents` to send.
// -----------------------------------------------------------------------------
// The action's button waits until every tick it asks for is ticked; then
// the ticks go with the request at the version the app showed. A tick that
// is not ticked is never sent, so an action with nothing ticked sends no
// `consents` key at all.
// =============================================================================

/** The ticks each action asks for, in the order they are shown. */
export const CONSENT_TICKS_FOR = {
  apply: [ConsentTickKinds.ApplyAvailableForDates, ConsentTickKinds.ApplyShareProfile],
  projectSubmit: [ConsentTickKinds.ProjectLegitimateCasting],
  offer: [ConsentTickKinds.OfferNoPaymentsOrContracts],
  report: [ConsentTickKinds.ReportGoodFaith],
  plan: [ConsentTickKinds.PlanConfirmation],
} as const satisfies Record<string, readonly ConsentTickKind[]>;

/**
 * The locale key of a tick's wording at a version (the current one by
 * default). Each version keeps its own key, so a new wording is appended
 * beside the old one and the version sent always matches what was shown.
 */
export function consentTickCopyKey(kind: ConsentTickKind, version: string = currentConsentVersion(kind)): string {
  return `consents.ticks.${kind}.${version}`;
}

/** Every tick the action asks for is ticked. */
export function allTicked(kinds: readonly ConsentTickKind[], ticked: ReadonlySet<ConsentTickKind>): boolean {
  return kinds.every((kind) => ticked.has(kind));
}

/** The set with `kind` flipped. */
export function toggleTick(
  ticked: ReadonlySet<ConsentTickKind>,
  kind: ConsentTickKind,
): ReadonlySet<ConsentTickKind> {
  const next = new Set(ticked);
  if (next.has(kind)) next.delete(kind);
  else next.add(kind);
  return next;
}

/**
 * The `consents` to send: the ticked ones among `kinds`, each at its current
 * version, in the action's order; undefined when none is ticked, so the key
 * is left out.
 */
export function tickedConsents(
  kinds: readonly ConsentTickKind[],
  ticked: ReadonlySet<ConsentTickKind>,
): ConsentItem[] | undefined {
  const items = kinds
    .filter((kind) => ticked.has(kind))
    .map((kind) => ({ kind, version: currentConsentVersion(kind) }));
  return items.length > 0 ? items : undefined;
}

/** A refusal of the ticks themselves (an old wording, or a kind the server does not take there). */
export function isConsentRefusal(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const code = (err as { code?: unknown }).code;
  return code === CONSENT_ERROR_CODES.KindNotAllowed || code === CONSENT_ERROR_CODES.VersionUnknown;
}
