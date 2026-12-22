import {
  THREAD_PAGE_LIMIT_MAX,
  THREAD_SEARCH_MAX_LENGTH,
  type ListThreadsQuery,
  type ThreadView,
} from '../shared/dto/messaging';
import { isThreadClosed, type ClosedViewer } from './booking-closed';
import { isStaleSearchCursor } from './talent-search-cursor';

// =============================================================================
// Messages inbox — the pure parts (UX B2).
// -----------------------------------------------------------------------------
// The tabs All / Unread / Pinned and what each asks the server for, the
// server's order (pinned first, newest pin first, then the newest message),
// the optimistic pin and its rollback, mark all as read, the empty state for
// every filter and the quiet restart after a stale page cursor.
// =============================================================================

/**
 * The inbox search as the server takes it: trimmed, at most 100 UTF-16
 * units, never ending on half a surrogate pair. Blank is no search. Nothing
 * else: the server folds Arabic letter forms itself (alef forms, ى/ي, ة/ه),
 * so the text goes as typed.
 */
export function threadSearchParam(raw: string | undefined): string | undefined {
  const trimmed = raw?.trim() ?? '';
  if (trimmed === '') return undefined;
  if (trimmed.length <= THREAD_SEARCH_MAX_LENGTH) return trimmed;
  let cut = trimmed.slice(0, THREAD_SEARCH_MAX_LENGTH);
  const last = cut.charCodeAt(cut.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) cut = cut.slice(0, -1);
  return cut.trimEnd();
}

export const InboxTabs = {
  All: 'ALL',
  Unread: 'UNREAD',
  Pinned: 'PINNED',
} as const;
export type InboxTab = (typeof InboxTabs)[keyof typeof InboxTabs];
export const INBOX_TABS: readonly InboxTab[] = [InboxTabs.All, InboxTabs.Unread, InboxTabs.Pinned];

/**
 * What a tab and a search ask the server for.
 *
 * All asks for closed threads too (`state=all`), so an old conversation
 * stays reachable and reads "Closed". Pinned sends `pinned=true` alone: the
 * server's pinned list already holds closed pinned threads. Unread lists
 * open threads only, like the unread count in the title. A search changes
 * none of this.
 */
export function inboxQuery(
  tab: InboxTab,
  search: string,
  page: { limit: number; cursor?: string },
): ListThreadsQuery {
  const q = threadSearchParam(search);
  const query: ListThreadsQuery = { limit: page.limit };
  if (tab === InboxTabs.Unread) query.unread = true;
  if (tab === InboxTabs.Pinned) query.pinned = true;
  if (q) query.q = q;
  if (tab === InboxTabs.All) query.state = 'all';
  if (page.cursor) query.cursor = page.cursor;
  return query;
}

/**
 * How many threads to ask for when the list on screen is read again after
 * a change of its own (a pin, mark all as read): as many as are loaded, so
 * someone deep in the list keeps their rows and their place; never fewer
 * than one page, never more than the server allows in one.
 */
export function reloadLimit(loaded: number, pageSize: number): number {
  return Math.min(THREAD_PAGE_LIMIT_MAX, Math.max(pageSize, loaded));
}

/** The word that leads a row's context line. */
export const InboxRowStatusKeys = {
  Booked: 'messaging.rowStatus.CONFIRMED',
  Closed: 'messaging.rowStatus.ARCHIVED',
} as const;

/**
 * One status per row: "Closed" for a closed thread (its state, its
 * closedAt, or the viewing talent's block, as the chat decides it) or an
 * archived conversation, else "Booked" for a booked one; pending says
 * nothing. Closed wins over booked.
 */
export function inboxRowStatusKey(thread: ThreadView, viewer: ClosedViewer): string | null {
  if (isThreadClosed(thread, { viewer }) || thread.conversationStatus === 'ARCHIVED') {
    return InboxRowStatusKeys.Closed;
  }
  if (thread.conversationStatus === 'CONFIRMED') return InboxRowStatusKeys.Booked;
  return null;
}

/**
 * Bookings and messages phase: the inbox row says "You · " before the last
 * message when the reader's own side wrote it (a project's team writes on
 * the producer side). Nothing for a SYSTEM line, an empty thread, a deleted
 * sender or an older server (the side is null or absent).
 */
export function lastMessageIsOwn(
  thread: Pick<ThreadView, 'lastMessageFromSide'>,
  viewer: ClosedViewer,
): boolean {
  return thread.lastMessageFromSide != null && thread.lastMessageFromSide === viewer;
}

/** True when the thread is pinned by the caller. */
export function isPinned(thread: ThreadView): boolean {
  return thread.pinned === true;
}

/**
 * The server's inbox order: pinned threads first (newest pin first), then
 * the rest by the newest message; ties by the newest message, then id.
 */
export function compareInbox(a: ThreadView, b: ThreadView): number {
  const pinA = isPinned(a);
  const pinB = isPinned(b);
  if (pinA !== pinB) return pinA ? -1 : 1;
  if (pinA && pinB) {
    const byPin = (b.pinnedAt ?? '').localeCompare(a.pinnedAt ?? '');
    if (byPin !== 0) return byPin;
  }
  const byMessage = b.lastMessageAt.localeCompare(a.lastMessageAt);
  if (byMessage !== 0) return byMessage;
  return b.id < a.id ? -1 : b.id > a.id ? 1 : 0;
}

/** Whether the thread belongs in the tab's list (a search is the server's). */
function belongsIn(thread: ThreadView, tab: InboxTab): boolean {
  if (tab === InboxTabs.Pinned) return isPinned(thread);
  if (tab === InboxTabs.Unread) return thread.unreadCount > 0;
  return true;
}

/**
 * Put one thread's new state into the list: dropped when it no longer
 * belongs in the tab, otherwise placed in the server's order. An unpinned
 * thread that sorts past the last loaded row while more pages remain is left
 * out: a later page brings it in its place (its cursor carries the position),
 * so it never lands in the middle of the whole list.
 */
export function upsertThread(
  items: readonly ThreadView[],
  next: ThreadView,
  tab: InboxTab,
  hasMore: boolean,
): ThreadView[] {
  const rest = items.filter((item) => item.id !== next.id);
  if (!belongsIn(next, tab)) return rest;
  const lastLoaded = rest[rest.length - 1];
  if (hasMore && !isPinned(next) && lastLoaded && compareInbox(next, lastLoaded) > 0) return rest;
  return [...rest, next].sort(compareInbox);
}

/** The two fields a pin changes. */
export type PinFields = Pick<ThreadView, 'pinned' | 'pinnedAt'>;

/** The pin fields the moment the person pins or unpins (a repeat pin keeps its time). */
export function pinFields(thread: PinFields, pinned: boolean, nowIso: string): PinFields {
  return { pinned, pinnedAt: pinned ? (thread.pinned ? thread.pinnedAt ?? nowIso : nowIso) : null };
}

/**
 * Set only the pin fields of a thread in the list, on the row as it is now
 * (`fallback` when the row left the list, e.g. unpinned in the Pinned tab).
 * Used for the optimistic pin, the server's answer and the rollback, so none
 * of them undoes a later change to the row (a mark all as read, a second
 * toggle).
 */
export function applyPinFields(
  items: readonly ThreadView[],
  fallback: ThreadView,
  fields: PinFields,
  tab: InboxTab,
  hasMore: boolean,
): ThreadView[] {
  const current = items.find((item) => item.id === fallback.id) ?? fallback;
  return upsertThread(items, { ...current, pinned: fields.pinned, pinnedAt: fields.pinnedAt }, tab, hasMore);
}

/** Mark all as read: every count is 0, and the Unread tab empties. */
export function markAllRead(items: readonly ThreadView[], tab: InboxTab): ThreadView[] {
  if (tab === InboxTabs.Unread) return [];
  return items.map((item) => (item.unreadCount === 0 ? item : { ...item, unreadCount: 0 }));
}

export const MarkAllReadToasts = {
  CaughtUp: 'messaging.markAllRead.done',
  NothingUnread: 'messaging.markAllRead.nothing',
} as const;

/** The toast after mark all as read: "All caught up", or nothing was unread. */
export function markAllReadToastKey(count: number): string {
  return count > 0 ? MarkAllReadToasts.CaughtUp : MarkAllReadToasts.NothingUnread;
}

/**
 * The inbox's empty line for every filter (one short phrase, centred in the
 * list). A search names what found nothing, in any tab; a tab says what
 * would land there; All says there are no conversations yet.
 */
export function inboxEmptyKey(tab: InboxTab, search: string): string {
  if (threadSearchParam(search)) return 'messaging.emptySearch';
  if (tab === InboxTabs.Unread) return 'messaging.emptyUnread';
  if (tab === InboxTabs.Pinned) return 'messaging.emptyPinned';
  return 'messaging.empty';
}

export const PageFailures = {
  /** Start the list again from page 1, quietly. */
  Restart: 'restart',
  /** Stop paging this list (a second stale cursor): no more requests. */
  Stop: 'stop',
  /** Keep the cursor but don't ask again until a refresh or a retry. */
  Retry: 'retry',
} as const;
export type PageFailure = (typeof PageFailures)[keyof typeof PageFailures];

/**
 * What a failed page request means. A cursor refused as stale (400
 * VALIDATION_FAILED "Invalid pagination cursor": the B2 server reads a
 * position out of it) restarts the list from page 1, once per list; a
 * second refusal stops paging so a server that keeps refusing cannot loop.
 * Any other failure waits for a retry, so scrolling never fires the same
 * failing request again and again.
 */
export function inboxPageFailure(
  err: unknown,
  cursor: string | null | undefined,
  alreadyRestarted: boolean,
): PageFailure {
  if (!isStaleSearchCursor(err, cursor)) return PageFailures.Retry;
  return alreadyRestarted ? PageFailures.Stop : PageFailures.Restart;
}
