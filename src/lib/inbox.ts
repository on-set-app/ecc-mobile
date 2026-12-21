import { THREAD_SEARCH_MAX_LENGTH, type ListThreadsQuery, type ThreadView } from '../shared/dto/messaging';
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
 * units, never ending on half a surrogate pair. Blank is no search.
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
 * All and Unread list open threads, like the unread count in the title.
 * Pinned and a search also reach closed threads (`state=all`): a pin stays
 * when a thread closes, and a search is how an old conversation is found.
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
  if (tab === InboxTabs.Pinned || q) query.state = 'all';
  if (page.cursor) query.cursor = page.cursor;
  return query;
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
 * Put one thread's new state into the list: replaced in place, dropped when
 * it no longer belongs in the tab, added back when it does again, and the
 * list kept in the server's order. Used for the optimistic pin, for the
 * server's answer and for the rollback (the thread as it was).
 */
export function upsertThread(items: readonly ThreadView[], next: ThreadView, tab: InboxTab): ThreadView[] {
  const rest = items.filter((item) => item.id !== next.id);
  const merged = belongsIn(next, tab) ? [...rest, next] : rest;
  return merged.sort(compareInbox);
}

/** The thread as it looks the moment the person pins or unpins it. */
export function withPin<T extends ThreadView>(thread: T, pinned: boolean, nowIso: string): T {
  return { ...thread, pinned, pinnedAt: pinned ? (thread.pinned ? thread.pinnedAt ?? nowIso : nowIso) : null };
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

export interface InboxEmptyCopy {
  titleKey: string;
  hintKey: string;
}

/**
 * The empty state for every filter. A search names what found nothing, in
 * any tab; a tab says what would land there; All with nothing at all says
 * how a conversation starts, in the viewer's role.
 */
export function inboxEmptyCopy(tab: InboxTab, search: string, isProducer: boolean): InboxEmptyCopy {
  if (threadSearchParam(search)) {
    return { titleKey: 'messaging.emptySearch.title', hintKey: 'messaging.emptySearch.hint' };
  }
  if (tab === InboxTabs.Unread) {
    return { titleKey: 'messaging.emptyUnread.title', hintKey: 'messaging.emptyUnread.hint' };
  }
  if (tab === InboxTabs.Pinned) {
    return { titleKey: 'messaging.emptyPinned.title', hintKey: 'messaging.emptyPinned.hint' };
  }
  return {
    titleKey: 'messaging.empty',
    hintKey: isProducer ? 'messaging.emptyHintProducer' : 'messaging.emptyHint',
  };
}

/**
 * A page request refused because its cursor went stale (400
 * VALIDATION_FAILED "Invalid pagination cursor": the B2 server reads a
 * position out of it). The inbox then starts again from page 1, quietly,
 * once per list, so a server that keeps refusing cannot loop.
 */
export function shouldRestartInbox(
  err: unknown,
  cursor: string | null | undefined,
  alreadyRestarted: boolean,
): boolean {
  return !alreadyRestarted && isStaleSearchCursor(err, cursor);
}
