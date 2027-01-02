import {
  EditWindowClosedReasonValues,
  MESSAGE_DELETED,
  MESSAGE_EDIT_WINDOW_CLOSED,
  MESSAGE_NOT_FOUND,
  MESSAGE_NOT_YOURS,
  type EditWindowClosedReason,
  type MessageQuote,
  type MessageView,
} from '../shared/dto/messaging';
import { quoteExcerpt } from './message-reply';

// =============================================================================
// Editing and deleting your own chat message — the pure parts (server #84).
// -----------------------------------------------------------------------------
// The rules: a person edits their own message for 15 minutes after sending
// it and deletes only their own, with no time limit; both sides then read
// "This message was deleted". The server says how long a message stays
// editable (`editableUntil`, on the reader's own messages only), so the app
// never counts the 15 minutes itself. An older server sends none of the new
// fields: Edit never shows there, and Delete says "not available yet" when
// the route answers 404 / 405 without the MESSAGE_NOT_FOUND code.
//
// An open chat refreshes the bubbles that changed with `changedSince`, on
// the poll it already runs, and only once the server has shown it knows the
// fields (supportsMessageChanges), so an older server gets no extra request.
// =============================================================================

/** The fields these rules read; the chat's own items add `_outgoing`. */
type EditableFields = Pick<MessageView, 'kind' | 'fromId' | 'deletedAt' | 'editableUntil'> & {
  /** Set while the message is only on this device (src/lib/chat-outbox.ts). */
  readonly _outgoing?: unknown;
};

/** The sender deleted it. */
export function isDeletedMessage(message: Pick<MessageView, 'deletedAt'>): boolean {
  return typeof message.deletedAt === 'string' && message.deletedAt !== '';
}

/** Show "Edited" by the time: edited and not deleted since. */
export function isEditedMessage(message: Pick<MessageView, 'editedAt' | 'deletedAt'>): boolean {
  return typeof message.editedAt === 'string' && message.editedAt !== '' && !isDeletedMessage(message);
}

/** The viewer's own USER message, as the server has it (not a teammate's, not a bubble still sending). */
function isOwnStoredMessage(message: EditableFields, myUserId: string | null): boolean {
  return (
    message.kind === 'USER' &&
    myUserId !== null &&
    message.fromId === myUserId &&
    message._outgoing === undefined &&
    !isDeletedMessage(message)
  );
}

function timeOf(iso: string | null | undefined): number | null {
  if (typeof iso !== 'string') return null;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Edit is offered only while the server's `editableUntil` is in the future.
 * An older server never sends it, so Edit never shows there.
 */
export function canEditMessage(message: EditableFields, myUserId: string | null, now: number = Date.now()): boolean {
  if (!isOwnStoredMessage(message, myUserId)) return false;
  const until = timeOf(message.editableUntil);
  return until !== null && until > now;
}

/** Delete: the viewer's own message, any time, in an open or a closed chat. */
export function canDeleteMessage(message: EditableFields, myUserId: string | null): boolean {
  return isOwnStoredMessage(message, myUserId);
}

export type BubbleAction = 'reply' | 'edit' | 'delete';

/**
 * What a long press on a bubble offers, in menu order. A deleted message
 * offers nothing. Reply and Edit need an open chat (the server refuses both
 * in a closed one); Delete works in a closed chat too.
 */
export function bubbleActions(
  message: EditableFields,
  context: { readonly myUserId: string | null; readonly chatOpen: boolean; readonly now?: number },
): BubbleAction[] {
  if (message.kind !== 'USER' || isDeletedMessage(message) || message._outgoing !== undefined) return [];
  const actions: BubbleAction[] = [];
  if (context.chatOpen) actions.push('reply');
  if (context.chatOpen && canEditMessage(message, context.myUserId, context.now)) actions.push('edit');
  if (canDeleteMessage(message, context.myUserId)) actions.push('delete');
  return actions;
}

/** A long press opens the menu only when there is more than Reply to offer; Reply alone quotes at once. */
export function bubbleNeedsMenu(actions: readonly BubbleAction[]): boolean {
  return actions.some((action) => action !== 'reply');
}

// ---------------------------------------------------------------------------
// Labels
// ---------------------------------------------------------------------------

export const MESSAGE_EDIT_COPY_KEYS = {
  deleted: 'messaging.edit.deletedBody',
  edited: 'messaging.edit.editedLabel',
  notAvailable: 'messaging.edit.notAvailable',
} as const satisfies Record<string, string>;

/** The app's own words for a deleted message, never the server's body. */
export function bubbleBodyKey(message: Pick<MessageView, 'deletedAt'>): string | null {
  return isDeletedMessage(message) ? MESSAGE_EDIT_COPY_KEYS.deleted : null;
}

/** The line a quote shows: the app's "deleted" line for a deleted message, else its excerpt. */
export function quoteLine(
  quote: Pick<MessageQuote, 'excerpt' | 'deleted'>,
  t: (key: string) => string,
): string {
  return quote.deleted === true ? t(MESSAGE_EDIT_COPY_KEYS.deleted) : quote.excerpt;
}

// ---------------------------------------------------------------------------
// Refusals
// ---------------------------------------------------------------------------

/** The parts of an ApiError these checks read (kept structural for tests). */
interface ErrorLike {
  readonly status?: unknown;
  readonly code?: unknown;
  readonly params?: unknown;
}

const ROUTE_MISSING_STATUSES: readonly unknown[] = [404, 405];

function errorParts(err: unknown): ErrorLike {
  return typeof err === 'object' && err !== null ? (err as ErrorLike) : {};
}

/**
 * A server without the edit and delete routes: 404 / 405 without the
 * MESSAGE_NOT_FOUND code. The screen says "not available yet" and changes
 * nothing.
 */
export function isEditRouteMissing(err: unknown): boolean {
  const { status, code } = errorParts(err);
  return ROUTE_MISSING_STATUSES.includes(status) && code !== MESSAGE_NOT_FOUND;
}

/** The reason an edit was refused for its window, or null for any other failure. */
export function editWindowClosedReason(err: unknown): EditWindowClosedReason | null {
  const { code, params } = errorParts(err);
  if (code !== MESSAGE_EDIT_WINDOW_CLOSED) return null;
  const reason = typeof params === 'object' && params !== null ? (params as { reason?: unknown }).reason : undefined;
  return EditWindowClosedReasonValues.find((value) => value === reason) ?? 'EXPIRED';
}

/**
 * A refusal that means the edit can never go through (the window closed, the
 * message is gone or not the viewer's): the composer leaves editing. Any
 * other failure (the network, the server) keeps the words there to try again.
 */
export function editRefusalEndsEditing(err: unknown): boolean {
  if (isEditRouteMissing(err)) return true;
  const { code } = errorParts(err);
  return (
    code === MESSAGE_EDIT_WINDOW_CLOSED ||
    code === MESSAGE_DELETED ||
    code === MESSAGE_NOT_FOUND ||
    code === MESSAGE_NOT_YOURS
  );
}

// ---------------------------------------------------------------------------
// Refreshing changed messages
// ---------------------------------------------------------------------------

type ChangeFields = Pick<MessageView, 'createdAt' | 'editedAt' | 'deletedAt'>;

/** When the message last changed: its deletion, else its last edit, else its sending. */
function changedAt(message: ChangeFields): number {
  return Math.max(timeOf(message.createdAt) ?? 0, timeOf(message.editedAt) ?? 0, timeOf(message.deletedAt) ?? 0);
}

/**
 * True once the server has shown it knows edit and delete: a message came
 * with one of the new fields (null counts). An older server sends none.
 */
export function supportsMessageChanges(
  messages: readonly Partial<Pick<MessageView, 'editedAt' | 'deletedAt' | 'editableUntil'>>[],
): boolean {
  return messages.some(
    (m) => m.editableUntil !== undefined || m.editedAt !== undefined || m.deletedAt !== undefined,
  );
}

/**
 * The next `changedSince`: the latest time among the cursor and the
 * messages (sent, edited or deleted), in the server's own clock, so the
 * phone's clock never matters. Null when there is nothing to go by.
 */
export function nextChangedSince(previous: string | null, messages: readonly ChangeFields[]): string | null {
  let best = previous;
  let bestMs = timeOf(previous) ?? Number.NEGATIVE_INFINITY;
  for (const message of messages) {
    for (const iso of [message.createdAt, message.editedAt, message.deletedAt]) {
      const ms = timeOf(iso);
      if (ms !== null && ms > bestMs) {
        bestMs = ms;
        best = iso ?? best;
      }
    }
  }
  return best;
}

/** The chat's item: a message with the screen's own fields (chat-outbox.ts). */
type MergeItem = MessageView & { readonly _localSanitization?: unknown; readonly _outgoing?: unknown };

/** The item without the send's redaction report, which described the words as first sent. */
function withoutSendReport<T extends MergeItem>(item: T): T {
  if (item._localSanitization === undefined) return item;
  const copy: { _localSanitization?: unknown } = { ...item };
  delete copy._localSanitization;
  return copy as T;
}

/** Is `next` no older than `held`? A deletion is final: an edit never undoes it. */
function isNewer(held: MergeItem, next: MessageView): boolean {
  if (isDeletedMessage(held) && !isDeletedMessage(next)) return false;
  return changedAt(next) >= changedAt(held);
}

/**
 * Fold the server's changed copies (a `changedSince` answer, or the answer
 * to the viewer's own edit or delete) into the chat's NEWEST-FIRST list:
 * each loaded message takes its new copy (keeping its list key), and a
 * quote of it follows: "deleted", or the new excerpt. Messages not loaded
 * are left for the page that loads them. The same list comes back when
 * nothing changed, so the chat does not re-render.
 */
export function mergeChangedMessages<T extends MergeItem>(list: readonly T[], changed: readonly MessageView[]): T[] {
  if (changed.length === 0) return list as T[];
  const byId = new Map<string, MessageView>();
  for (const message of changed) byId.set(message.id, message);
  let touched = false;
  const next = list.map((item) => {
    let out: T = item;
    const copy = byId.get(item.id);
    if (copy && item._outgoing === undefined && isNewer(item, copy)) {
      const textChanged = copy.editedAt !== item.editedAt || copy.deletedAt !== item.deletedAt;
      out = { ...(textChanged ? withoutSendReport(item) : item), ...copy };
      touched = true;
    }
    const quoted = out.replyTo ? byId.get(out.replyTo.id) : undefined;
    if (out.replyTo && quoted) {
      const replyTo: MessageQuote = isDeletedMessage(quoted)
        ? { ...out.replyTo, deleted: true }
        : out.replyTo.deleted === true
          ? out.replyTo
          : { ...out.replyTo, excerpt: quoteExcerpt(quoted.body) };
      if (replyTo.deleted !== out.replyTo.deleted || replyTo.excerpt !== out.replyTo.excerpt) {
        out = { ...out, replyTo } as T;
        touched = true;
      }
    }
    return out;
  });
  return touched ? next : (list as T[]);
}
