import type { DiscoverRoleView } from '../shared/dto/discovery';
import { deadlineStateOf, hasShootEnded } from './discover-chips';

// =============================================================================
// Saved roles (pilot T-04): pure list logic for app/saved.tsx.
// -----------------------------------------------------------------------------
// The screen shows the talent's saved roles in two groups: the ones still
// worth acting on, then the closed ones (closed by the producer, the apply-by
// date passed, or the shoot already ran). Closed roles are labelled and grouped, never hidden: a saved
// item that silently disappears reads as data loss.
//
// Removing is undoable. The DELETE is held back for an undo window instead of
// being sent and reverted with a second save, because the backend refuses to
// save a role that is no longer open: an "undo" that re-saved a closed role
// would fail exactly where "Remove all closed" needs it most. While a removal
// is pending, its roles are replaced in the list by one undo entry. Once the
// window runs out the roles stay hidden while their DELETE is in flight, so
// they cannot flicker back as a card (and be tapped into a second DELETE);
// a failed DELETE un-hides them.
// =============================================================================

/** How long a removal can be undone before the DELETE is sent. */
export const SAVED_UNDO_WINDOW_MS = 5000;

/** A removal waiting for its undo window to run out. */
export interface PendingRemoval {
  readonly key: string;
  readonly ids: readonly string[];
}

export type SavedEntry =
  | { readonly kind: 'role'; readonly role: DiscoverRoleView }
  /** Heads the closed group. `removableIds` feeds "Remove all closed". */
  | { readonly kind: 'closedHeader'; readonly removableIds: readonly string[] }
  /** Stands in for a pending removal. `title` is set when it is one role. */
  | { readonly kind: 'undo'; readonly removal: PendingRemoval; readonly title: string | null };

/**
 * Closed by the producer, its apply-by date has passed (by Cairo days, the
 * server's rule: deadlineStateOf), or its shoot has already happened.
 */
export function isInactiveSavedRole(role: DiscoverRoleView, now: Date = new Date()): boolean {
  return (
    role.closedAt !== null ||
    deadlineStateOf(role.project.applyDeadline, now)?.expired === true ||
    hasShootEnded(role.project.shootEnd, now)
  );
}

const NO_IDS: ReadonlySet<string> = new Set();

/**
 * The rows to render, in order: active roles, then the closed header and the
 * closed roles. A pending removal shows once, where its first role was.
 * `committing` roles (DELETE in flight) are left out entirely.
 */
export function buildSavedEntries(
  allItems: readonly DiscoverRoleView[],
  pending: readonly PendingRemoval[],
  committing: ReadonlySet<string> = NO_IDS,
  now: Date = new Date(),
): SavedEntry[] {
  const items = allItems.filter((role) => !committing.has(role.id));
  const removalOf = new Map<string, PendingRemoval>();
  for (const removal of pending) {
    for (const id of removal.ids) removalOf.set(id, removal);
  }

  const active = items.filter((role) => !isInactiveSavedRole(role, now));
  const inactive = items.filter((role) => isInactiveSavedRole(role, now));
  const shown = new Set<string>();

  const toEntries = (roles: readonly DiscoverRoleView[]): SavedEntry[] =>
    roles.flatMap((role): SavedEntry[] => {
      const removal = removalOf.get(role.id);
      if (!removal) return [{ kind: 'role', role }];
      if (shown.has(removal.key)) return [];
      shown.add(removal.key);
      return [{ kind: 'undo', removal, title: removal.ids.length === 1 ? role.title : null }];
    });

  const activeEntries = toEntries(active);
  const inactiveEntries = toEntries(inactive);
  if (inactiveEntries.length === 0) return activeEntries;

  const removableIds = inactive.filter((role) => !removalOf.has(role.id)).map((role) => role.id);
  return [...activeEntries, { kind: 'closedHeader', removableIds }, ...inactiveEntries];
}

/** The list once a removal has been committed: those roles are gone. */
export function withoutRoles(
  items: readonly DiscoverRoleView[],
  ids: readonly string[],
): DiscoverRoleView[] {
  const gone = new Set(ids);
  return items.filter((role) => !gone.has(role.id));
}

/** The set with `ids` added (a commit starts). */
export function withIds(set: ReadonlySet<string>, ids: readonly string[]): ReadonlySet<string> {
  return new Set([...set, ...ids]);
}

/** The set with `ids` removed (a commit settled, either way). */
export function withoutIds(set: ReadonlySet<string>, ids: readonly string[]): ReadonlySet<string> {
  const drop = new Set(ids);
  return new Set([...set].filter((id) => !drop.has(id)));
}

/** Append a page, skipping roles already listed (a save can shift pages). */
export function appendPage(
  items: readonly DiscoverRoleView[],
  page: readonly DiscoverRoleView[],
): DiscoverRoleView[] {
  const seen = new Set(items.map((role) => role.id));
  return [...items, ...page.filter((role) => !seen.has(role.id))];
}
